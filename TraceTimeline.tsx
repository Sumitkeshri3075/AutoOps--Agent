import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Download,
  FileCode2,
  GitBranch,
  Loader2,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { AgentPhase, IncidentRun, TraceEntry } from '../types/incident';

interface TraceTimelineProps {
  incident: IncidentRun | null;
  onStartScenario: (scenarioId: string) => void;
}

type TraceFilter = 'all' | 'tools' | 'reasoning';

const PHASES: Array<{ key: string; label: string }> = [
  { key: 'triage', label: '1. Plan' },
  { key: 'investigate', label: '2. Investigate' },
  { key: 'approve', label: '3. Approve' },
  { key: 'verify', label: '4. Verify' },
];

const QUICK_STARTERS = [
  {
    id: 'checkout-500-spike',
    category: 'IT Incident',
    title: 'Fix Checkout 500 Errors',
    subtitle: 'Find why checkout failed and prepare a safe code fix.',
  },
  {
    id: 'ai-market-research',
    category: 'Research Assistant',
    title: 'Research Edge AI Costs',
    subtitle: 'Compare latency & cost across benchmarks, even if sources fail.',
  },
  {
    id: 'vendor-sla-reconciliation',
    category: 'Workflow Automation',
    title: 'Audit Q4 Vendor Invoice',
    subtitle: 'Verify uptime SLA breaches and draft a $4,820 credit claim.',
  },
  {
    id: 'executive-travel-reroute',
    category: 'Personal Operator',
    title: 'Re-route Delayed Flight',
    subtitle: 'Find an alternate flight and reschedule conflicting meetings.',
  },
];

