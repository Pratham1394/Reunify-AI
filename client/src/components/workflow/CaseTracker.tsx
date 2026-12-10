import { Check } from 'lucide-react';

const STEPS = [
  'Reported',
  'Potential Match',
  'Ownership Verification',
  'Human Review',
  'Approved',
  'Recovered',
] as const;

export function getCaseStepIndex(matchStatus: string): number {
  switch (matchStatus) {
    case 'SUGGESTED':
      return 1;
    case 'CLAIMING':
      return 2;
    case 'PENDING_ADMIN':
      return 3;
    case 'VERIFIED':
    case 'RECOVERY_SCHEDULED':
      return 4;
    case 'CLOSED':
      return 5;
    default:
      return 1;
  }
}

export function CaseTracker({ matchStatus }: { matchStatus: string }) {
  const activeIdx = getCaseStepIndex(matchStatus);

  return (
    <div aria-label="Case recovery progress" className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/60">
      <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
        Recovery Case Tracker
      </p>
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-6">
        {STEPS.map((label, idx) => {
          const isCompleted = idx < activeIdx || (matchStatus === 'CLOSED' && idx === 5);
          const isCurrent = idx === activeIdx && matchStatus !== 'CLOSED';
          return (
            <li
              key={label}
              aria-current={isCurrent ? 'step' : undefined}
              className="flex items-center gap-1.5 text-[11px]"
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                  isCompleted
                    ? 'bg-emerald-600 text-white'
                    : isCurrent
                      ? 'bg-blue-600 text-white ring-2 ring-blue-300 dark:ring-blue-800'
                      : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-400'
                }`}
              >
                {isCompleted ? <Check className="h-3 w-3" aria-hidden="true" /> : idx + 1}
              </span>
              <span
                className={`leading-tight ${
                  isCompleted || isCurrent
                    ? 'font-semibold text-slate-900 dark:text-slate-100'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {label}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
