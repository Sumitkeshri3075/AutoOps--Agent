import { EventEmitter } from 'node:events';
import {
  type Content,
  type FunctionDeclaration,
  GoogleGenAI,
  ThinkingLevel,
  Type,
} from '@google/genai';
import type {
  AgentRole,
  CircumstanceMode,
  ExecutiveSummary,
  IncidentRun,
  ProposedAction,
  SubTask,
  ToolName,
  TraceEntry,
  WorkflowDomain,
} from '../src/types/incident.ts';
import {
  createIncidentMetrics,
  createInitialToolStatuses,
  createRecoveredMetrics,
  inferDomainFromScenario,
  SCENARIO_PRESETS,
} from './scenarios.ts';
import { saveIncident } from './storage.ts';
import { executeOpsTool, type ToolExecutionContext } from './tools.ts';

const runEmitter = new EventEmitter();
runEmitter.setMaxListeners(100);

const activeRuns = new Map<string, IncidentRun>();

export function subscribeToRun(
  incidentId: string,
  listener: (run: IncidentRun) => void
): () => void {
  const eventName = `update:${incidentId}`;
  runEmitter.on(eventName, listener);
  return () => {
    runEmitter.off(eventName, listener);
  };
}

export function getActiveRun(incidentId: string): IncidentRun | undefined {
  return activeRuns.get(incidentId);
}

function nowTime(): string {
  return new Date().toISOString();
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return await Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms)
    ),
  ]);
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const ALL_TOOLS: ToolName[] = [
  'check_service_health',
  'check_server_logs',
  'query_recent_commits',
  'search_knowledge_base',
  'query_workflow_records',
  'manage_schedule_and_tasks',
  'draft_patch_or_email',
];

const TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'check_service_health',
    description:
      'Inspect live service health, HTTP 5xx/4xx error rates, p95 latency, and dependency saturation for an infrastructure or API service.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        service: { type: Type.STRING, description: 'Service name, e.g. checkout-api, auth-gateway, session-cache.' },
        includeDependencies: { type: Type.BOOLEAN, description: 'Include downstream probes.' },
      },
      required: ['service'],
    },
  },
  {
    name: 'check_server_logs',
    description:
      'Query aggregated error logs and stack trace signatures for a service over a recent time window.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        service: { type: Type.STRING, description: 'Service or database pool identifier.' },
        timeWindowMinutes: { type: Type.NUMBER, description: 'Lookback window in minutes.' },
        severityFilter: { type: Type.STRING, description: 'ERROR, WARN, or ALL.' },
      },
      required: ['service'],
    },
  },
  {
    name: 'query_recent_commits',
    description: 'Inspect recent git commits and deployments for suspected regressions.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        repo: { type: Type.STRING, description: 'Repository slug.' },
        branch: { type: Type.STRING, description: 'Branch name.' },
        limit: { type: Type.NUMBER, description: 'Max commits.' },
      },
      required: ['repo'],
    },
  },
  {
    name: 'search_knowledge_base',
    description:
      'Search technical benchmarks, research papers, and verified external datasets for Autonomous Research tasks.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: 'Research query topic.' },
        source: { type: Type.STRING, description: 'primary_index or open_mirror.' },
      },
      required: ['query'],
    },
  },
  {
    name: 'query_workflow_records',
    description:
      'Query ERP invoices, contract SLA clauses, and billing telemetry for Workflow Automation tasks.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        recordType: { type: Type.STRING, description: 'erp_webhook, invoice, or sla_telemetry.' },
        vendorId: { type: Type.STRING, description: 'Vendor or invoice identifier.' },
      },
      required: ['recordType'],
    },
  },
  {
    name: 'manage_schedule_and_tasks',
    description:
      'Inspect flight statuses, calendar conflicts, and stakeholder availability for Personal AI Operator tasks.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: { type: Type.STRING, description: 'check_direct_flights, check_connections, or verify_calendar.' },
        targetDate: { type: Type.STRING, description: 'Date or time window.' },
      },
      required: ['action'],
    },
  },
  {
    name: 'draft_patch_or_email',
    description:
      'Draft a high-impact remediation patch, research brief, SLA dispute, or schedule rebooking plan and pause for human approval.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        actionType: {
          type: Type.STRING,
          description:
            'rollback_commit, deploy_hotfix, apply_waf_rule, scale_and_flush, publish_research_brief, submit_sla_dispute, confirm_schedule_reroute, or send_incident_report.',
        },
        target: { type: Type.STRING, description: 'Target system or recipient.' },
        summary: { type: Type.STRING, description: 'Concise 1-line summary of the proposed action.' },
        diffOrBody: { type: Type.STRING, description: 'Payload, patch diff, brief, or message body.' },
      },
      required: ['actionType', 'target', 'summary'],
    },
  },
];

async function commitRun(run: IncidentRun): Promise<void> {
  run.updatedAt = nowTime();
  activeRuns.set(run.id, structuredClone(run));
  await saveIncident(run);
  runEmitter.emit(`update:${run.id}`, structuredClone(run));
}

function appendTrace(
  run: IncidentRun,
  entry: Omit<TraceEntry, 'id' | 'timestamp'>
): void {
  run.trace.push({
    id: makeId('tr'),
    timestamp: nowTime(),
    ...entry,
  });
}

