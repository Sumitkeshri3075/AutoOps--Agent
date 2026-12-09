import type {
  MetricPoint,
  ScenarioPreset,
  SystemMetrics,
  ToolName,
  ToolRuntimeState,
  WorkflowDomain,
} from '../src/types/incident.ts';

export const SCENARIO_PRESETS: ScenarioPreset[] = [
  {
    id: 'checkout-500-spike',
    domain: 'ops',
    title: 'Checkout API 500 Spike',
    severity: 'SEV-1',
    service: 'checkout-api',
    description:
      'HTTP 500 error rate jumped from 0.1% to 28.4% across US-East edge nodes with p95 latency exceeding 2,400ms.',
    goal:
      'Investigate the Checkout API 500 error spike, isolate the root cause across logs, service dependencies, and recent commits, and propose a safe remediation patch for approval.',
  },
  {
    id: 'suspicious-login-surge',
    domain: 'ops',
    title: 'Suspicious Login Surge',
    severity: 'SEV-1',
    service: 'auth-gateway',
    description:
      'Authentication traffic surged 9.4x baseline with 41% failed token exchanges originating from distributed edge ranges.',
    goal:
      'Investigate the suspicious login surge on auth-gateway, check whether rate limiting was bypassed in recent commits, and draft an emergency mitigation & security advisory.',
  },
  {
    id: 'redis-cache-stampede',
    domain: 'ops',
    title: 'Redis Cache Stampede',
    severity: 'SEV-2',
    service: 'session-cache',
    description:
      'Session cluster memory saturation reached 98% triggering key evictions and cascading origin read timeouts.',
    goal:
      'Diagnose the Redis session-cache stampede and origin latency cascade, trace any config or TTL regressions, and prepare a stabilization hotfix.',
  },
  {
    id: 'ai-market-research',
    domain: 'research',
    title: 'Edge AI Inference Benchmark',
    severity: 'RESEARCH',
    service: 'research-pipeline',
    description:
      'Compile a verified latency, cost-per-million-tokens, and quantization brief across open and hosted edge inference stacks.',
    goal:
      'Autonomously research Q4 edge AI inference benchmarks, cross-verify performance claims across primary sources, adapt if any source is paywalled or stale, and draft an executive brief for approval.',
  },
  {
    id: 'vendor-sla-reconciliation',
    domain: 'automation',
    title: 'Q4 Vendor SLA & Invoice Audit',
    severity: 'WORKFLOW',
    service: 'finance-erp-sync',
    description:
      'Reconcile Q4 cloud provider invoices against uptime telemetry to catch uncredited SLA breaches before auto-settlement.',
    goal:
      'Audit Q4 vendor invoice #INV-8841 against real uptime logs and contract SLA tiers, adapt if ERP sync endpoints fail, and draft a credit dispute memo for approval.',
  },
  {
    id: 'executive-travel-reroute',
    domain: 'operator',
    title: 'Flight Delay & Schedule Re-route',
    severity: 'OPERATOR',
    service: 'personal-operator',
    description:
      'Flight UA-418 delayed 3 hours, colliding with the 14:00 NYC Board Briefing and evening customer dinner.',
    goal:
      'Resolve the SFO-NYC travel disruption by checking flight alternatives, calendar conflicts, and stakeholder availability, adapting to sold-out routes, and preparing confirmed rebooking updates for approval.',
  },
];

export function inferDomainFromScenario(scenarioId: string, goal: string): WorkflowDomain {
  const preset = SCENARIO_PRESETS.find((s) => s.id === scenarioId);
  if (preset) return preset.domain;

  const lower = goal.toLowerCase();
  if (
    lower.includes('research') ||
    lower.includes('benchmark') ||
    lower.includes('market') ||
    lower.includes('paper') ||
    lower.includes('analyze competitors')
  ) {
    return 'research';
  }
  if (
    lower.includes('invoice') ||
    lower.includes('sla') ||
    lower.includes('workflow') ||
    lower.includes('reconcil') ||
    lower.includes('audit') ||
    lower.includes('crm') ||
    lower.includes('erp')
  ) {
    return 'automation';
  }
  if (
    lower.includes('calendar') ||
    lower.includes('flight') ||
    lower.includes('travel') ||
    lower.includes('meeting') ||
    lower.includes('schedule') ||
    lower.includes('book') ||
    lower.includes('personal')
  ) {
    return 'operator';
  }
  return 'ops';
}

function makeTimeSeries(
  points: Array<{ offsetMin: number; latencyMs: number; errorRatePct: number; throughputRps: number }>
): MetricPoint[] {
  const now = Date.now();
  return points.map((p) => {
    const d = new Date(now - p.offsetMin * 60_000);
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return {
      time: `${hh}:${mm}`,
      latencyMs: p.latencyMs,
      errorRatePct: p.errorRatePct,
      throughputRps: p.throughputRps,
    };
  });
}

