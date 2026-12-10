import { Bot, CheckCircle2, AlertTriangle, XCircle } from 'lucide-react';
import type { AgentRun } from '../../types';

const SPECIALISED_AGENTS = [
  { name: 'Intake Agent', role: 'Validates reports, enforces schemas & creates intake records' },
  { name: 'Vision Agent', role: 'Extracts perceptual dHash + RGB histogram (or Gemini Vision if configured)' },
  { name: 'Description Agent', role: 'Normalizes text, applies synonyms & extracts semantic tokens' },
  { name: 'Context Agent', role: 'Resolves geo-coordinates & temporal windows' },
  { name: 'Match Orchestrator', role: 'Computes weighted explainable scores & ranks candidate pairs' },
  { name: 'Ownership Verification Agent', role: 'Evaluates private attributes & routes uncertain claims to Admin' },
  { name: 'Notification Agent', role: 'Dispatches persistent match alerts & status updates' },
  { name: 'Recovery Agent', role: 'Coordinates pickup, issues handoff codes & closes cases atomically' },
];

export function AgentWorkflowPanel({ runs }: { runs: AgentRun[] }) {
  return (
    <div className="space-y-6">
      <section aria-labelledby="agents-blueprint-heading" className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h1 id="agents-blueprint-heading" className="text-xl font-bold text-slate-900">
          Specialised 8-Agent Workflow
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Every report, verification, and recovery action is executed by dedicated backend agents and persisted in SQLite.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {SPECIALISED_AGENTS.map((agent, idx) => (
            <div key={agent.name} className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">
                  {idx + 1}
                </span>
                <h2 className="text-sm font-bold text-slate-900">{agent.name}</h2>
              </div>
              <p className="mt-2 text-xs text-slate-600">{agent.role}</p>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="agent-log-heading" className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <Bot className="h-5 w-5 text-blue-600" aria-hidden="true" />
          <h2 id="agent-log-heading" className="text-lg font-bold text-slate-900">
            Persisted Agent Execution Log
          </h2>
        </div>

        <div className="mt-4 divide-y divide-slate-100">
          {runs.length === 0 ? (
            <p className="py-4 text-sm text-slate-500">No agent runs recorded yet.</p>
          ) : (
            runs.map((run) => (
              <div key={run.id} className="flex flex-wrap items-start justify-between gap-2 py-3">
                <div className="flex items-start gap-2.5">
                  {run.status === 'COMPLETED' ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                  ) : run.status === 'WARN' ? (
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
                  ) : (
                    <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                  )}
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900">{run.agent_name}</span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-mono text-slate-600">
                        {run.duration_ms}ms
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-700">{run.summary}</p>
                  </div>
                </div>
                <time className="text-[11px] text-slate-500">
                  {new Date(run.created_at).toLocaleString()}
                </time>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