function setSubtaskStatus(
  run: IncidentRun,
  index: number,
  status: SubTask['status']
): void {
  if (run.subtasks[index]) {
    run.subtasks[index].status = status;
  }
}

function getDomainLeadAgent(domain: WorkflowDomain): AgentRole {
  if (domain === 'research') return 'Research Analyst';
  if (domain === 'automation' || domain === 'operator') return 'Workflow Operator';
  return 'Investigator Agent';
}

function buildDeterministicSubtasks(scenarioId: string, domain: WorkflowDomain): SubTask[] {
  if (domain === 'research') {
    return [
      { id: 'st-1', title: 'Query primary benchmark index for Q4 inference latency', targetTool: 'search_knowledge_base', status: 'pending' },
      { id: 'st-2', title: 'Cross-verify claims via open benchmark mirrors on source failure', targetTool: 'search_knowledge_base', status: 'pending' },
      { id: 'st-3', title: 'Check inference pipeline health and cost telemetry baseline', targetTool: 'check_service_health', status: 'pending' },
      { id: 'st-4', title: 'Synthesize executive research brief for approval', targetTool: 'draft_patch_or_email', status: 'pending' },
    ];
  }

  if (domain === 'automation') {
    return [
      { id: 'st-1', title: 'Poll ERP billing webhook for Q4 vendor invoice ledger', targetTool: 'query_workflow_records', status: 'pending' },
      { id: 'st-2', title: 'Reconcile SLA uptime telemetry directly upon webhook timeout', targetTool: 'query_workflow_records', status: 'pending' },
      { id: 'st-3', title: 'Verify billing-webhook-bus degradation status', targetTool: 'check_service_health', status: 'pending' },
      { id: 'st-4', title: 'Draft payment hold & $4,820 SLA credit memo for sign-off', targetTool: 'draft_patch_or_email', status: 'pending' },
    ];
  }

  if (domain === 'operator') {
    return [
      { id: 'st-1', title: 'Check direct SFO-NYC flight availability and delay impact', targetTool: 'manage_schedule_and_tasks', status: 'pending' },
      { id: 'st-2', title: 'Evaluate 1-stop routing & stakeholder calendar free slots', targetTool: 'manage_schedule_and_tasks', status: 'pending' },
      { id: 'st-3', title: 'Verify airline GDS and calendar-sync status', targetTool: 'check_service_health', status: 'pending' },
      { id: 'st-4', title: 'Prepare flight rebooking & calendar reschedule package for approval', targetTool: 'draft_patch_or_email', status: 'pending' },
    ];
  }

  if (scenarioId === 'checkout-500-spike') {
    return [
      { id: 'st-1', title: 'Probe checkout-api and downstream dependency health', targetTool: 'check_service_health', status: 'pending' },
      { id: 'st-2', title: 'Inspect error signatures in checkout-api and DB pool logs', targetTool: 'check_server_logs', status: 'pending' },
      { id: 'st-3', title: 'Audit recent checkout-api commits for connection regressions', targetTool: 'query_recent_commits', status: 'pending' },
      { id: 'st-4', title: 'Draft rollback/pool hotfix and request human approval', targetTool: 'draft_patch_or_email', status: 'pending' },
    ];
  }

  if (scenarioId === 'suspicious-login-surge') {
    return [
      { id: 'st-1', title: 'Check auth-gateway and geo-ip-enricher health telemetry', targetTool: 'check_service_health', status: 'pending' },
      { id: 'st-2', title: 'Query edge access logs for bypass patterns and source ASNs', targetTool: 'check_server_logs', status: 'pending' },
      { id: 'st-3', title: 'Correlate traffic spike with recent auth-gateway commits', targetTool: 'query_recent_commits', status: 'pending' },
      { id: 'st-4', title: 'Draft WAF rule + rate-limit patch for approval', targetTool: 'draft_patch_or_email', status: 'pending' },
    ];
  }

  return [
    { id: 'st-1', title: 'Measure affected service health and saturation bottlenecks', targetTool: 'check_service_health', status: 'pending' },
    { id: 'st-2', title: 'Extract primary error signatures from server logs', targetTool: 'check_server_logs', status: 'pending' },
    { id: 'st-3', title: 'Inspect recent deployment commits for config regressions', targetTool: 'query_recent_commits', status: 'pending' },
    { id: 'st-4', title: 'Prepare mitigation patch and pause at approval gate', targetTool: 'draft_patch_or_email', status: 'pending' },
  ];
}

