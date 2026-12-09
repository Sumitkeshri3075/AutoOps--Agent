import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Loader2,
  Play,
  Send,
  Settings2,
} from 'lucide-react';
import type {
  CircumstanceMode,
  ScenarioPreset,
  ToolName,
  ToolRuntimeState,
  WorkflowDomain,
} from '../types/incident';

interface LeftSidebarProps {
  scenarios: ScenarioPreset[];
  selectedScenarioId: string | null;
  demoMode: boolean;
  hasGeminiKey: boolean;
  circumstance: CircumstanceMode;
  isRunning: boolean;
  toolStatuses: Record<ToolName, ToolRuntimeState>;
  onToggleDemoMode: (next: boolean) => void;
  onChangeCircumstance: (next: CircumstanceMode) => void;
  onLaunchScenario: (scenarioId: string) => void;
  onLaunchCustomGoal: (goal: string) => void;
}

const TOOL_LABELS: Array<{ key: ToolName; label: string; scope: string }> = [
  { key: 'check_service_health', label: 'Service Health Probe', scope: 'SLOs & latency' },
  { key: 'check_server_logs', label: 'Server Log Scanner', scope: 'Error streams' },
  { key: 'query_recent_commits', label: 'Git Commit Auditor', scope: 'Recent deploys' },
  { key: 'search_knowledge_base', label: 'Research Index', scope: 'Benchmarks' },
  { key: 'query_workflow_records', label: 'ERP & SLA Ledger', scope: 'Invoices' },
  { key: 'manage_schedule_and_tasks', label: 'Travel & Calendar', scope: 'Schedules' },
  { key: 'draft_patch_or_email', label: 'Action Drafter', scope: 'Gated fixes' },
];

type DomainFilter = 'all' | WorkflowDomain;

const DOMAIN_TABS: Array<{ id: DomainFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'ops', label: 'IT Ops' },
  { id: 'research', label: 'Research' },
  { id: 'automation', label: 'Workflow' },
  { id: 'operator', label: 'Personal' },
];

const FRIENDLY_CATEGORY: Record<ScenarioPreset['severity'], string> = {
  'SEV-1': 'Urgent Outage',
  'SEV-2': 'Performance Issue',
  RESEARCH: 'Research Brief',
  WORKFLOW: 'Finance & SLA',
  OPERATOR: 'Travel & Schedule',
};

