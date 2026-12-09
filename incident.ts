export type WorkflowDomain = 'ops' | 'research' | 'automation' | 'operator';

export type CircumstanceMode = 'standard' | 'tool_failure' | 'policy_conflict';

export type AgentPhase =
  | 'idle'
  | 'triaging'
  | 'investigating'
  | 'awaiting_approval'
  | 'executing'
  | 'verifying'
  | 'resolved'
  | 'failed';

export type AgentRole =
  | 'Planner Agent'
  | 'Triage Agent'
  | 'Investigator Agent'
  | 'Research Analyst'
  | 'Workflow Operator'
  | 'Remediation Planner'
  | 'Executor & Verifier';

export type ToolName =
  | 'check_service_health'
  | 'check_server_logs'
  | 'query_recent_commits'
  | 'search_knowledge_base'
  | 'query_workflow_records'
  | 'manage_schedule_and_tasks'
  | 'draft_patch_or_email';

export interface SubTask {
  id: string;
  title: string;
  targetTool: ToolName;
  status: 'pending' | 'in_progress' | 'completed' | 'failed';
}

export interface TraceEntry {
  id: string;
  timestamp: string;
  agent: AgentRole;
  type:
    | 'triage'
    | 'thought'
    | 'tool_call'
    | 'tool_result'
    | 'adaptation'
    | 'approval_gate'
    | 'execution'
    | 'verification'
    | 'summary';
  title: string;
  detail: string;
  toolName?: ToolName;
  toolInput?: Record<string, unknown>;
  toolOutput?: Record<string, unknown>;
  status?: 'ok' | 'warning' | 'error';
  durationMs?: number;
}

export interface ProposedAction {
  id: string;
  actionType:
    | 'deploy_hotfix'
    | 'rollback_commit'
    | 'apply_waf_rule'
    | 'send_incident_report'
    | 'scale_and_flush'
    | 'publish_research_brief'
    | 'submit_sla_dispute'
    | 'confirm_schedule_reroute';
  title: string;
  targetService: string;
  riskLevel: 'Low' | 'Medium' | 'High';
  blastRadius: string;
  summary: string;
  diffOrBody: string;
  verificationCommand: string;
  revision: number;
}

export interface MetricPoint {
  time: string;
  latencyMs: number;
  errorRatePct: number;
  throughputRps: number;
}

export interface ServiceHealthRow {
  service: string;
  status: 'Healthy' | 'Degraded' | 'Critical';
  errorRatePct: number;
  p95LatencyMs: number;
  saturationPct: number;
}

export interface SystemMetrics {
  overallStatus: 'Nominal' | 'Degraded' | 'Critical' | 'Recovering';
  p95LatencyMs: number;
  errorRatePct: number;
  throughputRps: number;
  uptimePct: number;
  history: MetricPoint[];
  services: ServiceHealthRow[];
}

export interface ExecutiveSummary {
  incidentId: string;
  rootCause: string;
  actionsTaken: string[];
  verificationOutcome: string;
  timeToResolveSec: number;
  postFixMetrics: {
    p95LatencyMs: number;
    errorRatePct: number;
  };
}

export interface ToolRuntimeState {
  status: 'Ready' | 'Executing' | 'Verified' | 'Warning';
  lastLatencyMs: number | null;
  callCount: number;
}

export interface IncidentRun {
  id: string;
  scenarioId: string;
  domain: WorkflowDomain;
  circumstance: CircumstanceMode;
  title: string;
  goal: string;
  demoMode: boolean;
  engineLabel:
    | 'Simulated Tools (Demo Mode)'
    | 'Gemini 4 Hydrogen (Live Tool Loop)'
    | 'Simulated Fallback (Key Unavailable)';
  phase: AgentPhase;
  createdAt: string;
  updatedAt: string;
  subtasks: SubTask[];
  trace: TraceEntry[];
  proposedAction: ProposedAction | null;
  rejectionHistory: string[];
  metrics: SystemMetrics;
  executiveSummary: ExecutiveSummary | null;
  toolStatuses: Record<ToolName, ToolRuntimeState>;
}

export interface ScenarioPreset {
  id: string;
  domain: WorkflowDomain;
  title: string;
  severity: 'SEV-1' | 'SEV-2' | 'RESEARCH' | 'WORKFLOW' | 'OPERATOR';
  service: string;
  description: string;
  goal: string;
}
