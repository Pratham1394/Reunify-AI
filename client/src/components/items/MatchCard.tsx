import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Flag,
  MapPin,
  SearchCheck,
  ShieldQuestion,
  Sparkles,
  ThumbsUp,
} from 'lucide-react';
import type { MatchItem } from '../../types';
import { CaseTracker } from '../workflow/CaseTracker';

interface MatchCardProps {
  match: MatchItem;
  onVerify: (match: MatchItem) => void;
  onOpenRecovery: (match: MatchItem) => void;
  onFlagItem?: (itemId: string) => void;
}

export function MatchCard({ match, onVerify, onOpenRecovery, onFlagItem }: MatchCardProps) {
  const [detectiveOpen, setDetectiveOpen] = useState(true);
  const { lostItem, foundItem } = match;
  if (!lostItem || !foundItem) return null;

  const statusBadge: Record<string, string> = {
    SUGGESTED: 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200',
    CLAIMING: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200',
    PENDING_ADMIN: 'bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-200',
    VERIFIED: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200',
    RECOVERY_SCHEDULED: 'bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-200',
    CLOSED: 'bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-100',
    REJECTED: 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200',
  };

  const positiveEvidence = match.explanation.filter((f) => f.score >= 60);
  const conflictingEvidence = match.explanation.filter((f) => f.score < 60);

  return (
    <article className="animate-fade-in rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-colors dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-blue-600 px-3 py-1 text-sm font-bold text-white">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            {match.total_score}% Candidate Score
          </span>
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusBadge[match.status] ?? 'bg-slate-100 text-slate-700'}`}>
            {match.status.replaceAll('_', ' ')}
          </span>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            Vision: {match.vision_method === 'gemini_vision' ? 'Gemini Vision' : 'Perceptual Hash + RGB Fallback'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setDetectiveOpen((o) => !o)}
            aria-expanded={detectiveOpen}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <SearchCheck className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
            {detectiveOpen ? 'Hide Match Detective' : 'AI Match Detective'}
          </button>

          {(match.status === 'SUGGESTED' || match.status === 'CLAIMING') && (
            <button
              type="button"
              onClick={() => onVerify(match)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <ShieldQuestion className="h-3.5 w-3.5" aria-hidden="true" />
              Verify Ownership
            </button>
          )}
          {(match.status === 'VERIFIED' || match.status === 'RECOVERY_SCHEDULED' || match.status === 'CLOSED') && (
            <button
              type="button"
              onClick={() => onOpenRecovery(match)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              {match.status === 'CLOSED' ? 'View Closed Case' : 'Coordinate Recovery'}
            </button>
          )}
        </div>
      </div>

      {/* Side-by-side Lost vs Found comparison */}
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {[
          { label: 'LOST REPORT', item: lostItem, tone: 'border-rose-200 bg-rose-50/40 dark:border-rose-900/50 dark:bg-rose-950/20' },
          { label: 'FOUND REPORT', item: foundItem, tone: 'border-emerald-200 bg-emerald-50/40 dark:border-emerald-900/50 dark:bg-emerald-950/20' },
        ].map(({ label, item, tone }) => (
          <div key={item.id} className={`rounded-lg border p-3.5 ${tone}`}>
            <div className="flex items-start gap-3">
              {item.image_path ? (
                <img
                  src={item.image_path}
                  alt={item.image_alt || item.title}
                  className="h-20 w-20 shrink-0 rounded-lg border border-slate-200 bg-white object-cover dark:border-slate-700"
                />
              ) : (
                <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                  No Image
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold tracking-wide text-slate-500 dark:text-slate-400">
                    {label} {item.is_demo ? '· SAMPLE' : ''}
                  </span>
                  {onFlagItem && !item.is_flagged && (
                    <button
                      type="button"
                      onClick={() => onFlagItem(item.id)}
                      aria-label={`Flag ${item.title} for moderation`}
                      className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-rose-600 dark:text-slate-400"
                    >
                      <Flag className="h-3 w-3" aria-hidden="true" />
                      Flag
                    </button>
                  )}
                </div>
                <h3 className="truncate text-sm font-bold text-slate-900 dark:text-white">{item.title}</h3>
                <p className="mt-1 line-clamp-2 text-xs text-slate-700 dark:text-slate-300">{item.description}</p>
                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3 w-3" aria-hidden="true" />
                    {item.approximate_location ?? item.location_name}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" aria-hidden="true" />
                    {new Date(item.occurred_at).toLocaleString()}
                  </span>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Visual Recovery Case Tracker */}
      <div className="mt-4">
        <CaseTracker matchStatus={match.status} />
      </div>

      {/* AI Match Detective Panel */}
      {detectiveOpen && (
        <section
          aria-label="AI Match Detective explanation"
          className="mt-4 rounded-lg border border-blue-200 bg-blue-50/40 p-4 dark:border-blue-900/50 dark:bg-slate-800/70"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
              <SearchCheck className="h-4 w-4 text-blue-600" aria-hidden="true" />
              AI Match Detective — Explainable Candidate Ranking
            </h4>
            <span className="rounded bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:bg-amber-950 dark:text-amber-200">
              AI-generated candidate ranking — NOT proof of ownership
            </span>
          </div>

          <p className="mt-2 text-xs text-slate-700 dark:text-slate-300">
            Why these reports may match: Combined score of <strong>{match.total_score}%</strong> across description ({match.description_score}%), visual comparison ({match.vision_score}%), location ({match.location_score}%), and time proximity ({match.time_score}%). Ownership still requires private verification.
          </p>

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {match.explanation.map((factor) => (
              <div key={factor.factor} className="rounded-md border border-slate-200/80 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-900">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-800 dark:text-slate-100">
                  <span>
                    {factor.factor} <span className="font-normal text-slate-500 dark:text-slate-400">({factor.weight}% weight)</span>
                  </span>
                  <span>{factor.score}%</span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700" aria-hidden="true">
                  <div
                    className="h-full rounded-full bg-blue-600 transition-all"
                    style={{ width: `${Math.min(100, Math.max(0, factor.score))}%` }}
                  />
                </div>
                <p className="mt-1.5 text-[11px] text-slate-600 dark:text-slate-400">{factor.detail}</p>
              </div>
            ))}
          </div>

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="rounded-md border border-emerald-200 bg-emerald-50/70 p-2.5 dark:border-emerald-900/50 dark:bg-emerald-950/20">
              <p className="flex items-center gap-1 text-[11px] font-bold text-emerald-900 dark:text-emerald-200">
                <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
                Positive Evidence ({positiveEvidence.length})
              </p>
              <ul className="mt-1 space-y-1 text-[11px] text-emerald-800 dark:text-emerald-300">
                {positiveEvidence.length === 0 ? (
                  <li>No strong individual factors (≥60%).</li>
                ) : (
                  positiveEvidence.map((f) => <li key={f.factor}>• {f.factor}: {f.detail}</li>)
                )}
              </ul>
            </div>

            <div className="rounded-md border border-amber-200 bg-amber-50/70 p-2.5 dark:border-amber-900/50 dark:bg-amber-950/20">
              <p className="flex items-center gap-1 text-[11px] font-bold text-amber-900 dark:text-amber-200">
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                Conflicting / Weak Evidence ({conflictingEvidence.length})
              </p>
              <ul className="mt-1 space-y-1 text-[11px] text-amber-800 dark:text-amber-300">
                {conflictingEvidence.length === 0 ? (
                  <li>No conflicting signals detected across all 4 factors.</li>
                ) : (
                  conflictingEvidence.map((f) => <li key={f.factor}>• {f.factor} ({f.score}%): {f.detail}</li>)
                )}
              </ul>
            </div>
          </div>
        </section>
      )}

      {match.latestVerification && (
        <div className="mt-3 flex items-center gap-2 rounded-lg bg-indigo-50 px-3 py-2 text-xs text-indigo-900 dark:bg-indigo-950/40 dark:text-indigo-200">
          <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            Latest Verification: <strong>{match.latestVerification.decision.replaceAll('_', ' ')}</strong> (Confidence{' '}
            {Math.round(match.latestVerification.confidence * 100)}%, Attempt {match.latestVerification.attempt_number}/3)
          </span>
        </div>
      )}
    </article>
  );
}
