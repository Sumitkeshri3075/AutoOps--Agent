import type {
  CircumstanceMode,
  ProposedAction,
  ToolName,
  WorkflowDomain,
} from '../src/types/incident.ts';

export interface ToolExecutionContext {
  scenarioId: string;
  domain: WorkflowDomain;
  circumstance: CircumstanceMode;
  goal: string;
  attemptCounts: Record<string, number>;
}

export interface ToolExecutionOutcome {
  ok: boolean;
  output: Record<string, unknown>;
  durationMs: number;
  adaptationNote?: string;
  proposedAction?: ProposedAction;
}

export async function executeOpsTool(
  toolName: ToolName,
  args: Record<string, unknown>,
  ctx: ToolExecutionContext
): Promise<ToolExecutionOutcome> {
  const start = Date.now();
  await new Promise((resolve) => setTimeout(resolve, 240));
  const key = `${toolName}`;
  ctx.attemptCounts[key] = (ctx.attemptCounts[key] ?? 0) + 1;
  const callIndex = ctx.attemptCounts[key];

  // 1. RESEARCH KNOWLEDGE BASE TOOL
  if (toolName === 'search_knowledge_base') {
    const query = String(args.query ?? ctx.goal);
    const source = String(args.source ?? 'primary_index');

    if (
      callIndex === 1 &&
      (ctx.circumstance === 'tool_failure' || source === 'primary_index')
    ) {
      return {
        ok: false,
        durationMs: Date.now() - start,
        adaptationNote:
          'Primary research index returned HTTP 403 Paywall / stale cache on Q4 vendor claims; pivoting to open benchmark mirrors and verified telemetry datasets.',
        output: {
          query,
          source: 'primary_journal_index',
          status: 'partial_failure',
          http_status: 403,
          error: 'Paywalled monograph blocked full extraction; 2025 baseline dataset marked stale.',
          fallback_sources_available: ['open-benchmark-mirror', 'arxiv-mlsys-2026'],
        },
      };
    }

    return {
      ok: true,
      durationMs: Date.now() - start,
      output: {
        query,
        source: 'open-benchmark-mirror + arxiv-mlsys-2026',
        verified_findings: [
          {
            stack: '4-bit INT4 TensorRT-LLM (Edge L40S)',
            ttft_ms: 42,
            throughput_tok_s: 168,
            cost_per_1m_tokens_usd: 0.14,
          },
          {
            stack: 'FP8 vLLM Managed Cluster',
            ttft_ms: 68,
            throughput_tok_s: 142,
            cost_per_1m_tokens_usd: 0.21,
          },
          {
            stack: 'Hosted Frontier API (Batch Tier)',
            ttft_ms: 215,
            throughput_tok_s: 94,
            cost_per_1m_tokens_usd: 0.45,
          },
        ],
        citation_confidence: 0.94,
        policy_constraint_note:
          ctx.circumstance === 'policy_conflict'
            ? 'SOC-2 data residency requires EU/US pinned endpoints; unpinned public edge nodes excluded.'
            : 'All benchmark runs verified reproducible across 3 independent seeds.',
      },
    };
  }

  // 2. WORKFLOW AUTOMATION ERP / SLA RECORDS TOOL
  if (toolName === 'query_workflow_records') {
    const recordType = String(args.recordType ?? 'invoice');

    if (
      callIndex === 1 &&
      (ctx.circumstance === 'tool_failure' || recordType === 'erp_webhook')
    ) {
      return {
        ok: false,
        durationMs: Date.now() - start,
        adaptationNote:
          'ERP billing-webhook-bus returned 504 Gateway Timeout; adapting workflow to query the immutable SLA telemetry warehouse directly and reconcile offline.',
        output: {
          record_type: recordType,
          status: 'timeout',
          error: '504 Gateway Timeout from billing-webhook-bus after 3000ms',
          fallback_warehouse: 'sla-telemetry-warehouse',
        },
      };
    }

    return {
      ok: true,
      durationMs: Date.now() - start,
      output: {
        invoice_id: 'INV-8841',
        vendor: 'NebulaCloud Compute',
        billed_amount_usd: 48200,
        contracted_uptime_sla_pct: 99.95,
        measured_q4_uptime_pct: 99.76,
        uncredited_outage_minutes: 252,
        eligible_sla_credit_usd: 4820,
        policy_flag:
          ctx.circumstance === 'policy_conflict'
            ? 'Auto-settlement threshold ($25,000) exceeded — dual finance + engineering sign-off required before payout.'
            : 'Auto-hold triggered due to 10% SLA credit discrepancy.',
      },
    };
  }

  // 3. PERSONAL AI OPERATOR SCHEDULE / TRAVEL TOOL
  if (toolName === 'manage_schedule_and_tasks') {
    const action = String(args.action ?? 'check_conflicts');

    if (
      callIndex === 1 &&
      (ctx.circumstance === 'tool_failure' || action === 'check_direct_flights')
    ) {
      return {
        ok: false,
        durationMs: Date.now() - start,
        adaptationNote:
          'Direct nonstop flight UA-420 sold out (0 seats remaining) and airline GDS spiked; pivoting to 1-stop morning connection + shifting afternoon 1:1 sync by 45 minutes.',
        output: {
          original_flight: 'UA-418 (SFO -> JFK) DELAYED +195m',
          conflict_event: '14:00 EST NYC Board Briefing',
          direct_rebook_status: 'UNAVAILABLE — 0 seats on nonstop UA-420',
          alternative_found: {
            flight: 'DL-114 (SFO 06:30 -> DTW -> JFK 13:05 EST)',
            buffer_before_board_min: 55,
            calendar_impact: 'Overlaps 09:30 PST Engineering Sync (can shift to 16:30 EST)',
          },
        },
      };
    }

    return {
      ok: true,
      durationMs: Date.now() - start,
      output: {
        traveler_calendar: 'sumitkeshri303@gmail.com',
        confirmed_slot_options: [
          {
            flight: 'DL-114 arriving JFK 13:05 EST',
            board_briefing_status: 'Protected (55 min transfer buffer)',
            rescheduled_sync: 'Engineering Sync moved from 09:30 PST to 16:30 EST (all 4 attendees free)',
          },
        ],
        policy_check:
          ctx.circumstance === 'policy_conflict'
            ? 'Fare delta (+$410) exceeds $300 auto-rebook cap; requires explicit operator approval.'
            : 'Within corporate travel policy; ready for operator confirmation.',
      },
    };
  }

  // 4. OPS: CHECK SERVICE HEALTH
  if (toolName === 'check_service_health') {
    const service = String(args.service ?? 'checkout-api').toLowerCase();

    if (ctx.scenarioId === 'checkout-500-spike') {
      if (service.includes('payment')) {
        return {
          ok: true,
          durationMs: Date.now() - start,
          output: {
            service: 'payment-gateway',
            status: 'healthy',
            http_5xx_rate_pct: 0.12,
            p95_latency_ms: 142,
            note: 'Downstream payment processor responding normally; failure originates upstream in checkout-api.',
          },
        };
      }
      return {
        ok: false,
        durationMs: Date.now() - start,
        adaptationNote:
          'check_service_health detected checkout-db-pool at 100% active connections and checkout-worker telemetry endpoint timing out; pivoting log inspection to checkout-db-pool and recent commits.',
        output: {
          service: 'checkout-api',
          status: 'critical',
          http_500_rate_pct: 28.4,
          p95_latency_ms: 2480,
          dependencies: {
            'checkout-db-pool': { status: 'exhausted', active_connections: '200/200', wait_queue: 412 },
            'payment-gateway': { status: 'healthy', p95_latency_ms: 142 },
            'checkout-worker-metrics': { status: 'unreachable', error: 'ETIMEDOUT after 1500ms' },
          },
        },
      };
    }

    if (ctx.scenarioId === 'suspicious-login-surge') {
      if (service.includes('geo')) {
        return {
          ok: false,
          durationMs: Date.now() - start,
          adaptationNote:
            'geo-ip-enricher health probe returned HTTP 503 under burst load; adapting investigation to inspect raw auth-gateway edge access logs directly.',
          output: {
            service: 'geo-ip-enricher',
            status: 'unavailable',
            http_status: 503,
            error: 'upstream queue overflow',
          },
        };
      }
      return {
        ok: false,
        durationMs: Date.now() - start,
        adaptationNote:
          'auth-gateway shows 9.4x request surge concentrated on /v2/oauth/token while geo-ip-enricher is degraded; checking server logs for ASN patterns and recent auth commits.',
        output: {
          service: 'auth-gateway',
          status: 'critical',
          requests_per_sec: 4860,
          baseline_rps: 515,
          http_401_429_pct: 41.2,
          dependencies: {
            'geo-ip-enricher': { status: 'degraded', error_rate_pct: 19.5 },
            'token-signer': { status: 'degraded', cpu_pct: 89 },
          },
        },
      };
    }

    if (ctx.scenarioId === 'redis-cache-stampede') {
      return {
        ok: false,
        durationMs: Date.now() - start,
        adaptationNote:
          'session-cache hit ratio collapsed to 14.2% with maxmemory eviction storm; shifting focus to cache TTL logs and recent config deployments.',
        output: {
          service: 'session-cache',
          status: 'critical',
          memory_used_pct: 98.4,
          cache_hit_ratio_pct: 14.2,
          evicted_keys_per_sec: 14200,
          origin_read_p95_ms: 1640,
        },
      };
    }

    return {
      ok: callIndex > 1,
      durationMs: Date.now() - start,
      adaptationNote:
        callIndex === 1
          ? `Health probe on ${service} returned elevated saturation and delayed downstream responses; adapting next check to inspect logs and recent deployments.`
          : undefined,
      output: {
        service,
        status: 'degraded',
        error_rate_pct: 17.5,
        p95_latency_ms: 1490,
        saturated_component: 'worker-connection-pool',
        note: `Captured live probe metrics for goal: ${ctx.goal.slice(0, 90)}`,
      },
    };
  }

  // 5. OPS: CHECK SERVER LOGS
  if (toolName === 'check_server_logs') {
    const service = String(args.service ?? 'checkout-api').toLowerCase();

    if (ctx.scenarioId === 'checkout-500-spike') {
      if (callIndex === 1 && !service.includes('db') && !service.includes('pool')) {
        return {
          ok: true,
          durationMs: Date.now() - start,
          output: {
            service,
            window_minutes: Number(args.timeWindowMinutes ?? 15),
            total_errors: 1482,
            top_signatures: [
              {
                code: 'ERR_PG_POOL_EXHAUSTED',
                count: 1120,
                sample:
                  '2026-12-08T20:58:14Z ERROR checkout-api/sessionStore.ts:48 FATAL: sorry, too many clients already (pg_pool max=200)',
              },
              {
                code: 'ERR_UPSTREAM_TIMEOUT',
                count: 362,
                sample:
                  '2026-12-08T20:59:02Z ERROR checkout-api/routes/checkout.ts:112 Acquire connection timeout after 5000ms',
              },
            ],
          },
        };
      }
      return {
        ok: true,
        durationMs: Date.now() - start,
        output: {
          service: 'checkout-db-pool',
          window_minutes: 15,
          idle_in_transaction_clients: 184,
          leaked_connections_per_min: 46,
          sample:
            '2026-12-08T21:01:09Z WARN pgbouncer: client_login_timeout; unpooled direct pg.Client instances opened by checkout-api v2.18.4 without client.end()',
        },
      };
    }

    if (ctx.scenarioId === 'suspicious-login-surge') {
      return {
        ok: true,
        durationMs: Date.now() - start,
        output: {
          service: 'auth-gateway',
          window_minutes: Number(args.timeWindowMinutes ?? 15),
          suspicious_pattern: 'credential_stuffing_bypass',
          source_asn: 'AS49102 (38 rotating exit nodes)',
          targeted_endpoint: '/v2/oauth/token',
          rate_limiter_status: 'BYPASSED — x-rate-limit middleware not mounted on /v2/oauth/token',
          sample_requests: [
            'POST /v2/oauth/token 401 ip=185.220.101.44 ua="Mozilla/5.0 (Headless)"',
            'POST /v2/oauth/token 401 ip=185.220.101.79 ua="Python-urllib/3.11"',
          ],
        },
      };
    }

    if (ctx.scenarioId === 'redis-cache-stampede') {
      return {
        ok: true,
        durationMs: Date.now() - start,
        output: {
          service: 'session-cache',
          window_minutes: 15,
          eviction_policy: 'allkeys-lru',
          hot_key_misses: 48920,
          sample:
            '2026-12-08T21:00:44Z ERROR session-cache: OOM command not allowed when used memory > maxmemory; mass TTL=0 fallback writing unbounded session blobs',
        },
      };
    }

    return {
      ok: true,
      durationMs: Date.now() - start,
      output: {
        service,
        window_minutes: Number(args.timeWindowMinutes ?? 15),
        matched_errors: 412,
        top_signatures: [
          {
            code: 'ERR_CONFIG_REGRESSION',
            count: 318,
            sample: `ERROR ${service}: Circuit breaker opened due to burst timeout on downstream handler`,
          },
          {
            code: 'ERR_RETRY_STORM',
            count: 94,
            sample: `WARN ${service}: Exponential backoff disabled in latest deploy; synchronous retry storm detected`,
          },
        ],
      },
    };
  }

  // 6. OPS: QUERY RECENT COMMITS
  if (toolName === 'query_recent_commits') {
    if (ctx.scenarioId === 'checkout-500-spike') {
      return {
        ok: true,
        durationMs: Date.now() - start,
        output: {
          repo: 'core-commerce/checkout-api',
          branch: 'main',
          commits: [
            {
              sha: 'c84f21a',
              author: 'dev-bot-release',
              timestamp: '16 minutes ago',
              message: 'refactor: switch checkout session store to unpooled per-request pg.Client',
              files_changed: ['src/db/sessionStore.ts', 'config/pgbouncer.ini'],
              suspect_score: 0.96,
            },
            {
              sha: 'b12d09e',
              author: 'm.chen',
              timestamp: '3 hours ago',
              message: 'chore: update tax table rounding precision',
              files_changed: ['src/pricing/tax.ts'],
              suspect_score: 0.04,
            },
          ],
        },
      };
    }

    if (ctx.scenarioId === 'suspicious-login-surge') {
      return {
        ok: true,
        durationMs: Date.now() - start,
        output: {
          repo: 'platform-security/auth-gateway',
          branch: 'main',
          commits: [
            {
              sha: '9a12e04',
              author: 'r.patel',
              timestamp: '22 minutes ago',
              message: 'feat(oauth): split /v2/oauth/token router from legacy /login middleware',
              files_changed: ['src/routes/oauthV2.ts', 'src/middleware/rateLimit.ts'],
              suspect_score: 0.94,
            },
          ],
        },
      };
    }

    if (ctx.scenarioId === 'redis-cache-stampede') {
      return {
        ok: true,
        durationMs: Date.now() - start,
        output: {
          repo: 'core-infra/session-cache',
          branch: 'main',
          commits: [
            {
              sha: 'e73b910',
              author: 'a.novak',
              timestamp: '19 minutes ago',
              message: 'perf: remove session TTL jitter and bump payload serialization fields',
              files_changed: ['src/cache/sessionWriter.ts'],
              suspect_score: 0.93,
            },
          ],
        },
      };
    }

    return {
      ok: true,
      durationMs: Date.now() - start,
      output: {
        repo: String(args.repo ?? 'platform/core-services'),
        branch: String(args.branch ?? 'main'),
        commits: [
          {
            sha: 'f41c82b',
            author: 'ci-deploy',
            timestamp: '18 minutes ago',
            message: 'fix: increase worker concurrency without bounded queue or backoff',
            files_changed: ['src/worker/pool.ts', 'config/runtime.yaml'],
            suspect_score: 0.91,
          },
        ],
      },
    };
  }

  // 7. UNIVERSAL GATED ACTION: DRAFT PATCH OR EMAIL / BRIEF / REROUTE
  const actionTypeArg = String(args.actionType ?? '');
  const targetArg = String(args.target ?? '');
  const summaryArg = String(args.summary ?? '');
  const diffArg = String(args.diffOrBody ?? '');

  let proposedAction: ProposedAction;

  if (ctx.domain === 'research') {
    proposedAction = {
      id: `act-${Date.now()}`,
      actionType: 'publish_research_brief',
      title: summaryArg || 'Publish Verified Edge AI Inference Benchmark Brief to Engineering Leadership',
      targetService: targetArg || 'research-pipeline (exec-digest)',
      riskLevel: 'Low',
      blastRadius: 'Publishes executive comparison matrix to #architecture-briefings and exports citation bundle.',
      summary:
        summaryArg ||
        'Synthesized 3 verified open benchmark sources (bypassing paywalled primary source): 4-bit INT4 TensorRT-LLM reduces TTFT by 80% ($0.14/1M tokens) vs hosted batch tier.',
      diffOrBody:
        diffArg ||
        `# Executive Research Brief: Q4 Edge AI Inference\n\n## Verified Benchmark Comparison\n1. INT4 TensorRT-LLM (L40S): 42ms TTFT · 168 tok/s · $0.14 / 1M tokens\n2. FP8 vLLM Cluster: 68ms TTFT · 142 tok/s · $0.21 / 1M tokens\n3. Hosted Batch API: 215ms TTFT · 94 tok/s · $0.45 / 1M tokens\n\nRecommendation: Migrate latency-critical classifier routes to INT4 TensorRT-LLM.`,
      verificationCommand: 'citation-lint --strict && digest-cli verify-links',
      revision: callIndex,
    };
  } else if (ctx.domain === 'automation') {
    proposedAction = {
      id: `act-${Date.now()}`,
      actionType: 'submit_sla_dispute',
      title: summaryArg || 'Place Payment Hold on INV-8841 & Dispatch $4,820 SLA Credit Memo',
      targetService: targetArg || 'finance-erp-sync (NebulaCloud)',
      riskLevel: ctx.circumstance === 'policy_conflict' ? 'High' : 'Medium',
      blastRadius: 'Pauses $48,200 auto-ACH settlement and files documented 252-minute SLA credit dispute.',
      summary:
        summaryArg ||
        'Reconciled SLA telemetry warehouse after ERP webhook timeout: Q4 uptime measured 99.76% vs 99.95% SLA, qualifying for a $4,820 (10%) invoice credit.',
      diffOrBody:
        diffArg ||
        `TO: billing-disputes@nebulacloud.example\nSUBJECT: SLA Credit Claim — Invoice INV-8841 ($4,820.00)\n\nMeasured Q4 Uptime: 99.76% (252 uncredited outage minutes)\nContracted Tier: 99.95% -> 10% Credit Triggered\nAdjusted Settlement Total: $43,380.00`,
      verificationCommand: 'erp-cli verify-hold INV-8841 && ledger-audit --diff',
      revision: callIndex,
    };
  } else if (ctx.domain === 'operator') {
    proposedAction = {
      id: `act-${Date.now()}`,
      actionType: 'confirm_schedule_reroute',
      title: summaryArg || 'Rebook onto DL-114 (Arrives 13:05 EST) & Reschedule 09:30 Sync to 16:30 EST',
      targetService: targetArg || 'personal-operator (travel + calendar)',
      riskLevel: ctx.circumstance === 'policy_conflict' ? 'High' : 'Medium',
      blastRadius: 'Issues DL-114 itinerary confirmation and sends updated calendar invite to 4 team members.',
      summary:
        summaryArg ||
        'Protects 14:00 EST NYC Board Briefing with 55-minute airport transfer buffer while moving the overlapping Engineering Sync to 16:30 EST.',
      diffOrBody:
        diffArg ||
        `FLIGHT REBOOK: UA-418 (Delayed) -> DL-114 (SFO 06:30 PST -> JFK 13:05 EST)\nCALENDAR PROTECTED: 14:00 EST NYC Board Briefing (In-Person)\nMEETING MOVED: Engineering Sync -> 16:30 EST (4/4 attendees available)`,
      verificationCommand: 'calendar-cli check-conflicts && gds-cli confirm-pnr',
      revision: callIndex,
    };
  } else if (ctx.scenarioId === 'checkout-500-spike') {
    proposedAction = {
      id: `act-${Date.now()}`,
      actionType: 'rollback_commit',
      title: summaryArg || 'Rollback commit c84f21a & restore PgBouncer pooled checkout connections',
      targetService: targetArg || 'checkout-api (prod-us-east)',
      riskLevel: 'Medium',
      blastRadius: 'Restarts 12 checkout-api pods rolling 25% at a time; zero active cart data loss.',
      summary:
        summaryArg ||
        'Revert unpooled per-request pg.Client regression (c84f21a), restore shared pooler (max=120), and drain idle-in-transaction connections.',
      diffOrBody:
        diffArg ||
        `--- a/src/db/sessionStore.ts\n+++ b/src/db/sessionStore.ts\n- const client = new pg.Client(process.env.DATABASE_URL);\n- await client.connect();\n+ import { checkoutPool } from './pool';\n+ const client = await checkoutPool.connect();\n  try {\n    return await client.query(SQL_GET_SESSION, [id]);\n+ } finally {\n+   client.release();\n  }`,
      verificationCommand: 'curl -sS https://internal/checkout-api/healthz && pgbouncer-cli show pools',
      revision: callIndex,
    };
  } else if (ctx.scenarioId === 'suspicious-login-surge') {
    proposedAction = {
      id: `act-${Date.now()}`,
      actionType: 'apply_waf_rule',
      title: summaryArg || 'Enforce rate-limit middleware on /v2/oauth/token & block AS49102 burst',
      targetService: targetArg || 'auth-gateway (edge-waf + api)',
      riskLevel: 'Medium',
      blastRadius: 'Rate-limits AS49102 exit IPs (38 addresses) and caps /v2/oauth/token to 30 req/min/IP.',
      summary:
        summaryArg ||
        'Restore shared rate-limit middleware removed in commit 9a12e04, deploy edge WAF rule #49102, and dispatch security incident summary to SecOps.',
      diffOrBody:
        diffArg ||
        `--- a/src/routes/oauthV2.ts\n+++ b/src/routes/oauthV2.ts\n+ import { strictAuthRateLimit } from '../middleware/rateLimit';\n- router.post('/v2/oauth/token', issueTokenHandler);\n+ router.post('/v2/oauth/token', strictAuthRateLimit({ max: 30, windowSec: 60 }), issueTokenHandler);\n\n# Edge WAF Rule\nACTION: CHALLENGE_AND_THROTTLE\nMATCH: asn == 49102 AND path == "/v2/oauth/token"`,
      verificationCommand: 'wafctl verify rule-49102 && curl -I /v2/oauth/token',
      revision: callIndex,
    };
  } else if (ctx.scenarioId === 'redis-cache-stampede') {
    proposedAction = {
      id: `act-${Date.now()}`,
      actionType: 'scale_and_flush',
      title: summaryArg || 'Restore bounded TTL jitter (300s ±45s) & purge bloated session keys',
      targetService: targetArg || 'session-cache (redis-cluster-02)',
      riskLevel: 'Medium',
      blastRadius: 'Re-enables staggered TTL expiration and trims oversized unreferenced profile keys.',
      summary:
        summaryArg ||
        'Apply TTL jitter hotfix reverting e73b910, enable request coalescing (singleflight) on origin miss, and reclaim 42% cluster memory.',
      diffOrBody:
        diffArg ||
        `--- a/src/cache/sessionWriter.ts\n+++ b/src/cache/sessionWriter.ts\n- const ttlSeconds = 0; // no expiry\n+ const jitter = Math.floor(Math.random() * 90) - 45;\n+ const ttlSeconds = 300 + jitter;\n+ await redis.set(key, compactPayload, 'EX', ttlSeconds);`,
      verificationCommand: 'redis-cli info stats | grep keyspace_hits && curl /health/session-cache',
      revision: callIndex,
    };
  } else {
    proposedAction = {
      id: `act-${Date.now()}`,
      actionType: actionTypeArg === 'send_incident_report' ? 'send_incident_report' : 'deploy_hotfix',
      title: summaryArg || 'Deploy bounded retry & concurrency hotfix for affected service',
      targetService: targetArg || 'api-edge-router (production)',
      riskLevel: 'Medium',
      blastRadius: 'Applies capped concurrency + exponential jitter backoff across active worker replicas.',
      summary:
        summaryArg ||
        'Restore bounded connection queue, enforce jittered exponential backoff, and verify error rate drops below 0.5%.',
      diffOrBody:
        diffArg ||
        `--- a/src/worker/pool.ts\n+++ b/src/worker/pool.ts\n- maxConcurrency: 500,\n- retryBackoff: 'none',\n+ maxConcurrency: 64,\n+ retryBackoff: 'exponential-jitter',`,
      verificationCommand: 'service-probe --target api-edge-router --assert error_rate<0.5%',
      revision: callIndex,
    };
  }

  return {
    ok: true,
    durationMs: Date.now() - start,
    proposedAction,
    output: {
      draft_id: proposedAction.id,
      status: 'pending_human_approval',
      action_type: proposedAction.actionType,
      target: proposedAction.targetService,
      risk_level: proposedAction.riskLevel,
      summary: proposedAction.summary,
    },
  };
}
