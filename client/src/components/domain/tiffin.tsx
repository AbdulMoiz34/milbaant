import { TIER_LABELS, type TierState, type Tiers } from '@milbaant/shared';
import { cn } from '@/lib/cn';

const FILL: Record<TierState, string> = {
  done: 'var(--color-brand-600)',
  active: 'var(--color-accent-500)',
  todo: 'var(--color-steel-200)',
  stopped: 'var(--color-danger-200)',
};
const WORDS: Record<TierState, string> = { done: 'done', active: 'now', todo: 'to come', stopped: 'stopped' };

/**
 * The tiffin carrier: four tiers for the four pairs of hands food passes through.
 * It is the logo and also the progress sign on every donation. Tiers fill from the top.
 * An empty title marks it as decoration.
 */
export function Tiffin({ tiers, className, title }: { tiers: Tiers; className?: string; title?: string }) {
  const label = title ?? TIER_LABELS.map((n, i) => `${n}: ${WORDS[tiers[i]!]}`).join(', ');
  return (
    <svg viewBox="0 0 28 34" {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })} className={cn('h-9 w-auto shrink-0', className)}>
      <path d="M8.5 9V7a5.5 5.5 0 0 1 11 0v2" fill="none" stroke="var(--color-steel-400)" strokeWidth="2" strokeLinecap="round" />
      {tiers.map((state, i) => (
        <rect key={i} x="3" y={9.5 + i * 6} width="22" height="5" rx="1.6" fill={FILL[state]} />
      ))}
    </svg>
  );
}

export function LogoMark({ className, inverse }: { className?: string; inverse?: boolean }) {
  return (
    <svg viewBox="0 0 28 34" aria-hidden className={cn('h-8 w-auto', className)}>
      <path d="M8.5 9V7a5.5 5.5 0 0 1 11 0v2" fill="none" stroke="var(--color-accent-500)" strokeWidth="2.4" strokeLinecap="round" />
      {[0, 1, 2, 3].map((i) => (
        <rect key={i} x="3" y={9.5 + i * 6} width="22" height="5" rx="1.6" fill={inverse ? '#f6f8f4' : 'var(--color-brand-800)'} />
      ))}
    </svg>
  );
}

/** The same four tiers written out, for places with room to explain. */
export function HandoverSteps({ tiers }: { tiers: Tiers }) {
  return (
    <ol className="grid grid-cols-4 gap-1.5">
      {TIER_LABELS.map((name, i) => {
        const state = tiers[i]!;
        return (
          <li key={name} className="min-w-0">
            <span aria-hidden className={cn('block h-2 rounded-full', { done: 'bg-brand-600', active: 'bg-accent-500', todo: 'bg-steel-200', stopped: 'bg-danger-200' }[state])} />
            <span className={cn('mt-1.5 block truncate text-xs', state === 'active' ? 'font-bold text-ink-900' : 'text-ink-500')}>
              {name}
              <span className="sr-only">: {WORDS[state]}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
