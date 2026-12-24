import { ChevronLeft, ChevronRight, CircleAlert, RefreshCw, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { Link } from 'react-router';
import type { StatusMeta, Tone } from '@milbaant/shared';
import { errorMessage, isUnreachable } from '@/lib/api';
import { cn } from '@/lib/cn';
import { initials } from '@/lib/format';
import { Button } from './button';

/* ------------------------------------------------------------------ Status */

const TONES: Record<Tone, string> = {
  neutral: 'bg-sunken text-ink-700',
  progress: 'bg-brand-100 text-brand-800',
  attention: 'bg-accent-100 text-accent-700',
  done: 'bg-brand-800 text-white',
  problem: 'bg-danger-100 text-danger-700',
};
export function StatusChip({ meta, className }: { meta: StatusMeta; className?: string }) {
  return <Chip tone={meta.tone} {...(className ? { className } : {})}>{meta.label}</Chip>;
}
export function Chip({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex min-h-6 items-center gap-1 rounded-sm px-2 py-0.5 text-xs font-semibold whitespace-nowrap [&_svg]:size-3.5', TONES[tone], className)}>{children}</span>
  );
}
export const DemoTag = () => (
  <span className="inline-flex items-center rounded-sm border border-dashed border-accent-600 px-1.5 text-xs font-semibold whitespace-nowrap text-accent-700" title="Sample record created for the demonstration">
    Demo data
  </span>
);

export function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span aria-hidden className={cn('inline-grid size-9 shrink-0 place-items-center rounded-full bg-brand-200 text-sm font-bold text-brand-900', className)}>
      {initials(name)}
    </span>
  );
}

/* ------------------------------------------------------------------ Structure */