async function runToolStep(
  run: IncidentRun,
  ctx: ToolExecutionContext,
  subtaskIdx: number,
  agent: AgentRole,
  toolName: ToolName,
  args: Record<string, unknown>,
  thoughtTitle: string,
  thoughtDetail: string
) {
  setSubtaskStatus(run, subtaskIdx, 'in_progress');
  run.toolStatuses[toolName].status = 'Executing';
  appendTrace(run, {
    agent,
    type: 'thought',
    title: thoughtTitle,
    detail: thoughtDetail,
  });
  appendTrace(run, {
    agent,
    type: 'tool_call',
    title: `Calling ${toolName}`,
    detail: `Executing ${toolName} with dynamic context arguments.`,
    toolName,
    toolInput: args,
  });
  await commitRun(run);
  await sleep(320);

  const res = await executeOpsTool(toolName, args, ctx);
  run.toolStatuses[toolName] = {
    status: res.ok ? 'Verified' : 'Warning',
    lastLatencyMs: res.durationMs,
    callCount: run.toolStatuses[toolName].callCount + 1,
  };
  appendTrace(run, {
    agent,
    type: 'tool_result',
    title: `${toolName} returned ${res.ok ? 'verified data' : 'exception / constraint signal'}`,
    detail: `Completed in ${res.durationMs}ms.`,
    toolName,
    toolOutput: res.output,
    status: res.ok ? 'ok' : 'warning',
    durationMs: res.durationMs,
  });

  if (res.adaptationNote) {
    appendTrace(run, {
      agent,
      type: 'adaptation',
      title: 'Adaptive Plan Pivot',
      detail: res.adaptationNote,
      status: 'warning',
    });
  }

  setSubtaskStatus(run, subtaskIdx, 'completed');
  await commitRun(run);
  await sleep(260);
  return res;
}

async function runDeterministicInvestigation(
  run: IncidentRun,
  ctx: ToolExecutionContext
): Promise<void> {
  const leadAgent = getDomainLeadAgent(run.domain);

  if (run.domain === 'research') {
    await runToolStep(
      run,
      ctx,
      0,
      leadAgent,
      'search_knowledge_base',
      { query: run.goal, source: 'primary_index' },
      'Querying primary technical benchmark index',
      'Collecting Q4 edge inference latency, throughput, and unit-cost datasets.'
    );
    await runToolStep(
      run,
      ctx,
      1,
      leadAgent,
      'search_knowledge_base',
      { query: run.goal, source: 'open_mirror' },
      'Adapting to paywall — cross-verifying via open mirrors',
      'Primary monograph returned 403; switching to reproducible open benchmark datasets.'
    );
    await runToolStep(
      run,
      ctx,
      2,
      leadAgent,
      'check_service_health',
      { service: 'open-benchmark-mirror', includeDependencies: true },
      'Validating benchmark pipeline freshness',
      'Confirming source freshness and citation verifier availability.'
    );
    const draftRes = await runToolStep(
      run,
      ctx,
      3,
      'Remediation Planner',
      'draft_patch_or_email',
      { actionType: 'publish_research_brief', target: 'research-pipeline' },
      'Synthesizing executive research brief',
      'Compiling quantified INT4 vs FP8 vs Hosted tradeoffs and pausing for operator approval.'
    );
    run.proposedAction = draftRes.proposedAction ?? null;
  } else if (run.domain === 'automation') {
    await runToolStep(
      run,
      ctx,
      0,
      leadAgent,
      'query_workflow_records',
      { recordType: 'erp_webhook', vendorId: 'INV-8841' },
      'Syncing Q4 invoice ledger via ERP webhook',
      'Fetching pending invoice INV-8841 and contracted SLA threshold.'
    );
    await runToolStep(
      run,
      ctx,
      1,
      leadAgent,
      'query_workflow_records',
      { recordType: 'sla_telemetry', vendorId: 'INV-8841' },
      'Adapting to webhook timeout — querying SLA warehouse directly',
      'Bypassing timed-out billing webhook to compute measured Q4 uptime and credit owed.'
    );
    await runToolStep(
      run,
      ctx,
      2,
      leadAgent,
      'check_service_health',
      { service: 'billing-webhook-bus', includeDependencies: true },
      'Checking ERP webhook bus saturation',
      'Recording downstream webhook bus condition alongside audit findings.'
    );
    const draftRes = await runToolStep(
      run,
      ctx,
      3,
      'Remediation Planner',
      'draft_patch_or_email',
      { actionType: 'submit_sla_dispute', target: 'finance-erp-sync' },
      'Drafting payment hold & SLA credit dispute',
      'Preparing $4,820 credit dispute memo for finance/operator sign-off.'
    );
    run.proposedAction = draftRes.proposedAction ?? null;
  } else if (run.domain === 'operator') {
    await runToolStep(
      run,
      ctx,
      0,
      leadAgent,
      'manage_schedule_and_tasks',
      { action: 'check_direct_flights', targetDate: 'today' },
      'Evaluating direct flight rebooking options',
      'Checking nonstop seat availability to protect the 14:00 EST NYC Board Briefing.'
    );
    await runToolStep(
      run,
      ctx,
      1,
      leadAgent,
      'manage_schedule_and_tasks',
      { action: 'check_connections', targetDate: 'today' },
      'Adapting to sold-out nonstop — checking 1-stop connections & calendar slots',
      'Nonstop UA-420 sold out; verifying DL-114 arrival buffer and shifting conflicting Engineering Sync.'
    );
    await runToolStep(
      run,
      ctx,
      2,
      leadAgent,
      'check_service_health',
      { service: 'calendar-sync-engine', includeDependencies: true },
      'Checking calendar & GDS booking gateway readiness',
      'Ensuring attendee calendars and GDS hold engine are reachable before approval.'
    );
    const draftRes = await runToolStep(
      run,
      ctx,
      3,
      'Remediation Planner',
      'draft_patch_or_email',
      { actionType: 'confirm_schedule_reroute', target: 'personal-operator' },
      'Preparing travel rebooking & calendar reschedule package',
      'Packaging confirmed itinerary + attendee reschedule notice for operator sign-off.'
    );
    run.proposedAction = draftRes.proposedAction ?? null;
  } else {
    // Ops domain
    const targetService =
      run.scenarioId === 'checkout-500-spike'
        ? 'checkout-api'
        : run.scenarioId === 'suspicious-login-surge'
          ? 'auth-gateway'
          : run.scenarioId === 'redis-cache-stampede'
            ? 'session-cache'
            : 'api-edge-router';

    await runToolStep(
      run,
      ctx,
      0,
      leadAgent,
      'check_service_health',
      { service: targetService, includeDependencies: true },
      'Probing live service health & downstream dependencies',
      `Starting multi-signal diagnosis on ${targetService}.`
    );
    await runToolStep(
      run,
      ctx,
      1,
      leadAgent,
      'check_server_logs',
      { service: targetService, timeWindowMinutes: 15, severityFilter: 'ERROR' },
      'Scanning server error logs',
      `Extracting dominant failure signatures for ${targetService}.`
    );
    const repoSlug =
      run.scenarioId === 'checkout-500-spike'
        ? 'core-commerce/checkout-api'
        : run.scenarioId === 'suspicious-login-surge'
          ? 'platform-security/auth-gateway'
          : run.scenarioId === 'redis-cache-stampede'
            ? 'core-infra/session-cache'
            : 'platform/core-services';
    await runToolStep(
      run,
      ctx,
      2,
      leadAgent,
      'query_recent_commits',
      { repo: repoSlug, branch: 'main', limit: 5 },
      'Auditing recent deployments & commits',
      `Correlating error onset on ${repoSlug} with recent code changes.`
    );
    const draftRes = await runToolStep(
      run,
      ctx,
      3,
      'Remediation Planner',
      'draft_patch_or_email',
      { actionType: 'deploy_hotfix', target: targetService },
      'Synthesizing minimal-blast-radius remediation patch',
      'Drafting fix and verification command for human-in-the-loop sign-off.'
    );
    run.proposedAction = draftRes.proposedAction ?? null;
  }

  run.phase = 'awaiting_approval';
  setSubtaskStatus(run, 3, 'in_progress');
  appendTrace(run, {
    agent: 'Remediation Planner',
    type: 'approval_gate',
    title: 'Paused at Human-in-the-Loop Gate',
    detail:
      'High-impact execution requires explicit operator approval before applying changes.',
    status: 'warning',
  });
  await commitRun(run);
}