export function createNominalMetrics(): SystemMetrics {
  return {
    overallStatus: 'Nominal',
    p95LatencyMs: 118,
    errorRatePct: 0.08,
    throughputRps: 1420,
    uptimePct: 99.98,
    history: makeTimeSeries([
      { offsetMin: 25, latencyMs: 112, errorRatePct: 0.05, throughputRps: 1380 },
      { offsetMin: 20, latencyMs: 115, errorRatePct: 0.06, throughputRps: 1405 },
      { offsetMin: 15, latencyMs: 121, errorRatePct: 0.09, throughputRps: 1430 },
      { offsetMin: 10, latencyMs: 116, errorRatePct: 0.07, throughputRps: 1410 },
      { offsetMin: 5, latencyMs: 119, errorRatePct: 0.08, throughputRps: 1425 },
      { offsetMin: 0, latencyMs: 118, errorRatePct: 0.08, throughputRps: 1420 },
    ]),
    services: [
      { service: 'checkout-api', status: 'Healthy', errorRatePct: 0.05, p95LatencyMs: 112, saturationPct: 34 },
      { service: 'auth-gateway', status: 'Healthy', errorRatePct: 0.09, p95LatencyMs: 84, saturationPct: 28 },
      { service: 'research-pipeline', status: 'Healthy', errorRatePct: 0.02, p95LatencyMs: 140, saturationPct: 24 },
      { service: 'personal-operator', status: 'Healthy', errorRatePct: 0.04, p95LatencyMs: 92, saturationPct: 19 },
    ],
  };
}

