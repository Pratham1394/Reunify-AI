import { useEffect, useState } from 'react';
import { Lock, X, AlertCircle, CheckCircle2 } from 'lucide-react';
import type { MatchItem } from '../../types';
import { api } from '../../services/api';

interface VerificationModalProps {
  match: MatchItem;
  onClose: () => void;
  onCompleted: () => void;
}

export function VerificationModal({ match, onClose, onCompleted }: VerificationModalProps) {
  const [answer, setAnswer] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    decision: string;
    confidence: number;
    message: string;
  } | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const question =
    match.lostItem?.private_attributes_question ||
    'Describe a unique, non-public detail about this item (e.g., contents, sticker, or serial number).';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (answer.trim().length < 2) {
      setError('Please enter your verification answer.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.verifyMatch(match.id, answer.trim());
      setResult(res);
      onCompleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="verify-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <Lock className="h-5 w-5 text-indigo-600" aria-hidden="true" />
            <h2 id="verify-modal-title" className="text-lg font-bold text-slate-900">
              Private Ownership Verification
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close verification dialog"
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-2 text-xs text-slate-600">
          Stored answers are never revealed. Exact matches verify automatically; partial or uncertain answers are routed to a human supervisor.
        </p>

        <div className="mt-4 rounded-lg border border-indigo-200 bg-indigo-50 p-3.5">
          <span className="text-xs font-semibold uppercase tracking-wide text-indigo-800">
            Challenge Question
          </span>
          <p className="mt-1 text-sm font-medium text-indigo-950">{question}</p>
        </div>

        {error && (
          <div role="alert" className="mt-3 flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-xs text-rose-800">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {result ? (
          <div className="mt-4 space-y-3">
            <div
              role="status"
              className={`flex items-start gap-2 rounded-lg p-3.5 text-sm ${
                result.decision === 'AUTO_VERIFIED'
                  ? 'bg-emerald-50 text-emerald-900'
                  : result.decision === 'NEEDS_HUMAN_REVIEW'
                    ? 'bg-amber-50 text-amber-900'
                    : 'bg-rose-50 text-rose-900'
              }`}
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-semibold">
                  {result.decision.replaceAll('_', ' ')} ({Math.round(result.confidence * 100)}% confidence)
                </p>
                <p className="mt-1 text-xs">{result.message}</p>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div>
              <label htmlFor="verify-answer" className="block text-sm font-medium text-slate-800">
                Your Answer
              </label>
              <input
                id="verify-answer"
                type="text"
                required
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                placeholder="Enter distinguishing detail..."
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {submitting ? 'Verifying...' : 'Submit Claim'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
