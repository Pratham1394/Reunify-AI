import { useEffect, useState } from 'react';
import { CheckCircle2, KeyRound, MapPin, X, AlertCircle } from 'lucide-react';
import type { MatchItem } from '../../types';
import { api } from '../../services/api';
import { CaseTracker } from './CaseTracker';

interface RecoveryModalProps {
  match: MatchItem;
  userRole: 'user' | 'supervisor';
  onClose: () => void;
  onUpdated: () => void;
}

export function RecoveryModal({ match, userRole, onClose, onUpdated }: RecoveryModalProps) {
  const rc = match.recoveryCase;
  const [pickupLocation, setPickupLocation] = useState(
    rc?.pickup_location ?? 'Campus Security & Lost-Found Desk (Main Gate)'
  );
  const [scheduledAt, setScheduledAt] = useState(() => {
    const d = rc?.scheduled_at ? new Date(rc.scheduled_at) : new Date(Date.now() + 3600 * 1000 * 4);
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 16);
  });
  const [handoffCode, setHandoffCode] = useState(rc?.handoff_code ?? '');
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const isClosed = match.status === 'CLOSED' || Boolean(rc?.closed_at);

  const handleSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMsg(null);
    setBusy(true);
    try {
      await api.scheduleRecovery(match.id, {
        pickupLocation,
        scheduledAt: new Date(scheduledAt).toISOString(),
      });
      setStatusMsg('Pickup schedule updated and logged by Recovery Agent.');
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to schedule pickup.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirm = async (role: 'owner' | 'staff') => {
    if (!confirmChecked) {
      setError('Please check the confirmation box verifying physical handover before closing the case.');
      return;
    }
    setError(null);
    setStatusMsg(null);
    setBusy(true);
    try {
      const res = await api.confirmHandover(match.id, { handoffCode: handoffCode.trim(), role });
      setStatusMsg(
        res.matchStatus === 'CLOSED'
          ? 'Handover confirmed! Both lost & found reports are now CLOSED.'
          : 'Owner confirmation recorded. Awaiting staff handover sign-off to close case.'
      );
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to confirm handover.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="recovery-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="recovery-modal-title" className="text-lg font-bold text-slate-900">
              Supervised Recovery &amp; Handover
            </h2>
            <p className="text-xs text-slate-600">
              {match.lostItem?.title} ↔ {match.foundItem?.title}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close recovery dialog"
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4">
          <CaseTracker matchStatus={match.status} />
        </div>

        {rc && (
          <div className="mt-4 flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 p-3">
            <div className="flex items-center gap-2 text-sm text-emerald-900">
              <KeyRound className="h-4 w-4 text-emerald-700" aria-hidden="true" />
              <span>Handoff Code:</span>
              <strong className="font-mono text-base tracking-wider">{rc.handoff_code}</strong>
            </div>
            <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-emerald-800 border border-emerald-200">
              {isClosed ? 'CLOSED' : 'ACTIVE'}
            </span>
          </div>
        )}

        {error && (
          <div role="alert" className="mt-3 flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-xs text-rose-800">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {statusMsg && (
          <div role="status" className="mt-3 flex items-start gap-2 rounded-lg bg-emerald-50 p-3 text-xs text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{statusMsg}</span>
          </div>
        )}

        {!isClosed && (
          <form onSubmit={handleSchedule} className="mt-4 space-y-3 border-b border-slate-200 pb-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              1. Collection Coordination
            </h3>
            <div>
              <label htmlFor="pickup-loc" className="block text-xs font-medium text-slate-700">
                Supervised Pickup Desk
              </label>
              <div className="relative mt-1">
                <MapPin className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" aria-hidden="true" />
                <input
                  id="pickup-loc"
                  type="text"
                  required
                  value={pickupLocation}
                  onChange={(e) => setPickupLocation(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 pl-8 pr-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label htmlFor="pickup-time" className="block text-xs font-medium text-slate-700">
                Scheduled Time
              </label>
              <input
                id="pickup-time"
                type="datetime-local"
                required
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-slate-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-900 disabled:opacity-50"
              >
                Save Pickup Schedule
              </button>
            </div>
          </form>
        )}

        <div className="mt-4 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
            2. Final Handover Confirmation
          </h3>
          {isClosed ? (
            <p className="text-sm text-slate-700">
              Case closed on {rc?.closed_at ? new Date(rc.closed_at).toLocaleString() : 'record'}. Both Lost and Found reports have been archived.
            </p>
          ) : (
            <>
              <div>
                <label htmlFor="handoff-code-input" className="block text-xs font-medium text-slate-700">
                  Enter Handoff Code to Confirm
                </label>
                <input
                  id="handoff-code-input"
                  type="text"
                  value={handoffCode}
                  onChange={(e) => setHandoffCode(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase"
                />
              </div>
              <label className="flex items-start gap-2 rounded-lg bg-slate-50 p-2.5 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={confirmChecked}
                  onChange={(e) => setConfirmChecked(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300"
                />
                <span>
                  I confirm the item has been physically inspected and handed over with the matching handoff code.
                </span>
              </label>
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleConfirm('owner')}
                  className="rounded-lg border border-emerald-600 px-3.5 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
                >
                  Confirm as Owner
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleConfirm('staff')}
                  className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {userRole === 'supervisor' ? 'Staff Final Handover & Close' : 'Staff Confirm & Close'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