export function createIncidentMetrics(scenarioId: string, domain: WorkflowDomain): SystemMetrics {
  if (scenarioId === 'checkout-500-spike') {
    return {
      overallStatus: 'Critical',
      p95LatencyMs: 2480,
      errorRatePct: 28.4,
      throughputRps: 890,
      uptimePct: 98.42,
      history: makeTimeSeries([
        { offsetMin: 25, latencyMs: 118, errorRatePct: 0.08, throughputRps: 1420 },
        { offsetMin: 20, latencyMs: 124, errorRatePct: 0.11, throughputRps: 1445 },
        { offsetMin: 15, latencyMs: 490, errorRatePct: 4.8, throughputRps: 1360 },
        { offsetMin: 10, latencyMs: 1420, errorRatePct: 16.2, throughputRps: 1110 },
        { offsetMin: 5, latencyMs: 2190, errorRatePct: 24.9, throughputRps: 940 },
        { offsetMin: 0, latencyMs: 2480, errorRatePct: 28.4, throughputRps: 890 },
      ]),
      services: [
        { service: 'checkout-api', status: 'Critical', errorRatePct: 28.4, p95LatencyMs: 2480, saturationPct: 96 },
        { service: 'checkout-db-pool', status: 'Critical', errorRatePct: 34.1, p95LatencyMs: 1940, saturationPct: 100 },
        { service: 'payment-gateway', status: 'Healthy', errorRatePct: 0.12, p95LatencyMs: 142, saturationPct: 32 },
        { service: 'auth-gateway', status: 'Healthy', errorRatePct: 0.07, p95LatencyMs: 88, saturationPct: 29 },
      ],
    };
  }

  if (scenarioId === 'suspicious-login-surge') {
    return {
      overallStatus: 'Critical',
      p95LatencyMs: 1180,
      errorRatePct: 41.2,
      throughputRps: 4860,
      uptimePct: 99.1,
      history: makeTimeSeries([
        { offsetMin: 25, latencyMs: 86, errorRatePct: 0.2, throughputRps: 520 },
        { offsetMin: 20, latencyMs: 92, errorRatePct: 0.3, throughputRps: 540 },
        { offsetMin: 15, latencyMs: 260, errorRatePct: 11.4, throughputRps: 1840 },
        { offsetMin: 10, latencyMs: 640, errorRatePct: 26.8, throughputRps: 3120 },
        { offsetMin: 5, latencyMs: 990, errorRatePct: 37.5, throughputRps: 4390 },
        { offsetMin: 0, latencyMs: 1180, errorRatePct: 41.2, throughputRps: 4860 },
      ]),
      services: [
        { service: 'auth-gateway', status: 'Critical', errorRatePct: 41.2, p95LatencyMs: 1180, saturationPct: 93 },
        { service: 'geo-ip-enricher', status: 'Degraded', errorRatePct: 19.5, p95LatencyMs: 840, saturationPct: 88 },
        { service: 'token-signer', status: 'Degraded', errorRatePct: 4.1, p95LatencyMs: 310, saturationPct: 79 },
        { service: 'checkout-api', status: 'Healthy', errorRatePct: 0.09, p95LatencyMs: 121, saturationPct: 35 },
      ],
    };
  }

  if (scenarioId === 'redis-cache-stampede') {
    return {
      overallStatus: 'Degraded',
      p95LatencyMs: 1640,
      errorRatePct: 14.7,
      throughputRps: 1120,
      uptimePct: 99.24,
      history: makeTimeSeries([
        { offsetMin: 25, latencyMs: 95, errorRatePct: 0.05, throughputRps: 1480 },
        { offsetMin: 20, latencyMs: 110, errorRatePct: 0.12, throughputRps: 1460 },
        { offsetMin: 15, latencyMs: 390, errorRatePct: 2.9, throughputRps: 1390 },
        { offsetMin: 10, latencyMs: 910, errorRatePct: 8.4, throughputRps: 1250 },
        { offsetMin: 5, latencyMs: 1380, errorRatePct: 12.1, throughputRps: 1170 },
        { offsetMin: 0, latencyMs: 1640, errorRatePct: 14.7, throughputRps: 1120 },
      ]),
      services: [
        { service: 'session-cache', status: 'Critical', errorRatePct: 18.9, p95LatencyMs: 890, saturationPct: 98 },
        { service: 'user-profile-origin', status: 'Degraded', errorRatePct: 14.7, p95LatencyMs: 1640, saturationPct: 91 },
        { service: 'checkout-api', status: 'Degraded', errorRatePct: 3.2, p95LatencyMs: 420, saturationPct: 64 },
        { service: 'auth-gateway', status: 'Healthy', errorRatePct: 0.11, p95LatencyMs: 96, saturationPct: 33 },
      ],
    };
  }

  if (domain === 'research') {
    return {
      overallStatus: 'Degraded',
      p95LatencyMs: 920,
      errorRatePct: 22.0,
      throughputRps: 310,
      uptimePct: 99.4,
      history: makeTimeSeries([
        { offsetMin: 25, latencyMs: 180, errorRatePct: 1.0, throughputRps: 290 },
        { offsetMin: 20, latencyMs: 210, errorRatePct: 2.4, throughputRps: 300 },
        { offsetMin: 15, latencyMs: 540, errorRatePct: 14.0, throughputRps: 270 },
        { offsetMin: 10, latencyMs: 780, errorRatePct: 19.5, throughputRps: 295 },
        { offsetMin: 5, latencyMs: 920, errorRatePct: 22.0, throughputRps: 310 },
      ]),
      services: [
        { service: 'primary-journal-index', status: 'Degraded', errorRatePct: 22.0, p95LatencyMs: 920, saturationPct: 72 },
        { service: 'open-benchmark-mirror', status: 'Healthy', errorRatePct: 0.2, p95LatencyMs: 210, saturationPct: 31 },
        { service: 'citation-verifier', status: 'Healthy', errorRatePct: 0.4, p95LatencyMs: 165, saturationPct: 28 },
        { service: 'brief-synthesizer', status: 'Healthy', errorRatePct: 0.1, p95LatencyMs: 140, saturationPct: 22 },
      ],
    };
  }

  if (domain === 'automation') {
    return {
      overallStatus: 'Degraded',
      p95LatencyMs: 1310,
      errorRatePct: 16.8,
      throughputRps: 640,
      uptimePct: 99.18,
      history: makeTimeSeries([
        { offsetMin: 25, latencyMs: 140, errorRatePct: 0.2, throughputRps: 720 },
        { offsetMin: 20, latencyMs: 290, errorRatePct: 3.1, throughputRps: 690 },
        { offsetMin: 15, latencyMs: 740, errorRatePct: 9.8, throughputRps: 660 },
        { offsetMin: 10, latencyMs: 1120, errorRatePct: 14.2, throughputRps: 650 },
        { offsetMin: 5, latencyMs: 1310, errorRatePct: 16.8, throughputRps: 640 },
      ]),
      services: [
        { service: 'erp-invoice-ledger', status: 'Degraded', errorRatePct: 16.8, p95LatencyMs: 1310, saturationPct: 81 },
        { service: 'sla-telemetry-warehouse', status: 'Healthy', errorRatePct: 0.15, p95LatencyMs: 195, saturationPct: 37 },
        { service: 'billing-webhook-bus', status: 'Critical', errorRatePct: 24.5, p95LatencyMs: 1680, saturationPct: 94 },
        { service: 'dispute-drafter', status: 'Healthy', errorRatePct: 0.05, p95LatencyMs: 110, saturationPct: 18 },
      ],
    };
  }

  if (domain === 'operator') {
    return {
      overallStatus: 'Degraded',
      p95LatencyMs: 840,
      errorRatePct: 19.2,
      throughputRps: 420,
      uptimePct: 99.35,
      history: makeTimeSeries([
        { offsetMin: 25, latencyMs: 95, errorRatePct: 0.1, throughputRps: 440 },
        { offsetMin: 20, latencyMs: 260, errorRatePct: 5.5, throughputRps: 435 },
        { offsetMin: 15, latencyMs: 510, errorRatePct: 11.2, throughputRps: 430 },
        { offsetMin: 10, latencyMs: 730, errorRatePct: 16.4, throughputRps: 425 },
        { offsetMin: 5, latencyMs: 840, errorRatePct: 19.2, throughputRps: 420 },
      ]),
      services: [
        { service: 'airline-booking-gds', status: 'Critical', errorRatePct: 19.2, p95LatencyMs: 840, saturationPct: 89 },
        { service: 'calendar-sync-engine', status: 'Degraded', errorRatePct: 6.4, p95LatencyMs: 380, saturationPct: 54 },
        { service: 'stakeholder-notifier', status: 'Healthy', errorRatePct: 0.08, p95LatencyMs: 112, saturationPct: 24 },
        { service: 'expense-policy-guard', status: 'Healthy', errorRatePct: 0.02, p95LatencyMs: 75, saturationPct: 16 },
      ],
    };
  }

  return {
    overallStatus: 'Degraded',
    p95LatencyMs: 1490,
    errorRatePct: 17.5,
    throughputRps: 1040,
    uptimePct: 99.05,
    history: makeTimeSeries([
      { offsetMin: 25, latencyMs: 115, errorRatePct: 0.09, throughputRps: 1390 },
      { offsetMin: 20, latencyMs: 130, errorRatePct: 0.18, throughputRps: 1380 },
      { offsetMin: 15, latencyMs: 420, errorRatePct: 4.5, throughputRps: 1310 },
      { offsetMin: 10, latencyMs: 890, errorRatePct: 10.8, throughputRps: 1190 },
      { offsetMin: 5, latencyMs: 1260, errorRatePct: 15.1, throughputRps: 1090 },
      { offsetMin: 0, latencyMs: 1490, errorRatePct: 17.5, throughputRps: 1040 },
    ]),
    services: [
      { service: 'api-edge-router', status: 'Critical', errorRatePct: 17.5, p95LatencyMs: 1490, saturationPct: 92 },
      { service: 'core-worker-pool', status: 'Degraded', errorRatePct: 9.4, p95LatencyMs: 780, saturationPct: 84 },
      { service: 'primary-datastore', status: 'Degraded', errorRatePct: 5.1, p95LatencyMs: 520, saturationPct: 78 },
      { service: 'telemetry-ingest', status: 'Healthy', errorRatePct: 0.06, p95LatencyMs: 65, saturationPct: 31 },
    ],
  };
}