async function runGeminiLiveInvestigation(
  run: IncidentRun,
  ai: GoogleGenAI,
  ctx: ToolExecutionContext
): Promise<void> {
  const validTools = new Set<ToolName>(ALL_TOOLS);
  const leadAgent = getDomainLeadAgent(run.domain);

  const triageResp = await withTimeout(
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `You are the Planner Agent inside AutoOps Commander (${run.domain} domain, circumstance mode: ${run.circumstance}).
Break this goal into 3 or 4 concrete sequential sub-tasks using ONLY these tools:
${ALL_TOOLS.join(', ')}.
Title: ${run.title}
Goal: ${run.goal}`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            assessment: { type: Type.STRING },
            subtasks: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  targetTool: { type: Type.STRING },
                },
                required: ['title', 'targetTool'],
              },
            },
          },
          required: ['assessment', 'subtasks'],
        },
      },
    }),
    14_000,
    'Gemini triage'
  );

  const triageParsed = JSON.parse((triageResp.text ?? '{}').trim()) as {
    assessment?: string;
    subtasks?: Array<{ title: string; targetTool: string }>;
  };

  if (Array.isArray(triageParsed.subtasks) && triageParsed.subtasks.length >= 3) {
    run.subtasks = triageParsed.subtasks.slice(0, 4).map((item, idx) => ({
      id: `st-${idx + 1}`,
      title: item.title,
      targetTool: validTools.has(item.targetTool as ToolName)
        ? (item.targetTool as ToolName)
        : 'check_service_health',
      status: 'pending',
    }));
  } else {
    run.subtasks = buildDeterministicSubtasks(run.scenarioId, run.domain);
  }

  appendTrace(run, {
    agent: 'Planner Agent',
    type: 'triage',
    title: 'Multi-Step Execution Plan Generated',
    detail:
      triageParsed.assessment ||
      `Decomposed goal into ${run.subtasks.length} adaptive tool-execution steps.`,
  });

  run.phase = 'investigating';
  await commitRun(run);

  const systemInstruction = `You are ${leadAgent} and Remediation Planner in AutoOps Commander.
Active Domain: ${run.domain}. Circumstance Mode: ${run.circumstance}.
Workflow:
1. Call the appropriate domain tools (check_service_health, check_server_logs, query_recent_commits, search_knowledge_base, query_workflow_records, manage_schedule_and_tasks) to gather evidence.
2. Whenever a tool returns partial_failure, timeout, degraded, unavailable, or a policy constraint, explicitly adapt your next tool call to use an alternative source or mitigation path.
3. Once you have sufficient evidence, call draft_patch_or_email with a concrete, actionable proposal so a human operator can review and approve it.`;

  const history: Content[] = [
    {
      role: 'user',
      parts: [
        {
          text: `Task: ${run.title}\nGoal: ${run.goal}\nSub-tasks:\n${run.subtasks
            .map((s, i) => `${i + 1}. [${s.targetTool}] ${s.title}`)
            .join('\n')}`,
        },
      ],
    },
  ];

  let draftCaptured = false;

  for (let turn = 0; turn < 6; turn++) {
    const response = await withTimeout(
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: history,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          tools: [{ functionDeclarations: TOOL_DECLARATIONS }],
        },
      }),
      14_000,
      `Gemini turn ${turn + 1}`
    );

    const modelContent = response.candidates?.[0]?.content;
    if (!modelContent) break;
    history.push(modelContent);

    if (response.text && response.text.trim()) {
      appendTrace(run, {
        agent: draftCaptured ? 'Remediation Planner' : leadAgent,
        type: 'thought',
        title: `Autonomous Decision (Turn ${turn + 1})`,
        detail: response.text.trim(),
      });
      await commitRun(run);
    }

    const calls = response.functionCalls;
    if (!calls || calls.length === 0) break;

    const functionResponseParts: Array<{
      functionResponse: { id?: string; name: string; response: Record<string, unknown> };
    }> = [];

    for (const fc of calls) {
      const rawName = (fc.name ?? 'check_service_health') as ToolName;
      const toolName = validTools.has(rawName) ? rawName : 'check_service_health';
      const args = (fc.args ?? {}) as Record<string, unknown>;

      const subIdx = run.subtasks.findIndex(
        (s) => s.targetTool === toolName && s.status === 'pending'
      );
      if (subIdx >= 0) {
        setSubtaskStatus(run, subIdx, 'in_progress');
      }

      run.toolStatuses[toolName].status = 'Executing';
      appendTrace(run, {
        agent:
          toolName === 'draft_patch_or_email' ? 'Remediation Planner' : leadAgent,
        type: 'tool_call',
        title: `Calling ${toolName}`,
        detail: `Executing ${toolName} with model-selected parameters.`,
        toolName,
        toolInput: args,
      });
      await commitRun(run);

      const outcome = await executeOpsTool(toolName, args, ctx);
      run.toolStatuses[toolName] = {
        status: outcome.ok ? 'Verified' : 'Warning',
        lastLatencyMs: outcome.durationMs,
        callCount: run.toolStatuses[toolName].callCount + 1,
      };

      appendTrace(run, {
        agent:
          toolName === 'draft_patch_or_email' ? 'Remediation Planner' : leadAgent,
        type: 'tool_result',
        title: `${toolName} completed (${outcome.durationMs}ms)`,
        detail: outcome.ok
          ? 'Tool execution succeeded.'
          : 'Tool signaled an exception or constraint — adapting plan.',
        toolName,
        toolOutput: outcome.output,
        status: outcome.ok ? 'ok' : 'warning',
        durationMs: outcome.durationMs,
      });

      if (outcome.adaptationNote) {
        appendTrace(run, {
          agent: leadAgent,
          type: 'adaptation',
          title: 'Adaptive Plan Pivot',
          detail: outcome.adaptationNote,
          status: 'warning',
        });
      }

      if (subIdx >= 0 && toolName !== 'draft_patch_or_email') {
        setSubtaskStatus(run, subIdx, 'completed');
      }

      if (outcome.proposedAction) {
        run.proposedAction = outcome.proposedAction;
        draftCaptured = true;
      }

      functionResponseParts.push({
        functionResponse: {
          id: fc.id,
          name: toolName,
          response: outcome.output,
        },
      });
    }

    history.push({ role: 'user', parts: functionResponseParts });
    await commitRun(run);

    if (draftCaptured) break;
  }

  if (!run.proposedAction) {
    const fallbackDraft = await executeOpsTool(
      'draft_patch_or_email',
      { actionType: 'deploy_hotfix', target: 'primary-target' },
      ctx
    );
    run.proposedAction = fallbackDraft.proposedAction ?? null;
  }

  const draftSubIdx = run.subtasks.findIndex((s) => s.targetTool === 'draft_patch_or_email');
  if (draftSubIdx >= 0) {
    setSubtaskStatus(run, draftSubIdx, 'in_progress');
  }

  run.phase = 'awaiting_approval';
  appendTrace(run, {
    agent: 'Remediation Planner',
    type: 'approval_gate',
    title: 'Paused at Human-in-the-Loop Gate',
    detail: 'Waiting for operator approval before executing final changes.',
    status: 'warning',
  });
  await commitRun(run);
}