function getPhaseIndex(phase: AgentPhase): number {
  if (phase === 'triaging') return 0;
  if (phase === 'investigating') return 1;
  if (phase === 'awaiting_approval') return 2;
  if (phase === 'executing' || phase === 'verifying' || phase === 'resolved') return 3;
  return -1;
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function TracePayloadBlock({
  label,
  data,
}: {
  label: string;
  data: Record<string, unknown>;
}) {
  const [copied, setCopied] = useState(false);
  const formatted = useMemo(() => JSON.stringify(data, null, 2), [data]);

  const handleCopy = () => {
    void navigator.clipboard.writeText(formatted);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="mt-2.5 rounded-md bg-[#080C14] border border-slate-800/90 overflow-hidden">
      <div className="px-3 py-1.5 border-b border-slate-800/80 flex items-center justify-between text-[11px] font-mono text-slate-400">
        <span>{label}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 text-slate-400 hover:text-slate-200 transition-colors"
        >
          {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="p-3 text-xs font-mono text-slate-300 overflow-x-auto leading-relaxed">
        {formatted}
      </pre>
    </div>
  );
}

function TraceCard({
  entry,
  defaultShowJson,
}: {
  entry: TraceEntry;
  defaultShowJson: boolean;
}) {
  const [showJson, setShowJson] = useState(defaultShowJson);
  const isAdaptation = entry.type === 'adaptation';
  const isApproval = entry.type === 'approval_gate';
  const isError = entry.status === 'error';
  const hasPayload = Boolean(entry.toolInput || entry.toolOutput);

  const containerTone = isAdaptation || isApproval
    ? 'bg-amber-950/20 border-amber-800/60'
    : isError
      ? 'bg-rose-950/20 border-rose-800/60'
      : entry.type === 'verification' || entry.type === 'summary'
        ? 'bg-emerald-950/15 border-emerald-800/50'
        : 'bg-[#0F1623] border-slate-800/90';

  const typeLabel =
    entry.type === 'triage'
      ? 'Plan'
      : entry.type === 'thought'
        ? 'Reasoning'
        : entry.type === 'tool_call'
          ? 'Tool Step'
          : entry.type === 'tool_result'
            ? 'Tool Result'
            : entry.type === 'adaptation'
              ? 'Adapted Plan'
              : entry.type === 'approval_gate'
                ? 'Needs Approval'
                : entry.type === 'execution'
                  ? 'Executed'
                  : entry.type === 'verification'
                    ? 'Verified'
                    : 'Summary';

  const isJsonExpanded = defaultShowJson || showJson;

  return (
    <article className={`rounded-lg border p-3.5 ${containerTone}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <div className="flex items-center gap-2">
          <span className="text-slate-200 font-medium">{entry.agent}</span>
          <span aria-hidden="true">·</span>
          <span
            className={
              isAdaptation || isApproval
                ? 'text-amber-400 font-medium'
                : entry.type === 'verification' || entry.type === 'summary'
                  ? 'text-emerald-400 font-medium'
                  : entry.type === 'tool_call'
                    ? 'text-sky-400'
                    : 'text-slate-400'
            }
          >
            {typeLabel}
          </span>
          {entry.toolName && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-[11px] text-sky-300">{entry.toolName}</span>
            </>
          )}
        </div>
        <div className="flex items-center gap-2 font-mono tabular-nums text-[11px] text-slate-500">
          {typeof entry.durationMs === 'number' && <span>{entry.durationMs}ms</span>}
          <span>{formatTime(entry.timestamp)}</span>
        </div>
      </div>

      <div className="mt-1.5 flex items-start justify-between gap-3">
        <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
          {(isAdaptation || isApproval) && (
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
          )}
          {(entry.type === 'verification' || entry.type === 'summary') && (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
          )}
          <span>{entry.title}</span>
        </h3>

        {hasPayload && !defaultShowJson && (
          <button
            type="button"
            onClick={() => setShowJson((v) => !v)}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 hover:text-slate-200 shrink-0 whitespace-nowrap"
          >
            <span>{showJson ? 'Hide Data' : 'View Data'}</span>
            {showJson ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        )}
      </div>

      <p className="mt-1 text-sm text-slate-300 leading-relaxed">{entry.detail}</p>

      {isJsonExpanded && entry.toolInput && (
        <TracePayloadBlock label="Input Parameters" data={entry.toolInput} />
      )}
      {isJsonExpanded && entry.toolOutput && (
        <TracePayloadBlock label="Tool Response" data={entry.toolOutput} />
      )}
    </article>
  );
}

export function TraceTimeline({
  incident,
  onStartScenario,
}: TraceTimelineProps) {
  const [filter, setFilter] = useState<TraceFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAllJson, setShowAllJson] = useState(false);
  const [summaryCopied, setSummaryCopied] = useState(false);

  const filteredTrace = useMemo(() => {
    if (!incident) return [];
    return incident.trace.filter((entry) => {
      if (filter === 'tools' && entry.type !== 'tool_call' && entry.type !== 'tool_result') {
        return false;
      }
      if (
        filter === 'reasoning' &&
        entry.type !== 'thought' &&
        entry.type !== 'triage' &&
        entry.type !== 'adaptation'
      ) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${entry.title} ${entry.detail} ${entry.agent} ${entry.toolName ?? ''}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [incident, filter, searchQuery]);

  if (!incident) {
    return (
      <main className="flex-1 min-w-0 flex flex-col gap-6">
        <section className="bg-[#0F1623] border border-slate-800/90 rounded-lg p-6 sm:p-8">
          <div className="text-xs font-medium text-sky-400">
            Ready to Assist
          </div>
          <h1 className="mt-2 text-2xl font-semibold text-slate-100 tracking-tight text-balance max-w-xl">
            Pick a Task to Watch the Agent Work Step-by-Step
          </h1>
          <p className="mt-2 text-sm text-slate-400 leading-relaxed max-w-2xl">
            Choose any example below—or type your own goal on the left. The agent will plan the
            steps, check tools, adapt if something fails, and ask for your approval before making
            any changes.
          </p>

          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {QUICK_STARTERS.map((starter) => (
              <button
                key={starter.id}
                type="button"
                onClick={() => onStartScenario(starter.id)}
                className="text-left p-4 rounded-lg bg-[#080C14] border border-slate-800/90 hover:border-sky-500/60 hover:bg-slate-900/60 transition-colors group"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-sky-400">{starter.category}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-sky-400 transition-colors" />
                </div>
                <div className="mt-1.5 text-sm font-semibold text-slate-100">
                  {starter.title}
                </div>
                <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                  {starter.subtitle}
                </p>
              </button>
            ))}
          </div>
        </section>
      </main>
    );
  }

  const activePhaseIdx = getPhaseIndex(incident.phase);

  const guidanceBanner =
    incident.phase === 'triaging'
      ? 'Step 1 of 4: Breaking your goal into concrete tasks...'
      : incident.phase === 'investigating'
        ? 'Step 2 of 4: Running tools and adapting to live results...'
        : incident.phase === 'awaiting_approval'
          ? 'Step 3 of 4: Paused for your review — approve or adjust the proposed action on the right.'
          : incident.phase === 'executing' || incident.phase === 'verifying'
            ? 'Step 4 of 4: Executing your approved action and verifying recovery...'
            : incident.phase === 'resolved'
              ? 'All done — the action succeeded and the summary is ready below.'
              : null;

  const handleCopySummary = () => {
    if (!incident.executiveSummary) return;
    const text = [
      `Task: ${incident.title} (${incident.id})`,
      `Root Cause / Findings: ${incident.executiveSummary.rootCause}`,
      `Actions Taken:\n- ${incident.executiveSummary.actionsTaken.join('\n- ')}`,
      `Verification: ${incident.executiveSummary.verificationOutcome}`,
    ].join('\n\n');
    void navigator.clipboard.writeText(text);
    setSummaryCopied(true);
    setTimeout(() => setSummaryCopied(false), 1600);
  };

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(incident, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${incident.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <main className="flex-1 min-w-0 flex flex-col gap-5">
      {/* Header & Guided Step Banner */}
      <section className="bg-[#0F1623] border border-slate-800/90 rounded-lg p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span>{incident.engineLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{formatTime(incident.createdAt)}</span>
            </div>
            <h1 className="mt-1.5 text-xl font-semibold text-slate-100 tracking-tight text-balance">
              {incident.title}
            </h1>
            <p className="mt-1 text-sm text-slate-400 leading-relaxed">{incident.goal}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0 text-xs font-medium">
            {(incident.phase === 'triaging' ||
              incident.phase === 'investigating' ||
              incident.phase === 'executing' ||
              incident.phase === 'verifying') && (
              <span className="inline-flex items-center gap-1.5 text-sky-400">
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                Working
              </span>
            )}
            {incident.phase === 'awaiting_approval' && (
              <span className="inline-flex items-center gap-1.5 text-amber-400">
                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                Waiting for Approval
              </span>
            )}
            {incident.phase === 'resolved' && (
              <span className="inline-flex items-center gap-1.5 text-emerald-400">
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                Completed
              </span>
            )}
          </div>
        </div>

        {/* 4-Step Progress Bar */}
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2 pt-4 border-t border-slate-800/80">
          {PHASES.map((step, idx) => {
            const isComplete = incident.phase === 'resolved' || activePhaseIdx > idx;
            const isCurrent = incident.phase !== 'resolved' && activePhaseIdx === idx;
            return (
              <div
                key={step.key}
                className={`rounded-md px-3 py-2 border text-xs ${
                  isCurrent
                    ? 'bg-sky-500/10 border-sky-500/50 text-sky-300'
                    : isComplete
                      ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                      : 'bg-[#080C14] border-slate-800/80 text-slate-500'
                }`}
              >
                <div className="font-medium truncate">{step.label}</div>
                <div className="mt-0.5 text-[11px]">
                  {isComplete ? 'Done' : isCurrent ? 'In Progress' : 'Next'}
                </div>
              </div>
            );
          })}
        </div>

        {guidanceBanner && (
          <div
            className={`mt-3 rounded-md px-3 py-2 text-xs flex items-center gap-2 border ${
              incident.phase === 'awaiting_approval'
                ? 'bg-amber-950/25 border-amber-700/60 text-amber-200'
                : incident.phase === 'resolved'
                  ? 'bg-emerald-950/20 border-emerald-800/50 text-emerald-200'
                  : 'bg-[#080C14] border-slate-800 text-slate-300'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0 opacity-80" aria-hidden="true" />
            <span>{guidanceBanner}</span>
          </div>
        )}
      </section>

      {/* Executive Summary (when completed) */}
      {incident.executiveSummary && (
        <section className="bg-emerald-950/15 border border-emerald-800/60 rounded-lg p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-slate-100">Final Summary</h2>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopySummary}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-700 bg-[#0F1623] text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                {summaryCopied ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {summaryCopied ? 'Copied' : 'Copy Summary'}
              </button>
              <button
                type="button"
                onClick={handleDownloadJson}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-700 bg-[#0F1623] text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Export JSON
              </button>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-emerald-900/40 text-xs">
            <div>
              <div className="text-slate-400">Time Taken</div>
              <div className="mt-1 text-base font-mono font-semibold text-slate-100 tabular-nums">
                {incident.executiveSummary.timeToResolveSec}s
              </div>
            </div>
            <div>
              <div className="text-slate-400">Final Latency</div>
              <div className="mt-1 text-base font-mono font-semibold text-emerald-400 tabular-nums">
                {incident.executiveSummary.postFixMetrics.p95LatencyMs} ms
              </div>
            </div>
            <div>
              <div className="text-slate-400">Final Error Rate</div>
              <div className="mt-1 text-base font-mono font-semibold text-emerald-400 tabular-nums">
                {incident.executiveSummary.postFixMetrics.errorRatePct}%
              </div>
            </div>
          </div>

          <div className="mt-4 space-y-3 text-sm">
            <div>
              <div className="text-xs font-medium text-slate-400">What Happened & Root Cause</div>
              <p className="mt-1 text-slate-200 leading-relaxed">
                {incident.executiveSummary.rootCause}
              </p>
            </div>
            <div>
              <div className="text-xs font-medium text-slate-400">Actions Completed</div>
              <ul className="mt-1 space-y-1 text-slate-300 text-xs list-disc list-inside">
                {incident.executiveSummary.actionsTaken.map((act, idx) => (
                  <li key={idx}>{act}</li>
                ))}
              </ul>
            </div>
            <div>
              <div className="text-xs font-medium text-slate-400">Verification</div>
              <p className="mt-1 text-emerald-300 text-xs leading-relaxed">
                {incident.executiveSummary.verificationOutcome}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Agent Plan Checklist */}
      {incident.subtasks.length > 0 && (
        <section className="bg-[#0F1623] border border-slate-800/90 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800/80 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-100">Agent Plan</h2>
            <span className="text-xs font-mono text-slate-400 tabular-nums">
              {incident.subtasks.filter((s) => s.status === 'completed').length}/
              {incident.subtasks.length} steps
            </span>
          </div>
          <div className="divide-y divide-slate-800/70">
            {incident.subtasks.map((task, idx) => (
              <div
                key={task.id}
                className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono text-slate-500 tabular-nums shrink-0">
                    0{idx + 1}.
                  </span>
                  <span className="text-slate-200 truncate">{task.title}</span>
                </div>
                <span
                  className={`shrink-0 font-medium ${
                    task.status === 'completed'
                      ? 'text-emerald-400'
                      : task.status === 'in_progress'
                        ? 'text-sky-400'
                        : 'text-slate-500'
                  }`}
                >
                  {task.status === 'completed'
                    ? 'Done'
                    : task.status === 'in_progress'
                      ? 'Running'
                      : 'Queued'}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Live Step-by-Step Trace */}
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-slate-400" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-slate-100">Activity Log</h2>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              ({filteredTrace.length})
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAllJson((v) => !v)}
              className={`px-2.5 py-1.5 rounded-md border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                showAllJson
                  ? 'bg-sky-500/15 border-sky-500/50 text-sky-300'
                  : 'bg-[#0F1623] border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              {showAllJson ? 'Simple View' : 'Show Raw JSON'}
            </button>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search steps..."
                className="pl-8 pr-3 py-1.5 rounded-md bg-[#0F1623] border border-slate-800 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-sky-500 w-36"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-[#0F1623] border border-slate-800 rounded-md">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'tools', label: 'Tools' },
                  { id: 'reasoning', label: 'Decisions' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                    filter === tab.id
                      ? 'bg-slate-800 text-slate-100'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          {filteredTrace.length === 0 ? (
            <div className="bg-[#0F1623] border border-slate-800/90 rounded-lg p-6 text-center text-xs text-slate-400">
              <FileCode2 className="w-5 h-5 mx-auto mb-2 text-slate-500" />
              No activity steps match your current filter.
            </div>
          ) : (
            filteredTrace.map((entry) => (
              <TraceCard key={entry.id} entry={entry} defaultShowJson={showAllJson} />
            ))
          )}
        </div>
      </section>
    </main>
  );
}
