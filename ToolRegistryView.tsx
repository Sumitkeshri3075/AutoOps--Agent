import type { ToolName, ToolRuntimeState } from '../types/incident';

interface ToolRegistryViewProps {
  toolStatuses: Record<ToolName, ToolRuntimeState>;
}

const TOOL_SPECS: Array<{
  name: ToolName;
  domain: string;
  purpose: string;
  parameters: string;
  safetyGate: string;
}> = [
  {
    name: 'check_service_health',
    domain: 'Ops & Telemetry',
    purpose:
      'Probes upstream and downstream service SLOs, HTTP 5xx/4xx rates, p95 latency, and connection pool saturation.',
    parameters: '{ service: string, includeDependencies?: boolean }',
    safetyGate: 'Read-only diagnostic probe',
  },
  {
    name: 'check_server_logs',
    domain: 'Ops & SRE',
    purpose:
      'Queries aggregated application and infrastructure error signatures over a configurable lookback window.',
    parameters: '{ service: string, timeWindowMinutes?: number, severityFilter?: string }',
    safetyGate: 'Read-only log query',
  },
  {
    name: 'query_recent_commits',
    domain: 'Ops & Code Audit',
    purpose:
      'Correlates incident onset timestamps against recent production commits, authors, and modified file diffs.',
    parameters: '{ repo: string, branch?: string, limit?: number }',
    safetyGate: 'Read-only repository audit',
  },
  {
    name: 'search_knowledge_base',
    domain: 'Autonomous Research',
    purpose:
      'Searches primary technical benchmarks and open mirror datasets, pivoting automatically on paywalls or stale sources.',
    parameters: '{ query: string, source?: string }',
    safetyGate: 'Read-only research index',
  },
  {
    name: 'query_workflow_records',
    domain: 'Workflow Automation',
    purpose:
      'Reconciles ERP vendor invoices against SLA uptime warehouses and adapts when billing webhooks time out.',
    parameters: '{ recordType: string, vendorId?: string }',
    safetyGate: 'Read-only ledger query',
  },
  {
    name: 'manage_schedule_and_tasks',
    domain: 'Personal AI Operator',
    purpose:
      'Evaluates flight disruptions, alternative routing, and stakeholder calendar openings when direct flights sell out.',
    parameters: '{ action: string, targetDate?: string }',
    safetyGate: 'Read-only schedule lookup',
  },
  {
    name: 'draft_patch_or_email',
    domain: 'Universal Gated Action',
    purpose:
      'Generates a code patch, research brief, SLA credit dispute, or travel reschedule plan and pauses at the Human-in-the-Loop Gate.',
    parameters: '{ actionType: string, target: string, summary: string, diffOrBody?: string }',
    safetyGate: 'Gated — requires operator approval before execution',
  },
];

export function ToolRegistryView({ toolStatuses }: ToolRegistryViewProps) {
  return (
    <section className="max-w-5xl mx-auto w-full flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-100">Autonomous Tool Registry</h1>
        <p className="text-sm text-slate-400 mt-1">
          Function declarations registered across Ops, Research, Workflow Automation, and Personal Operator agents.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {TOOL_SPECS.map((spec) => {
          const runtime = toolStatuses[spec.name] ?? {
            status: 'Ready',
            lastLatencyMs: null,
            callCount: 0,
          };
          return (
            <article
              key={spec.name}
              className="bg-[#0F1623] border border-slate-800/90 rounded-lg p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-mono font-semibold text-sky-300">
                    {spec.name}
                  </h2>
                  <span className="text-xs font-mono text-slate-400 tabular-nums">
                    Calls: {runtime.callCount}
                  </span>
                </div>
                <div className="mt-1 text-[11px] font-mono text-slate-500">{spec.domain}</div>
                <p className="mt-2 text-xs text-slate-300 leading-relaxed">{spec.purpose}</p>
              </div>

              <div className="space-y-2 pt-3 border-t border-slate-800/80 text-xs">
                <div>
                  <span className="text-slate-500">Schema: </span>
                  <code className="font-mono text-[11px] text-slate-300">{spec.parameters}</code>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-400">{spec.safetyGate}</span>
                  <span className="font-mono text-slate-300 tabular-nums">
                    {runtime.lastLatencyMs !== null
                      ? `Last: ${runtime.lastLatencyMs}ms`
                      : `State: ${runtime.status}`}
                  </span>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