export function PageHeader({ title, description, actions, back }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; back?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        {back && <div className="mb-2">{back}</div>}
        <h1 className="font-display text-2xl text-brand-900 text-balance">{title}</h1>
        {description && <div className="mt-1 max-w-[68ch] text-ink-700">{description}</div>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

/** A white sheet. Rows inside are separated by hairlines rather than boxed again. */
export function Panel({ title, description, action, children, className, flush }: { title?: ReactNode; description?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; flush?: boolean }) {
  return (
    <section className={cn('min-w-0 rounded-lg border border-line bg-surface', className)}>
      {(title || action) && (
        <div className={cn('flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 pt-4', flush ? 'pb-3' : 'pb-0')}>
          <div>
            <h2 className="text-lg font-bold text-ink-900">{title}</h2>
            {description && <p className="text-sm text-ink-500">{description}</p>}
          </div>
          {action}
        </div>
      )}
      <div className={flush ? (title ? 'border-t border-line' : '') : 'p-5'}>{children}</div>
    </section>
  );
}

export function StatStrip({ items }: { items: { label: string; value: ReactNode; hint?: ReactNode; to?: string; tone?: 'attention' | 'problem' | undefined }[] }) {
  return (
    <dl className="grid grid-cols-2 overflow-hidden rounded-lg border border-line bg-line [gap:1px] md:grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))]">
      {items.map((item) => (
        <div key={item.label} className={cn('relative flex flex-col-reverse justify-end bg-surface px-4 py-3.5 sm:px-5 sm:py-4 max-md:[&:last-child:nth-child(odd)]:col-span-2', item.to && 'hover:bg-paper')}>
          {item.hint && <dd className="mt-1 text-xs text-ink-500">{item.hint}</dd>}
          <dt className="mt-1 text-sm text-ink-700">
            {item.to ? (
              <Link to={item.to} className="underline-offset-4 after:absolute after:inset-0 hover:underline focus-visible:outline-none focus-visible:after:outline-3 focus-visible:after:outline-offset-[-3px] focus-visible:after:outline-accent-500">
                {item.label}
              </Link>
            ) : (
              item.label
            )}
          </dt>
          <dd className={cn('font-figure text-2xl', item.tone === 'attention' && 'text-accent-600', item.tone === 'problem' && 'text-danger-600')}>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Facts({ items, className }: { items: { label: string; value: ReactNode }[]; className?: string }) {
  return (
    <dl className={cn('grid gap-x-8 gap-y-4 sm:grid-cols-2', className)}>
      {items.map((i) => (
        <div key={i.label}>
          <dt className="text-sm text-ink-500">{i.label}</dt>
          <dd className="font-medium break-words">{i.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/* ------------------------------------------------------------------ Loading, empty and error states */

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('animate-[shimmer_1.6s_ease-in-out_infinite] rounded-md bg-steel-200/70', className)} />;
}
export function ListSkeleton({ rows = 4, className = 'h-24' }: { rows?: number; className?: string }) {
  return (
    <div className="grid gap-3" role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className={className} />
      ))}
    </div>
  );
}
export function PageSkeleton() {
  return (
    <div className="grid gap-6" role="status" aria-label="Loading">
      <Skeleton className="h-10 w-64" />
      <Skeleton className="h-24" />
      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <Skeleton className="h-72" />
        <Skeleton className="h-72" />
      </div>
    </div>
  );
}

export function EmptyState({ icon: Icon, title, children, action, compact }: { icon: LucideIcon; title: string; children?: ReactNode; action?: ReactNode; compact?: boolean }) {
  return (
    <div className={cn('flex flex-col items-start gap-3 rounded-lg border border-dashed border-line-strong bg-surface/60', compact ? 'p-5' : 'p-6 sm:p-8')}>
      <Icon className="size-7 text-brand-600" strokeWidth={1.75} aria-hidden />
      <div>
        <p className="text-lg font-bold">{title}</p>
        {children && <div className="mt-0.5 max-w-[60ch] text-ink-700">{children}</div>}
      </div>
      {action}
    </div>
  );
}
/** Explains what went wrong. When the server cannot be reached it keeps trying by itself. */
export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const unreachable = isUnreachable(error);
  const retry = useRef(onRetry);
  useEffect(() => {
    retry.current = onRetry;
  });
  useEffect(() => {
    if (!unreachable) return;
    const timer = setInterval(() => retry.current?.(), 4000);
    return () => clearInterval(timer);
  }, [unreachable]);
  return (
    <div role="alert" className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-lg border border-danger-200 bg-danger-50 p-5">
      <CircleAlert className="size-6 text-danger-600" aria-hidden />
      <p className="min-w-52 flex-1 font-medium text-danger-700">
        {errorMessage(error)}
        {unreachable && onRetry && <span className="block text-sm font-normal text-ink-700">We keep trying. This page continues by itself.</span>}
      </p>
      {onRetry && (
        <Button variant="secondary" size="sm" icon={<RefreshCw aria-hidden />} onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

interface QueryLike<T> {
  data: T | undefined;
  error: unknown;
  isPending: boolean;
  refetch: () => unknown;
}
/** Shows a skeleton, an error with a retry button, or the content. */
export function QueryView<T>({ query, skeleton, children }: { query: QueryLike<T>; skeleton?: ReactNode; children: (data: T) => ReactNode }) {
  if (query.data !== undefined) return <>{children(query.data)}</>;
  if (query.error) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  return <>{skeleton ?? <ListSkeleton />}</>;
}

export function Pagination({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (page: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  return (
    <nav aria-label="Pages" className="mt-4 flex items-center justify-between gap-4 text-sm text-ink-700">
      <span>
        Page {page} of {pages}, {total.toLocaleString('en')} in total
      </span>
      <div className="flex gap-2">
        <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)} icon={<ChevronLeft aria-hidden />}>
          Previous
        </Button>
        <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>
          Next <ChevronRight aria-hidden />
        </Button>
      </div>
    </nav>
  );
}

/* ------------------------------------------------------------------ Tables */

export interface Column<T> {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  align?: 'right';
  /** Shown as the title line of the card on phones. */
  primary?: boolean;
  className?: string;
}
/** A table on larger screens, a list of cards on phones. */
export function DataTable<T extends { id: string }>({ columns, rows, caption, onRow }: { columns: Column<T>[]; rows: T[]; caption: string; onRow?: (row: T) => void }) {
  const primary = columns.find((c) => c.primary) ?? columns[0]!;
  return (
    <>
      <div className="relative hidden overflow-x-auto rounded-lg border border-line bg-surface md:block">
        <table className="w-full text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="border-b border-line text-left text-ink-500">
              {columns.map((c) => (
                <th key={c.key} scope="col" className={cn('px-4 py-3 font-semibold whitespace-nowrap', c.align === 'right' && 'text-right')}>
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.id}
                className={cn('border-b border-line last:border-0', onRow && 'cursor-pointer hover:bg-paper')}
                {...(onRow
                  ? {
                      onClick: (e: React.MouseEvent) => {
                        if (!(e.target as HTMLElement).closest('a,button,input,select')) onRow(row);
                      },
                    }
                  : {})}
              >
                {columns.map((c) => (
                  <td key={c.key} className={cn('px-4 py-3 align-middle', c.align === 'right' && 'text-right font-figure tabular-nums', c.className)}>
                    {c.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="divide-y divide-line rounded-lg border border-line bg-surface md:hidden">
        {rows.map((row) => (
          <li key={row.id} className="grid gap-2 p-4">
            <div className="font-semibold">{primary.cell(row)}</div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              {columns
                .filter((c) => c !== primary)
                .map((c) => (
                  <div key={c.key} className="min-w-0">
                    <dt className="text-xs text-ink-500">{c.header || 'Action'}</dt>
                    <dd className="break-words">{c.cell(row)}</dd>
                  </div>
                ))}
            </dl>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Coloured message inside a page. */
export function Notice({ tone = 'neutral', icon: Icon, title, children, action }: { tone?: 'neutral' | 'attention' | 'problem' | 'good'; icon?: LucideIcon; title?: ReactNode; children?: ReactNode; action?: ReactNode }) {
  const styles = {
    neutral: 'border-line bg-surface',
    attention: 'border-accent-200 bg-accent-50',
    problem: 'border-danger-200 bg-danger-50',
    good: 'border-brand-200 bg-brand-50',
  }[tone];
  const iconColor = { neutral: 'text-ink-500', attention: 'text-accent-600', problem: 'text-danger-600', good: 'text-brand-700' }[tone];
  return (
    <div className={cn('flex flex-wrap items-start gap-x-4 gap-y-3 rounded-lg border p-4', styles)}>
      {Icon && <Icon className={cn('mt-0.5 size-5 shrink-0', iconColor)} aria-hidden />}
      <div className="min-w-48 flex-1">
        {title && <p className="font-bold">{title}</p>}
        {children && <div className="text-sm text-ink-700">{children}</div>}
      </div>
      {action}
    </div>
  );
}
