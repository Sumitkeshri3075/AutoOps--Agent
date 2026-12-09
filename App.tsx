import { useCallback, useEffect, useRef, useState } from 'react';
import { HistoryView } from './components/HistoryView';
import { LeftSidebar } from './components/LeftSidebar';
import { MetricsPanel } from './components/MetricsPanel';
import { ToolRegistryView } from './components/ToolRegistryView';
import { TraceTimeline } from './components/TraceTimeline';
import type {
  CircumstanceMode,
  IncidentRun,
  ScenarioPreset,
  SystemMetrics,
  ToolName,
  ToolRuntimeState,
} from './types/incident';

type ActiveTab = 'console' | 'history' | 'tools';

const DEFAULT_METRICS: SystemMetrics = {
  overallStatus: 'Nominal',
  p95LatencyMs: 118,
  errorRatePct: 0.08,
  throughputRps: 1420,
  uptimePct: 99.98,
  history: [
    { time: '20:50', latencyMs: 112, errorRatePct: 0.05, throughputRps: 1380 },
    { time: '20:55', latencyMs: 115, errorRatePct: 0.06, throughputRps: 1405 },
    { time: '21:00', latencyMs: 121, errorRatePct: 0.09, throughputRps: 1430 },
    { time: '21:05', latencyMs: 116, errorRatePct: 0.07, throughputRps: 1410 },
    { time: '21:10', latencyMs: 119, errorRatePct: 0.08, throughputRps: 1425 },
  ],
  services: [
    { service: 'checkout-api', status: 'Healthy', errorRatePct: 0.05, p95LatencyMs: 112, saturationPct: 34 },
    { service: 'auth-gateway', status: 'Healthy', errorRatePct: 0.09, p95LatencyMs: 84, saturationPct: 28 },
    { service: 'research-pipeline', status: 'Healthy', errorRatePct: 0.02, p95LatencyMs: 140, saturationPct: 24 },
    { service: 'personal-operator', status: 'Healthy', errorRatePct: 0.04, p95LatencyMs: 92, saturationPct: 19 },
  ],
};

