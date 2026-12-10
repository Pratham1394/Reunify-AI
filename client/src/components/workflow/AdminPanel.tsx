import { useEffect, useState } from 'react';
import { AlertTriangle, Check, Flag, ShieldAlert, X } from 'lucide-react';
import type { AdminClaim, Item } from '../../types';
import { api } from '../../services/api';

interface AdminPanelProps {
  userRole: 'user' | 'supervisor';
  onSwitchToAdmin: () => void;
  onReviewed: () => void;
}

export function AdminPanel({ userRole, onSwitchToAdmin, onReviewed }: AdminPanelProps) {
  const [claims, setClaims] = useState<AdminClaim[]>([]);
  const [flaggedItems, setFlaggedItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notesById, setNotesById] = useState<Record<string, string>>({});

  const loadClaims = async () => {
    if (userRole !== 'supervisor') return;
    setLoading(true);
    setError(null);
    try {
      const [claimsRes, flaggedRes] = await Promise.all([api.getAdminClaims(), api.getFlaggedItems()]);
      setClaims(claimsRes.claims);
      setFlaggedItems(flaggedRes.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load claims');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadClaims();
  }, [userRole]);

  if (userRole !== 'supervisor') {
    return (
      <section className="mx-auto max-w-xl rounded-xl border border-amber-200 bg-amber-50 p-6 text-center">
        <ShieldAlert className="mx-auto h-8 w-8 text-amber-600" aria-hidden="true" />
        <h1 className="mt-3 text-lg font-bold text-slate-900">Supervisor / Admin Access Required</h1>
        <p className="mt-1 text-sm text-slate-700">
          Role-based access control protects claim review and case approval endpoints. Switch to the Staff/Supervisor account to review pending claims.
        </p>
        <button
          type="button"
          onClick={onSwitchToAdmin}
          className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
        >
          Switch to Supervisor Account
        </button>
      </section>
    );
  }

  const handleReview = async (verificationId: string, decision: 'APPROVED' | 'REJECTED') => {
    try {
      await api.reviewClaim(verificationId, {
        decision,
        reviewNotes: notesById[verificationId] || undefined,
      });
      await loadClaims();
      onReviewed();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Review failed');
    }
  };

  return (
    <section aria-labelledby="admin-heading" className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h1 id="admin-heading" className="text-xl font-bold text-slate-900">
          Admin &amp; Supervisor Claim Review
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Human-in-the-loop oversight for uncertain ownership claims and supervised recovery approvals.
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-slate-500">Loading claims...</p>
      ) : claims.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600">
          No verification claims submitted yet. Verify an item from the Matches tab to test human review.
        </div>
      ) : (
        <div className="space-y-3">
          {claims.map((claim) => (
            <article key={claim.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    {claim.lost_title} ↔ {claim.found_title}
                  </h2>
                  <p className="text-xs text-slate-600">
                    Claimant: <strong>{claim.claimant_name}</strong> ({claim.claimant_email}) · Match Score: {claim.total_score}% · AI Confidence: {Math.round(claim.confidence * 100)}%
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      claim.status === 'PENDING_ADMIN'
                        ? 'bg-amber-100 text-amber-800'
                        : claim.status === 'APPROVED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {claim.status.replaceAll('_', ' ')}
                  </span>
                  {Boolean(claim.is_suspicious) && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-800">
                      <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                      Suspicious Claim
                    </span>
                  )}
                </div>
              </div>
              {Boolean(claim.is_suspicious) && claim.suspicious_reason && (
                <p className="mt-2 rounded bg-rose-50 px-2.5 py-1.5 text-xs text-rose-800">
                  Flag reason: {claim.suspicious_reason}
                </p>
              )}

              <div className="mt-3 grid gap-2 rounded-lg bg-slate-50 p-3 text-xs">
                <div>
                  <span className="font-semibold text-slate-700">Challenge Question: </span>
                  <span className="text-slate-800">{claim.secret_question ?? 'General distinguishing details'}</span>
                </div>
                <div>
                  <span className="font-semibold text-slate-700">Claimant&apos;s Answer: </span>
                  <span className="font-mono text-slate-900">&quot;{claim.submitted_answer}&quot;</span>
                </div>
              </div>

              {claim.status === 'PENDING_ADMIN' && (
                <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                  <input
                    type="text"
                    aria-label={`Review notes for ${claim.lost_title}`}
                    placeholder="Optional supervisor review note..."
                    value={notesById[claim.id] ?? ''}
                    onChange={(e) => setNotesById({ ...notesById, [claim.id]: e.target.value })}
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleReview(claim.id, 'APPROVED')}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReview(claim.id, 'REJECTED')}
                      className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      Reject
                    </button>
                  </div>
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {flaggedItems.length > 0 && (
        <div className="space-y-3 pt-4">
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
            <Flag className="h-4 w-4 text-rose-600" aria-hidden="true" />
            Flagged Reports Moderation ({flaggedItems.length})
          </h2>
          {flaggedItems.map((item) => (
            <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50/60 p-4">
              <div>
                <p className="text-sm font-bold text-slate-900">{item.title}</p>
                <p className="text-xs text-rose-800">Reason: {item.flag_reason ?? 'Suspicious report'}</p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await api.clearItemFlag(item.id);
                  await loadClaims();
                  onReviewed();
                }}
                className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Clear Flag
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
