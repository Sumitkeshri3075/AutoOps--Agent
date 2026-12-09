import { useState } from 'react';
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import type { AgentPhase, ProposedAction, SystemMetrics } from '../types/incident';

interface MetricsPanelProps {
  metrics: SystemMetrics;
  phase: AgentPhase;
  proposedAction: ProposedAction | null;
  actionPending: boolean;
  onApprove: () => void;
  onReject: (feedback: string) => void;
  onDisrupt: (disruption: string) => void;
}

function RecoverySparkline({ metrics }: { metrics: SystemMetrics }) {
  const points = metrics.history;
  if (points.length < 2) return null;

  const width = 310;
  const height = 104;
  const padX = 8;
  const padY = 12;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const maxLat = Math.max(400, ...points.map((p) => p.latencyMs));
  const maxErr = Math.max(10, ...points.map((p) => p.errorRatePct));

  const toX = (idx: number) =>
    padX + (idx / Math.max(1, points.length - 1)) * plotW;

  const latPath = points
    .map((p, idx) => {
      const x = toX(idx);
      const y = padY + plotH - (p.latencyMs / maxLat) * plotH;
      return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');

  const errPath = points
    .map((p, idx) => {
      const x = toX(idx);
      const y = padY + plotH - (p.errorRatePct / maxErr) * plotH;
      return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="mt-4 pt-3 border-t border-slate-800/80">
      <div className="flex items-center justify-between text-[11px] text-slate-400 mb-2">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-0.5 bg-sky-400 inline-block" />
            Latency (ms)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-0.5 bg-rose-400 inline-block" />
            Error (%)
          </span>
        </div>
        <span className="font-mono tabular-nums text-slate-500">
          {points[0]?.time} – {points[points.length - 1]?.time}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-[104px] bg-[#080C14] rounded border border-slate-800/80"
        role="img"
        aria-label="Latency and Error Rate Telemetry Chart"
      >
        <line x1={padX} y1={padY + plotH * 0.5} x2={width - padX} y2={padY + plotH * 0.5} stroke="#1E293B" strokeDasharray="3 3" />
        <line x1={padX} y1={padY + plotH} x2={width - padX} y2={padY + plotH} stroke="#1E293B" />

        <path
          d={latPath}
          fill="none"
          stroke="#38BDF8"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d={errPath}
          fill="none"
          stroke="#FB7185"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

export function MetricsPanel({
  metrics,
  phase,
  proposedAction,
  actionPending,
  onApprove,
  onReject,
  onDisrupt,
}: MetricsPanelProps) {
  const [rejectFeedback, setRejectFeedback] = useState('');
  const [showRejectBox, setShowRejectBox] = useState(false);
  const [showPayload, setShowPayload] = useState(false);

  const statusTone =
    metrics.overallStatus === 'Critical'
      ? 'text-rose-400'
      : metrics.overallStatus === 'Degraded'
        ? 'text-amber-400'
        : 'text-emerald-400';

  const handleConfirmReject = () => {
    onReject(rejectFeedback);
    setRejectFeedback('');
    setShowRejectBox(false);
  };

  const approvalCard = proposedAction ? (
    <section
      key="approval-gate"
      className={`rounded-lg border p-4 ${
        phase === 'awaiting_approval'
          ? 'bg-amber-950/20 border-amber-600/80'
          : 'bg-[#0F1623] border-slate-800/90'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-100">
          {phase === 'awaiting_approval' ? 'Action Required: Review & Approve' : 'Proposed Action'}
        </h2>
        <span className="text-xs font-mono text-amber-400">
          Rev {proposedAction.revision} · {proposedAction.riskLevel} Risk
        </span>
      </div>

      <h3 className="mt-2.5 text-sm font-semibold text-slate-100 leading-snug">
        {proposedAction.title}
      </h3>
      <div className="mt-1 text-xs text-sky-400">
        Target: {proposedAction.targetService}
      </div>
      <p className="mt-2 text-xs text-slate-300 leading-relaxed">
        {proposedAction.summary}
      </p>

      <div className="mt-3 rounded-md bg-[#080C14] border border-slate-800/90 p-2.5 text-xs text-slate-400">
        <span className="text-slate-200 font-medium">What changes: </span>
        {proposedAction.blastRadius}
      </div>

      <div className="mt-3">
        <button
          type="button"
          onClick={() => setShowPayload((v) => !v)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-slate-200 transition-colors"
        >
          {showPayload ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          <span>{showPayload ? 'Hide Technical Details' : 'View Technical Details / Diff'}</span>
        </button>

        {showPayload && (
          <div className="mt-2 rounded-md bg-[#080C14] border border-slate-800/90 overflow-hidden">
            <pre className="p-3 text-[11px] font-mono text-slate-300 overflow-x-auto leading-relaxed max-h-48">
              {proposedAction.diffOrBody}
            </pre>
          </div>
        )}
      </div>

      {phase === 'awaiting_approval' && (
        <div className="mt-4 flex flex-col gap-2.5">
          {showRejectBox && (
            <div className="flex flex-col gap-2">
              <input
                type="text"
                value={rejectFeedback}
                onChange={(e) => setRejectFeedback(e.target.value)}
                placeholder="Tell the agent what to change (optional)"
                className="w-full rounded-md bg-[#080C14] border border-slate-700 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={actionPending}
                  onClick={handleConfirmReject}
                  className="flex-1 px-3 py-2 rounded-md bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 transition-colors disabled:opacity-50"
                >
                  Request New Plan
                </button>
                <button
                  type="button"
                  onClick={() => setShowRejectBox(false)}
                  className="px-3 py-2 rounded-md border border-slate-700 text-xs text-slate-300 hover:bg-slate-800 transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={actionPending}
              onClick={onApprove}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-md bg-sky-500 text-slate-950 text-xs font-semibold hover:bg-sky-400 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {actionPending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ShieldCheck className="w-3.5 h-3.5" />
              )}
              Approve & Execute
            </button>
            {!showRejectBox && (
              <button
                type="button"
                disabled={actionPending}
                onClick={() => setShowRejectBox(true)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-md border border-slate-700 bg-[#080C14] text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Change Plan
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={actionPending}
            onClick={() => onDisrupt('')}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md border border-amber-800/60 bg-amber-950/20 text-xs font-medium text-amber-300 hover:bg-amber-950/40 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Zap className="w-3.5 h-3.5" />
            Test Unexpected Disruption
          </button>
        </div>
      )}

      {(phase === 'executing' || phase === 'verifying') && (
        <div className="mt-4 flex items-center gap-2 text-xs font-mono text-sky-400">
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          <span>Executing action and verifying outcome...</span>
        </div>
      )}

      {phase === 'resolved' && (
        <div className="mt-4 flex items-center gap-2 text-xs font-medium text-emerald-400">
          <Activity className="w-3.5 h-3.5" />
          <span>Approved action executed and verified.</span>
        </div>
      )}
    </section>
  ) : null;

  const telemetryCard = (
    <section
      key="telemetry-card"
      className="bg-[#0F1623] border border-slate-800/90 rounded-lg p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-100">Live System Health</h2>
        <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${statusTone}`}>
          {metrics.overallStatus === 'Critical' && (
            <AlertOctagon className="w-3.5 h-3.5" aria-hidden="true" />
          )}
          {metrics.overallStatus === 'Degraded' && (
            <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
          )}
          {(metrics.overallStatus === 'Nominal' || metrics.overallStatus === 'Recovering') && (
            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
          )}
          {metrics.overallStatus === 'Nominal' ? 'Healthy' : metrics.overallStatus}
        </span>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-px bg-slate-800/80 border border-slate-800/80 rounded-md overflow-hidden">
        <div className="bg-[#0B101B] p-3">
          <div className="text-[11px] text-slate-400">Response Time</div>
          <div
            className={`mt-1 text-lg font-mono font-semibold tabular-nums ${
              metrics.p95LatencyMs > 500 ? 'text-rose-400' : 'text-slate-100'
            }`}
          >
            {metrics.p95LatencyMs} ms
          </div>
        </div>
        <div className="bg-[#0B101B] p-3">
          <div className="text-[11px] text-slate-400">Error Rate</div>
          <div
            className={`mt-1 text-lg font-mono font-semibold tabular-nums ${
              metrics.errorRatePct > 1 ? 'text-rose-400' : 'text-emerald-400'
            }`}
          >
            {metrics.errorRatePct}%
          </div>
        </div>
        <div className="bg-[#0B101B] p-3">
          <div className="text-[11px] text-slate-400">Traffic</div>
          <div className="mt-1 text-lg font-mono font-semibold text-slate-100 tabular-nums">
            {metrics.throughputRps} rps
          </div>
        </div>
        <div className="bg-[#0B101B] p-3">
          <div className="text-[11px] text-slate-400">Uptime</div>
          <div className="mt-1 text-lg font-mono font-semibold text-slate-100 tabular-nums">
            {metrics.uptimePct}%
          </div>
        </div>
      </div>

      <RecoverySparkline metrics={metrics} />

      {/* Compact Service Breakdown */}
      <div className="mt-4 pt-3 border-t border-slate-800/80">
        <div className="text-xs font-medium text-slate-300 mb-2">Subsystems</div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-slate-500 border-b border-slate-800/80">
                <th className="py-1.5 text-left font-medium">Name</th>
                <th className="py-1.5 text-right font-medium">Errors</th>
                <th className="py-1.5 text-right font-medium">Speed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-mono tabular-nums">
              {metrics.services.map((svc) => (
                <tr key={svc.service} className="h-9">
                  <td className="py-1.5 text-slate-200 font-sans">
                    <div className="font-mono text-xs">{svc.service}</div>
                    <div
                      className={`text-[10px] ${
                        svc.status === 'Critical'
                          ? 'text-rose-400'
                          : svc.status === 'Degraded'
                            ? 'text-amber-400'
                            : 'text-emerald-400'
                      }`}
                    >
                      {svc.status}
                    </div>
                  </td>
                  <td
                    className={`py-1.5 text-right ${
                      svc.errorRatePct > 1 ? 'text-rose-400' : 'text-slate-300'
                    }`}
                  >
                    {svc.errorRatePct}%
                  </td>
                  <td className="py-1.5 text-right text-slate-300">{svc.p95LatencyMs}ms</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );

  return (
    <aside className="w-full lg:w-[350px] shrink-0 flex flex-col gap-5">
      {phase === 'awaiting_approval' ? (
        <>
          {approvalCard}
          {telemetryCard}
        </>
      ) : (
        <>
          {telemetryCard}
          {approvalCard}
        </>
      )}
    </aside>
  );
}