export function LeftSidebar({
  scenarios,
  selectedScenarioId,
  demoMode,
  hasGeminiKey,
  circumstance,
  isRunning,
  toolStatuses,
  onToggleDemoMode,
  onChangeCircumstance,
  onLaunchScenario,
  onLaunchCustomGoal,
}: LeftSidebarProps) {
  const [customGoal, setCustomGoal] = useState('');
  const [domainFilter, setDomainFilter] = useState<DomainFilter>('all');
  const [showAdvanced, setShowAdvanced] = useState(false);

  const filteredScenarios = useMemo(() => {
    if (domainFilter === 'all') return scenarios;
    return scenarios.filter((s) => s.domain === domainFilter);
  }, [scenarios, domainFilter]);

  const activeToolCount = useMemo(
    () => Object.values(toolStatuses).filter((t) => t.callCount > 0 || t.status === 'Executing').length,
    [toolStatuses]
  );

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customGoal.trim();
    if (!trimmed || isRunning) return;
    onLaunchCustomGoal(trimmed);
    setCustomGoal('');
  };

  return (
    <aside className="w-full lg:w-[310px] shrink-0 flex flex-col gap-5">
      {/* Ask the Agent Anything (Custom Goal First) */}
      <section className="bg-[#0F1623] border border-slate-800/90 rounded-lg p-4">
        <h2 className="text-sm font-semibold text-slate-100">Give the Agent a Goal</h2>
        <p className="text-xs text-slate-400 mt-1 leading-relaxed">
          Type any task in plain English, or pick a ready-made example below.
        </p>
        <form onSubmit={handleCustomSubmit} className="mt-3 flex flex-col gap-2.5">
          <textarea
            value={customGoal}
            onChange={(e) => setCustomGoal(e.target.value)}
            rows={2}
            maxLength={500}
            placeholder="e.g. Find why checkout is returning 500s, or re-route my delayed flight..."
            className="w-full rounded-md bg-[#080C14] border border-slate-800 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500 resize-none"
          />
          <button
            type="submit"
            disabled={isRunning || !customGoal.trim()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md bg-sky-500 text-slate-950 text-xs font-semibold hover:bg-sky-400 transition-colors disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
          >
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
            Start Task
          </button>
        </form>
      </section>

      {/* One-Click Example Scenarios */}
      <section className="bg-[#0F1623] border border-slate-800/90 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800/80 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-100">One-Click Examples</h2>
          <span className="text-xs text-slate-400 tabular-nums">
            {filteredScenarios.length} ready
          </span>
        </div>

        <div className="px-3 py-2 border-b border-slate-800/70 bg-[#0B101B]">
          <div className="flex items-center gap-1 overflow-x-auto">
            {DOMAIN_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setDomainFilter(tab.id)}
                className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  domainFilter === tab.id
                    ? 'bg-sky-500/15 text-sky-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-slate-800/70 max-h-[340px] overflow-y-auto">
          {filteredScenarios.map((scenario) => {
            const isSelected = selectedScenarioId === scenario.id;
            const categoryTone =
              scenario.severity === 'SEV-1'
                ? 'text-rose-400'
                : scenario.severity === 'SEV-2'
                  ? 'text-amber-400'
                  : scenario.severity === 'RESEARCH'
                    ? 'text-sky-400'
                    : scenario.severity === 'WORKFLOW'
                      ? 'text-emerald-400'
                      : 'text-indigo-300';

            return (
              <button
                key={scenario.id}
                type="button"
                disabled={isRunning}
                onClick={() => onLaunchScenario(scenario.id)}
                className={`w-full text-left p-3.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-400 ${
                  isSelected
                    ? 'bg-sky-500/10'
                    : 'hover:bg-slate-800/40 disabled:opacity-60 disabled:cursor-not-allowed'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-sm font-medium text-slate-100 leading-snug">
                    {scenario.title}
                  </span>
                  <Play className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" aria-hidden="true" />
                </div>
                <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-400">
                  <span className={`${categoryTone} font-medium`}>
                    {FRIENDLY_CATEGORY[scenario.severity]}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-[11px]">{scenario.service}</span>
                </div>
                <p className="mt-1.5 text-xs text-slate-400 leading-relaxed line-clamp-2">
                  {scenario.description}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Collapsible Settings & Tools */}
      <section className="bg-[#0F1623] border border-slate-800/90 rounded-lg overflow-hidden">
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-slate-800/30 transition-colors"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Settings2 className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
            <div>
              <div className="text-xs font-semibold text-slate-100">
                Engine & Tool Settings
              </div>
              <div className="text-[11px] text-slate-400">
                {demoMode ? 'Demo Sandbox' : hasGeminiKey ? 'Live Gemini' : 'Auto Fallback'} ·{' '}
                {activeToolCount > 0 ? `${activeToolCount} tools active` : '7 tools ready'}
              </div>
            </div>
          </div>
          {showAdvanced ? (
            <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
          )}
        </button>

        {showAdvanced && (
          <div className="border-t border-slate-800/80 p-4 flex flex-col gap-4">
            {/* Demo Mode Switch */}
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-medium text-slate-200">
                  Demo Mode (Simulated Tools)
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {demoMode
                    ? 'Uses fast deterministic tool responses.'
                    : hasGeminiKey
                      ? 'Uses live Gemini function calling.'
                      : 'Auto-falls back when key is absent.'}
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={demoMode}
                aria-label="Toggle Demo Mode"
                onClick={() => onToggleDemoMode(!demoMode)}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                  demoMode ? 'bg-sky-500 border-sky-400' : 'bg-slate-800 border-slate-700'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                    demoMode ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Test Condition */}
            <div className="pt-3 border-t border-slate-800/80">
              <div className="text-xs font-medium text-slate-300 mb-2">
                Test Condition
              </div>
              <div className="grid grid-cols-3 gap-1 p-1 bg-[#080C14] border border-slate-800 rounded-md">
                {(
                  [
                    { id: 'standard', label: 'Normal' },
                    { id: 'tool_failure', label: 'Tool Fails' },
                    { id: 'policy_conflict', label: 'Policy Cap' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeCircumstance(opt.id)}
                    className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                      circumstance === opt.id
                        ? 'bg-slate-800 text-slate-100'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Compact Tool List */}
            <div className="pt-3 border-t border-slate-800/80">
              <div className="text-xs font-medium text-slate-300 mb-2">Connected Tools</div>
              <div className="divide-y divide-slate-800/60">
                {TOOL_LABELS.map((tool) => {
                  const state = toolStatuses[tool.key];
                  return (
                    <div
                      key={tool.key}
                      className="py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="text-slate-200 truncate">{tool.label}</div>
                        <div className="text-[11px] text-slate-500">{tool.scope}</div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 font-mono tabular-nums text-[11px]">
                        {state?.status === 'Executing' && (
                          <>
                            <Loader2 className="w-3 h-3 text-sky-400 animate-spin" />
                            <span className="text-sky-400">Running</span>
                          </>
                        )}
                        {state?.status === 'Verified' && (
                          <>
                            <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                            <span className="text-emerald-400">
                              {state.lastLatencyMs !== null ? `${state.lastLatencyMs}ms` : 'Done'}
                            </span>
                          </>
                        )}
                        {state?.status === 'Warning' && (
                          <>
                            <AlertTriangle className="w-3 h-3 text-amber-400" />
                            <span className="text-amber-400">Pivot</span>
                          </>
                        )}
                        {(!state || state.status === 'Ready') && (
                          <>
                            <Activity className="w-3 h-3 text-slate-500" />
                            <span className="text-slate-400">Ready</span>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </section>

      <a
        href="/api/export-zip"
        download="autoops-commander.zip"
        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-slate-800/90 bg-[#0F1623] text-xs font-medium text-slate-200 hover:bg-slate-800/60 transition-colors"
      >
        <Download className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
        Download Project (.zip)
      </a>
    </aside>
  );
}