export async function startIncidentRun(params: {
  scenarioId: string;
  customGoal?: string;
  demoMode: boolean;
  circumstance?: CircumstanceMode;
}): Promise<IncidentRun> {
  const preset = SCENARIO_PRESETS.find((s) => s.id === params.scenarioId);
  const goal =
    params.customGoal?.trim() ||
    preset?.goal ||
    'Investigate elevated API 500 errors, trace recent deployments, and prepare a safe fix.';
  const domain = inferDomainFromScenario(params.scenarioId, goal);
  const title =
    preset?.title ||
    `Autonomous Task: ${goal.slice(0, 48)}${goal.length > 48 ? '...' : ''}`;
  const scenarioId = preset?.id || `custom-${domain}`;
  const circumstance: CircumstanceMode = params.circumstance ?? 'standard';

  const hasKey = Boolean(process.env.GEMINI_API_KEY?.trim());
  const useDemo = params.demoMode || !hasKey;

  const engineLabel: IncidentRun['engineLabel'] = params.demoMode
    ? 'Simulated Tools (Demo Mode)'
    : hasKey
      ? 'Gemini 4 Hydrogen (Live Tool Loop)'
      : 'Simulated Fallback (Key Unavailable)';

  const run: IncidentRun = {
    id: makeId('run'),
    scenarioId,
    domain,
    circumstance,
    title,
    goal,
    demoMode: useDemo,
    engineLabel,
    phase: 'triaging',
    createdAt: nowTime(),
    updatedAt: nowTime(),
    subtasks: [],
    trace: [
      {
        id: makeId('tr'),
        timestamp: nowTime(),
        agent: 'Planner Agent',
        type: 'thought',
        title: 'Autonomous Workflow Initiated',
        detail: `Engine: ${engineLabel} · Domain: ${domain} · Condition: ${circumstance}. Decomposing objective into multi-step tasks.`,
      },
    ],
    proposedAction: null,
    rejectionHistory: [],
    metrics: createIncidentMetrics(scenarioId, domain),
    executiveSummary: null,
    toolStatuses: createInitialToolStatuses(),
  };

  await commitRun(run);

  void (async () => {
    const ctx: ToolExecutionContext = {
      scenarioId,
      domain,
      circumstance,
      goal,
      attemptCounts: {},
    };

    try {
      const ai = !useDemo ? getGeminiClient() : null;
      if (ai) {
        await runGeminiLiveInvestigation(run, ai, ctx);
      } else {
        await sleep(300);
        run.subtasks = buildDeterministicSubtasks(scenarioId, domain);
        appendTrace(run, {
          agent: 'Planner Agent',
          type: 'triage',
          title: 'Multi-Step Execution Plan Generated',
          detail: `Decomposed objective into ${run.subtasks.length} sequential diagnostic and action steps.`,
        });
        run.phase = 'investigating';
        await commitRun(run);
        await sleep(240);
        await runDeterministicInvestigation(run, ctx);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Upstream model request failed';
      run.engineLabel = 'Simulated Fallback (Key Unavailable)';
      run.demoMode = true;
      appendTrace(run, {
        agent: 'Planner Agent',
        type: 'adaptation',
        title: 'Switched to Deterministic Sandbox Engine',
        detail: `Live model request encountered an error (${message.slice(0, 120)}). Continuing autonomously with simulated tools.`,
        status: 'warning',
      });
      if (run.subtasks.length === 0) {
        run.subtasks = buildDeterministicSubtasks(scenarioId, domain);
      }
      run.phase = 'investigating';
      await commitRun(run);
      await runDeterministicInvestigation(run, ctx);
    }
  })();

  return structuredClone(run);
}

export async function approveAndExecuteRun(run: IncidentRun): Promise<IncidentRun> {
  if (run.phase !== 'awaiting_approval' || !run.proposedAction) {
    return run;
  }

  const action = run.proposedAction;
  run.phase = 'executing';
  appendTrace(run, {
    agent: 'Executor & Verifier',
    type: 'execution',
    title: `Operator Approved: ${action.title}`,
    detail: `Executing approved ${action.actionType} against ${action.targetService}.`,
    toolInput: {
      actionId: action.id,
      target: action.targetService,
      command: action.verificationCommand,
    },
    status: 'ok',
  });
  await commitRun(run);
  await sleep(420);

  run.phase = 'verifying';
  run.toolStatuses.check_service_health.status = 'Executing';
  appendTrace(run, {
    agent: 'Executor & Verifier',
    type: 'tool_call',
    title: 'Running post-execution verification probe',
    detail: 'Verifying outcome stability and post-action telemetry via check_service_health.',
    toolName: 'check_service_health',
    toolInput: { service: action.targetService, postFixVerification: true },
  });
  await commitRun(run);
  await sleep(380);

  const recoveredMetrics = createRecoveredMetrics(run.metrics);
  run.metrics = recoveredMetrics;
  run.toolStatuses.check_service_health = {
    status: 'Verified',
    lastLatencyMs: 92,
    callCount: run.toolStatuses.check_service_health.callCount + 1,
  };

  appendTrace(run, {
    agent: 'Executor & Verifier',
    type: 'verification',
    title: 'Outcome & Recovery Verified',
    detail: `Post-action checks confirm anomaly rate dropped to ${recoveredMetrics.errorRatePct}% and latency stabilized at ${recoveredMetrics.p95LatencyMs}ms.`,
    toolName: 'check_service_health',
    toolOutput: {
      status: 'nominal',
      p95_latency_ms: recoveredMetrics.p95LatencyMs,
      error_rate_pct: recoveredMetrics.errorRatePct,
      throughput_rps: recoveredMetrics.throughputRps,
      checks_passed: ['action_committed', 'policy_compliance', 'slo_nominal'],
    },
    status: 'ok',
    durationMs: 92,
  });

  run.subtasks = run.subtasks.map((s) => ({ ...s, status: 'completed' }));
  const elapsedSec = Math.max(
    4,
    Math.round((Date.now() - new Date(run.createdAt).getTime()) / 1000)
  );

  let summaryText = {
    rootCause:
      run.domain === 'research'
        ? 'Primary benchmark monograph was paywalled (HTTP 403); agent pivoted to open benchmark mirrors and verified 4-bit INT4 TensorRT-LLM reduces TTFT by 80% ($0.14/1M tokens).'
        : run.domain === 'automation'
          ? 'ERP billing webhook timed out (504); agent queried SLA telemetry directly and identified 252 uncredited outage minutes on INV-8841 ($4,820 credit).'
          : run.domain === 'operator'
            ? 'Flight UA-418 delayed 3 hours and nonstop UA-420 sold out; agent re-routed onto 1-stop DL-114 (arrives 13:05 EST) and shifted the conflicting Engineering Sync to 16:30 EST.'
            : run.scenarioId === 'checkout-500-spike'
              ? 'Commit c84f21a switched checkout session lookups to unpooled direct pg.Client connections, exhausting checkout-db-pool (200/200) and triggering 28.4% HTTP 500 errors.'
              : run.scenarioId === 'suspicious-login-surge'
                ? 'Commit 9a12e04 omitted rate-limiting middleware on /v2/oauth/token, enabling a 9.4x credential stuffing surge from AS49102 exit nodes.'
                : `Resolved primary bottleneck and constraint affecting ${action.targetService}.`,
    verificationOutcome: `Verified across post-action probes: error/anomaly rate stabilized at ${recoveredMetrics.errorRatePct}% and p95 latency fell to ${recoveredMetrics.p95LatencyMs}ms.`,
  };

  if (!run.demoMode) {
    const ai = getGeminiClient();
    if (ai) {
      try {
        const sumResp = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Write a crisp post-execution executive summary JSON based on:
Domain: ${run.domain}
Task: ${run.title}
Action Executed: ${action.title} (${action.summary})
Post-action Metrics: p95=${recoveredMetrics.p95LatencyMs}ms, errorRate=${recoveredMetrics.errorRatePct}%`,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                rootCause: { type: Type.STRING },
                verificationOutcome: { type: Type.STRING },
              },
              required: ['rootCause', 'verificationOutcome'],
            },
          },
        });
        const parsed = JSON.parse((sumResp.text ?? '{}').trim()) as Partial<typeof summaryText>;
        if (parsed.rootCause && parsed.verificationOutcome) {
          summaryText = {
            rootCause: parsed.rootCause,
            verificationOutcome: parsed.verificationOutcome,
          };
        }
      } catch {
        // retain deterministic summary
      }
    }
  }

  const executiveSummary: ExecutiveSummary = {
    incidentId: run.id,
    rootCause: summaryText.rootCause,
    actionsTaken: [
      action.title,
      `Executed verification command: ${action.verificationCommand}`,
      'Confirmed downstream stability and policy compliance',
    ],
    verificationOutcome: summaryText.verificationOutcome,
    timeToResolveSec: elapsedSec,
    postFixMetrics: {
      p95LatencyMs: recoveredMetrics.p95LatencyMs,
      errorRatePct: recoveredMetrics.errorRatePct,
    },
  };

  run.executiveSummary = executiveSummary;
  run.phase = 'resolved';
  appendTrace(run, {
    agent: 'Executor & Verifier',
    type: 'summary',
    title: 'Workflow Completed — Executive Summary Published',
    detail: executiveSummary.rootCause,
    status: 'ok',
  });

  await commitRun(run);
  return structuredClone(run);
}

export async function rejectAndReplanRun(
  run: IncidentRun,
  feedback: string
): Promise<IncidentRun> {
  if (run.phase !== 'awaiting_approval' || !run.proposedAction) {
    return run;
  }

  const cleanFeedback =
    feedback.trim() || 'Operator requested a lower-risk staged or fallback plan.';
  run.rejectionHistory.push(cleanFeedback);
  run.phase = 'investigating';

  appendTrace(run, {
    agent: 'Remediation Planner',
    type: 'adaptation',
    title: 'Operator Rejected Plan — Re-planning Alternative',
    detail: `Feedback: "${cleanFeedback}". Synthesizing a lower-blast-radius strategy.`,
    status: 'warning',
  });
  await commitRun(run);
  await sleep(340);

  const prev = run.proposedAction;
  const nextRevision = prev.revision + 1;

  let revisedAction: ProposedAction = {
    id: makeId('act'),
    actionType: prev.actionType,
    title: `Staged Canary / Soft-Hold Plan (Rev ${nextRevision})`,
    targetService: prev.targetService,
    riskLevel: 'Low',
    blastRadius: 'Scoped staged execution with automatic safety abort and zero destructive changes.',
    summary: `Revised plan addressing "${cleanFeedback}": executes read-only/canary validation first and notifies stakeholders before full rollout.`,
    diffOrBody: `# Staged Revision ${nextRevision}\nfeedback_constraint: "${cleanFeedback}"\nmode: staged_canary_10_pct\n\n${prev.diffOrBody}`,
    verificationCommand: `${prev.verificationCommand} --staged`,
    revision: nextRevision,
  };

  if (!run.demoMode) {
    const ai = getGeminiClient();
    if (ai) {
      try {
        const replanResp = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `The operator rejected the proposed plan for "${run.title}" (${run.domain}):
Previous Plan: ${prev.title} (${prev.summary})
Feedback: ${cleanFeedback}
Generate a safer, lower-risk alternative action JSON.`,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                riskLevel: { type: Type.STRING },
                blastRadius: { type: Type.STRING },
                summary: { type: Type.STRING },
                diffOrBody: { type: Type.STRING },
              },
              required: ['title', 'blastRadius', 'summary', 'diffOrBody'],
            },
          },
        });
        const parsed = JSON.parse((replanResp.text ?? '{}').trim()) as Partial<ProposedAction>;
        if (parsed.title && parsed.summary) {
          revisedAction = {
            ...revisedAction,
            title: parsed.title,
            riskLevel: parsed.riskLevel === 'Low' || parsed.riskLevel === 'Medium' ? parsed.riskLevel : 'Low',
            blastRadius: parsed.blastRadius || revisedAction.blastRadius,
            summary: parsed.summary,
            diffOrBody: parsed.diffOrBody || revisedAction.diffOrBody,
          };
        }
      } catch {
        // retain deterministic fallback
      }
    }
  }

  run.proposedAction = revisedAction;
  run.phase = 'awaiting_approval';
  appendTrace(run, {
    agent: 'Remediation Planner',
    type: 'approval_gate',
    title: `Revised Plan Ready for Approval (Rev ${nextRevision})`,
    detail: revisedAction.summary,
    toolName: 'draft_patch_or_email',
    toolOutput: {
      revision: nextRevision,
      risk_level: revisedAction.riskLevel,
      blast_radius: revisedAction.blastRadius,
    },
    status: 'warning',
  });

  await commitRun(run);
  return structuredClone(run);
}

