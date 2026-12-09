import { ArrowUpRight, Clock, Trash2 } from 'lucide-react';
import type { IncidentRun } from '../types/incident';

interface HistoryViewProps {
  incidents: IncidentRun[];
  loading: boolean;
  onSelectIncident: (incident: IncidentRun) => void;
  onDeleteIncident: (id: string) => void;
  onClearAll: () => void;
  onBackToConsole: () => void;
}

export function HistoryView({
  incidents,
  loading,
  onSelectIncident,
  onDeleteIncident,
  onClearAll,
  onBackToConsole,
}: HistoryViewProps) {
  return (
    <section className="max-w-6xl mx-auto w-full flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">Persisted Incident History</h1>
          <p className="text-sm text-slate-400 mt-1">
            All incident traces, tool executions, and recovery summaries stored in /data/incidents.json.
          </p>
        </div>
        {incidents.length > 0 && (
          <button
            type="button"
            onClick={onClearAll}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-slate-700 bg-[#0F1623] text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5 text-rose-400" />
            Clear History
          </button>
        )}
      </div>

      {loading ? (
        <div className="bg-[#0F1623] border border-slate-800/90 rounded-lg p-6 text-sm text-slate-400">
          Loading persisted incident runs...
        </div>
      ) : incidents.length === 0 ? (
        <div className="bg-[#0F1623] border border-slate-800/90 rounded-lg p-10 text-center">
          <Clock className="w-6 h-6 text-slate-500 mx-auto mb-3" />
          <h2 className="text-sm font-semibold text-slate-200">No incident runs recorded yet</h2>
          <p className="mt-1 text-xs text-slate-400">
            Launch a scenario from the Live Console to persist traces and post-incident summaries.
          </p>
          <button
            type="button"
            onClick={onBackToConsole}
            className="mt-4 px-4 py-2 rounded-md bg-sky-500 text-slate-950 text-xs font-semibold hover:bg-sky-400 transition-colors"
          >
            Return to Live Console
          </button>
        </div>
      ) : (
        <div className="bg-[#0F1623] border border-slate-800/90 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-800/80 text-slate-400">
                  <th className="py-3 px-4 font-medium">Incident</th>
                  <th className="py-3 px-4 font-medium">Engine</th>
                  <th className="py-3 px-4 font-medium">Phase</th>
                  <th className="py-3 px-4 font-medium text-right">Final Error %</th>
                  <th className="py-3 px-4 font-medium text-right">Final p95</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {incidents.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-800/30 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-100">{item.title}</div>
                      <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                        {item.id} · {new Date(item.createdAt).toLocaleString()}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-300">{item.engineLabel}</td>
                    <td className="py-3 px-4 font-mono">
                      <span
                        className={
                          item.phase === 'resolved'
                            ? 'text-emerald-400'
                            : item.phase === 'awaiting_approval'
                              ? 'text-amber-400'
                              : 'text-sky-400'
                        }
                      >
                        {item.phase}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-200">
                      {item.metrics.errorRatePct}%
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-200">
                      {item.metrics.p95LatencyMs} ms
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectIncident(item)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-slate-800 text-slate-100 hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
                        >
                          Open Trace
                          <ArrowUpRight className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${item.id}`}
                          onClick={() => onDeleteIncident(item.id)}
                          className="p-1.5 rounded border border-slate-800 text-slate-400 hover:text-rose-400 hover:border-rose-800/60 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