export function createRecoveredMetrics(current: SystemMetrics): SystemMetrics {
  const now = new Date();
  const fmt = (deltaMin: number) => {
    const d = new Date(now.getTime() + deltaMin * 60_000);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };

  const baseHistory = current.history.slice(-4);
  const recoveryPoints: MetricPoint[] = [
    ...baseHistory,
    {
      time: fmt(1),
      latencyMs: Math.max(185, Math.round(current.p95LatencyMs * 0.24)),
      errorRatePct: Number(Math.max(1.2, current.errorRatePct * 0.14).toFixed(2)),
      throughputRps: 1310,
    },
    {
      time: fmt(2),
      latencyMs: 124,
      errorRatePct: 0.09,
      throughputRps: 1445,
    },
  ];

  return {
    overallStatus: 'Nominal',
    p95LatencyMs: 124,
    errorRatePct: 0.09,
    throughputRps: 1445,
    uptimePct: 99.97,
    history: recoveryPoints,
    services: current.services.map((svc, idx) => ({
      service: svc.service,
      status: 'Healthy',
      errorRatePct: Number((0.04 + idx * 0.02).toFixed(2)),
      p95LatencyMs: 68 + idx * 24,
      saturationPct: 31 + idx * 5,
    })),
  };
}

export function createInitialToolStatuses(): Record<ToolName, ToolRuntimeState> {
  return {
    check_service_health: { status: 'Ready', lastLatencyMs: null, callCount: 0 },
    check_server_logs: { status: 'Ready', lastLatencyMs: null, callCount: 0 },
    query_recent_commits: { status: 'Ready', lastLatencyMs: null, callCount: 0 },
    search_knowledge_base: { status: 'Ready', lastLatencyMs: null, callCount: 0 },
    query_workflow_records: { status: 'Ready', lastLatencyMs: null, callCount: 0 },
    manage_schedule_and_tasks: { status: 'Ready', lastLatencyMs: null, callCount: 0 },
    draft_patch_or_email: { status: 'Ready', lastLatencyMs: null, callCount: 0 },
  };
}