const DEFAULT_TOOL_STATUSES: Record<ToolName, ToolRuntimeState> = {
  check_service_health: { status: 'Ready', lastLatencyMs: null, callCount: 0 },
  check_server_logs: { status: 'Ready', lastLatencyMs: null, callCount: 0 },
  query_recent_commits: { status: 'Ready', lastLatencyMs: null, callCount: 0 },
  search_knowledge_base: { status: 'Ready', lastLatencyMs: null, callCount: 0 },
  query_workflow_records: { status: 'Ready', lastLatencyMs: null, callCount: 0 },
  manage_schedule_and_tasks: { status: 'Ready', lastLatencyMs: null, callCount: 0 },
  draft_patch_or_email: { status: 'Ready', lastLatencyMs: null, callCount: 0 },
};

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('console');
  const [scenarios, setScenarios] = useState<ScenarioPreset[]>([]);
  const [baselineMetrics, setBaselineMetrics] = useState<SystemMetrics>(DEFAULT_METRICS);
  const [hasGeminiKey, setHasGeminiKey] = useState(false);
  const [demoMode, setDemoMode] = useState(true);
  const [circumstance, setCircumstance] = useState<CircumstanceMode>('standard');

  const [currentIncident, setCurrentIncident] = useState<IncidentRun | null>(null);
  const [historyList, setHistoryList] = useState<IncidentRun[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [actionPending, setActionPending] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const eventSourceRef = useRef<EventSource | null>(null);

  const closeStream = useCallback(() => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
  }, []);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const res = await fetch('/api/incidents');
      if (res.ok) {
        const data = (await res.json()) as { incidents: IncidentRun[] };
        setHistoryList(data.incidents ?? []);
      }
    } catch {
      // ignore transient network errors on initial load
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    void (async () => {
      try {
        const [healthRes, scenariosRes] = await Promise.all([
          fetch('/api/health'),
          fetch('/api/scenarios'),
        ]);
        if (healthRes.ok) {
          const h = (await healthRes.json()) as { hasGeminiKey: boolean };
          setHasGeminiKey(Boolean(h.hasGeminiKey));
          if (h.hasGeminiKey) {
            setDemoMode(false);
          }
        }
        if (scenariosRes.ok) {
          const s = (await scenariosRes.json()) as {
            scenarios: ScenarioPreset[];
            baselineMetrics: SystemMetrics;
          };
          setScenarios(s.scenarios ?? []);
          if (s.baselineMetrics) {
            setBaselineMetrics(s.baselineMetrics);
          }
        }
      } catch {
        setErrorBanner('Unable to reach AutoOps backend server.');
      }
      await loadHistory();
    })();

    return () => {
      closeStream();
    };
  }, [closeStream, loadHistory]);

  const subscribeToIncidentStream = useCallback(
    (incidentId: string) => {
      closeStream();
      const es = new EventSource(`/api/incidents/${encodeURIComponent(incidentId)}/stream`);
      eventSourceRef.current = es;

      es.addEventListener('snapshot', (evt) => {
        try {
          const updated = JSON.parse((evt as MessageEvent).data) as IncidentRun;
          setCurrentIncident(updated);
          if (updated.phase === 'resolved' || updated.phase === 'failed') {
            void loadHistory();
          }
        } catch {
          // ignore malformed event frames
        }
      });

      es.onerror = () => {
        // EventSource handles reconnection
      };
    },
    [closeStream, loadHistory]
  );

  const launchIncident = async (payload: { scenarioId: string; customGoal?: string }) => {
    setErrorBanner(null);
    setActiveTab('console');
    try {
      const res = await fetch('/api/incidents/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scenarioId: payload.scenarioId,
          customGoal: payload.customGoal ?? '',
          demoMode,
          circumstance,
        }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        setErrorBanner(err.error ?? 'Failed to start autonomous workflow.');
        return;
      }
      const data = (await res.json()) as { incident: IncidentRun };
      setCurrentIncident(data.incident);
      subscribeToIncidentStream(data.incident.id);
    } catch {
      setErrorBanner('Network error while starting autonomous workflow.');
    }
  };

  const handleApprove = async () => {
    if (!currentIncident || actionPending) return;
    setActionPending(true);
    setErrorBanner(null);
    try {
      const res = await fetch(`/api/incidents/${encodeURIComponent(currentIncident.id)}/approve`, {
        method: 'POST',
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        setErrorBanner(err.error ?? 'Approval execution failed.');
        return;
      }
      const data = (await res.json()) as { incident: IncidentRun };
      setCurrentIncident(data.incident);
      await loadHistory();
    } catch {
      setErrorBanner('Failed to execute approved action.');
    } finally {
      setActionPending(false);
    }
  };

  const handleReject = async (feedback: string) => {
    if (!currentIncident || actionPending) return;
    setActionPending(true);
    setErrorBanner(null);
    try {
      const res = await fetch(`/api/incidents/${encodeURIComponent(currentIncident.id)}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ feedback }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        setErrorBanner(err.error ?? 'Re-planning request failed.');
        return;
      }
      const data = (await res.json()) as { incident: IncidentRun };
      setCurrentIncident(data.incident);
      await loadHistory();
    } catch {
      setErrorBanner('Failed to submit re-plan request.');
    } finally {
      setActionPending(false);
    }
  };

  const handleDisrupt = async (disruption: string) => {
    if (!currentIncident || actionPending) return;
    setActionPending(true);
    setErrorBanner(null);
    try {
      const res = await fetch(`/api/incidents/${encodeURIComponent(currentIncident.id)}/disrupt`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ disruption }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        setErrorBanner(err.error ?? 'Adaptive re-plan failed.');
        return;
      }
      const data = (await res.json()) as { incident: IncidentRun };
      setCurrentIncident(data.incident);
      await loadHistory();
    } catch {
      setErrorBanner('Failed to simulate changing circumstance.');
    } finally {
      setActionPending(false);
    }
  };

  const handleResetConsole = () => {
    closeStream();
    setCurrentIncident(null);
    setErrorBanner(null);
    setActiveTab('console');
  };

  const handleDeleteIncident = async (id: string) => {
    await fetch(`/api/incidents/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (currentIncident?.id === id) {
      setCurrentIncident(null);
      closeStream();
    }
    await loadHistory();
  };

  const handleClearHistory = async () => {
    await fetch('/api/incidents', { method: 'DELETE' });
    setHistoryList([]);
  };

  const isRunning = Boolean(
    currentIncident &&
      (currentIncident.phase === 'triaging' ||
        currentIncident.phase === 'investigating' ||
        currentIncident.phase === 'executing' ||
        currentIncident.phase === 'verifying')
  );

  const activeMetrics = currentIncident ? currentIncident.metrics : baselineMetrics;
  const activeTools = currentIncident ? currentIncident.toolStatuses : DEFAULT_TOOL_STATUSES;

  return (
    <div className="min-h-screen bg-[#080C14] text-slate-100 flex flex-col">
      <header className="border-b border-slate-800/90 bg-[#0B101B]">
        <div className="max-w-[1520px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('console')}
            className="text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded"
          >
            AutoOps Commander
          </button>

          <nav aria-label="Primary Navigation" className="flex items-center gap-6 text-sm font-medium">
            <button
              type="button"
              onClick={() => setActiveTab('console')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                activeTab === 'console'
                  ? 'border-sky-400 text-slate-100'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              Live Console
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('history');
                void loadHistory();
              }}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                activeTab === 'history'
                  ? 'border-sky-400 text-slate-100'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              Run History
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('tools')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                activeTab === 'tools'
                  ? 'border-sky-400 text-slate-100'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              Tool Registry
            </button>
          </nav>

          <div className="shrink-0">
            {currentIncident ? (
              <button
                type="button"
                onClick={handleResetConsole}
                className="px-4 py-2 rounded-md border border-slate-700 bg-[#0F1623] text-xs font-semibold text-slate-100 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                Reset Console
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  void launchIncident({
                    scenarioId: scenarios[0]?.id ?? 'checkout-500-spike',
                  })
                }
                className="px-4 py-2 rounded-md bg-sky-500 text-slate-950 text-xs font-semibold hover:bg-sky-400 transition-colors whitespace-nowrap shrink-0"
              >
                Run Demo Workflow
              </button>
            )}
          </div>
        </div>
      </header>

      {errorBanner && (
        <div className="bg-rose-950/50 border-b border-rose-800/70 px-6 py-2.5 text-xs text-rose-200">
          <div className="max-w-[1520px] mx-auto flex items-center justify-between gap-4">
            <span>{errorBanner}</span>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="text-rose-300 hover:text-white font-medium"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 max-w-[1520px] w-full mx-auto px-6 py-6">
        {activeTab === 'console' && (
          <div className="flex flex-col lg:flex-row items-start gap-6">
            <LeftSidebar
              scenarios={scenarios}
              selectedScenarioId={currentIncident?.scenarioId ?? null}
              demoMode={demoMode}
              hasGeminiKey={hasGeminiKey}
              circumstance={circumstance}
              isRunning={isRunning}
              toolStatuses={activeTools}
              onToggleDemoMode={setDemoMode}
              onChangeCircumstance={setCircumstance}
              onLaunchScenario={(scenarioId) => void launchIncident({ scenarioId })}
              onLaunchCustomGoal={(goal) =>
                void launchIncident({ scenarioId: 'custom', customGoal: goal })
              }
            />

            <TraceTimeline
              incident={currentIncident}
              onStartScenario={(scenarioId) => void launchIncident({ scenarioId })}
            />

            <MetricsPanel
              metrics={activeMetrics}
              phase={currentIncident?.phase ?? 'idle'}
              proposedAction={currentIncident?.proposedAction ?? null}
              actionPending={actionPending}
              onApprove={() => void handleApprove()}
              onReject={(feedback) => void handleReject(feedback)}
              onDisrupt={(disruption) => void handleDisrupt(disruption)}
            />
          </div>
        )}

        {activeTab === 'history' && (
          <HistoryView
            incidents={historyList}
            loading={historyLoading}
            onSelectIncident={(item) => {
              setCurrentIncident(item);
              setActiveTab('console');
              if (item.phase === 'triaging' || item.phase === 'investigating') {
                subscribeToIncidentStream(item.id);
              } else {
                closeStream();
              }
            }}
            onDeleteIncident={(id) => void handleDeleteIncident(id)}
            onClearAll={() => void handleClearHistory()}
            onBackToConsole={() => setActiveTab('console')}
          />
        )}

        {activeTab === 'tools' && <ToolRegistryView toolStatuses={activeTools} />}
      </div>
    </div>
  );
}