export async function injectDisruptionAndAdapt(
  run: IncidentRun,
  disruption: string
): Promise<IncidentRun> {
  if (run.phase !== 'awaiting_approval' || !run.proposedAction) {
    return run;
  }

  const eventText =
    disruption.trim() ||
    (run.domain === 'operator'
      ? 'DL-114 fare class closed; switching to standby evening flight + virtual Board Briefing link.'
      : run.domain === 'research'
        ? 'Primary benchmark mirror throttled; switching to cached local dataset & hardware spec sheets.'
        : run.domain === 'automation'
          ? 'Vendor portal rejected automated dispute API; pivoting to signed PDF escalation + Slack finance alert.'
          : 'Target deployment cluster entered maintenance lock; shifting to edge-router traffic drain + feature flag toggle.');

  run.circumstance = 'policy_conflict';
  run.phase = 'investigating';
  appendTrace(run, {
    agent: getDomainLeadAgent(run.domain),
    type: 'adaptation',
    title: 'Live Environment Shift Detected — Adapting Plan',
    detail: `New constraint observed: ${eventText}`,
    status: 'error',
  });
  await commitRun(run);
  await sleep(340);

  const prev = run.proposedAction;
  const nextRevision = prev.revision + 1;

  const adaptedAction: ProposedAction = {
    id: makeId('act'),
    actionType: prev.actionType,
    title: `Adapted Fallback Plan (Rev ${nextRevision}) — ${
      run.domain === 'operator'
        ? 'Hybrid Remote Board Link + Evening Flight'
        : run.domain === 'research'
          ? 'Local Quantized Eval + Hardware Spec Brief'
          : run.domain === 'automation'
            ? 'Manual Escrow Hold + Finance Escalation Packet'
            : 'Edge Feature-Flag Circuit Break (Zero Cluster Restart)'
    }`,
    targetService: prev.targetService,
    riskLevel: 'Low',
    blastRadius: `Avoids blocked path ("${eventText.slice(0, 80)}") using zero-downtime fallback route.`,
    summary: `Autonomously adapted to live disruption: ${eventText}`,
    diffOrBody: `# Autonomous Adaptation Revision ${nextRevision}\nconstraint: "${eventText}"\nfallback_strategy: edge_circuit_break_or_alternate_route\n\n${prev.diffOrBody}`,
    verificationCommand: `${prev.verificationCommand} --verify-fallback`,
    revision: nextRevision,
  };

  run.proposedAction = adaptedAction;
  run.phase = 'awaiting_approval';
  appendTrace(run, {
    agent: 'Remediation Planner',
    type: 'approval_gate',
    title: `Adapted Action Ready for Approval (Rev ${nextRevision})`,
    detail: adaptedAction.summary,
    toolName: 'draft_patch_or_email',
    toolOutput: {
      adapted_from_disruption: eventText,
      revision: nextRevision,
      risk_level: adaptedAction.riskLevel,
    },
    status: 'warning',
  });

  await commitRun(run);
  return structuredClone(run);
}
