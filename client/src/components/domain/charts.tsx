import { useState, type ReactNode } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

/** Validated for colour-blind readers against white: orange for what came in, green for what was completed. */
export const SERIES = { green: '#0b7a57', orange: '#e1761b' } as const;
const GRID = '#dce3da';

export interface Series<K extends string> {
  key: K;
  label: string;
  color: string;
}
type Row<K extends string> = { label: string; full: string } & Record<K, number>;

/** Title, legend, and the same numbers as a table for anyone who prefers to read them. */
function ChartFrame({ title, description, legend, table, children }: { title: string; description?: string | undefined; legend?: ReactNode; table: ReactNode; children: ReactNode }) {
  const [asTable, setAsTable] = useState(false);
  return (
    <section className="flex min-w-0 flex-col rounded-lg border border-line bg-surface px-5 pt-4 pb-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <div>
          <h2 className="text-lg font-bold">{title}</h2>
          {description && <p className="text-sm text-ink-500">{description}</p>}
        </div>
        <button type="button" aria-pressed={asTable} onClick={() => setAsTable((t) => !t)} className="min-h-9 text-sm font-semibold text-brand-800 underline underline-offset-4">
          {asTable ? 'Show chart' : 'Show as table'}
        </button>
      </div>
      {!asTable && legend}
      {asTable ? <div className="relative overflow-x-auto">{table}</div> : children}
    </section>
  );
}

export function MiniTable({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b border-line-strong text-left text-ink-500">
          {head.map((h, i) => (
            <th key={h} scope="col" className={i ? 'py-1.5 pl-4 text-right font-semibold' : 'py-1.5 font-semibold'}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={String(r[0])} className="border-b border-line last:border-0">
            {r.map((cell, i) => (
              <td key={head[i]} className={i ? 'py-1.5 pl-4 text-right tabular-nums' : 'py-1.5'}>
                {typeof cell === 'number' ? cell.toLocaleString('en') : cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Counts over time, as thin columns with one tooltip for every series. */
export function ColumnChart<K extends string>({ title, description, rows, series, unit, period }: { title: string; description?: string; rows: Row<K>[]; series: Series<K>[]; unit: string; period: string }) {
  const empty = rows.every((r) => series.every((s) => r[s.key] === 0));
  return (
    <ChartFrame
      title={title}
      description={description}
      table={<MiniTable head={[period, ...series.map((s) => s.label)]} rows={rows.map((r) => [r.full, ...series.map((s) => r[s.key])])} />}
      legend={
        series.length > 1 && (
          <ul className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink-700">
            {series.map((s) => (
              <li key={s.key} className="flex items-center gap-2">
                <span aria-hidden className="size-3 rounded-[3px]" style={{ background: s.color }} /> {s.label}
              </li>
            ))}
          </ul>
        )
      }
    >
      {empty ? (
        <p className="grid h-56 place-items-center text-ink-500">Nothing in this period yet.</p>
      ) : (
        <div className="h-60 lg:h-auto lg:min-h-60 lg:flex-1" role="img" aria-label={`${title}. ${rows.map((r) => `${r.full}: ${series.map((s) => `${r[s.key]} ${s.label.toLowerCase()}`).join(', ')}`).join('. ')}`}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barGap={2} barCategoryGap="28%">
              <CartesianGrid vertical={false} stroke={GRID} />
              <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: '#c0ccc1' }} tick={{ fill: '#57676d', fontSize: 13 }} interval="preserveStartEnd" minTickGap={14} />
              <YAxis allowDecimals={false} width={30} tickLine={false} axisLine={false} tick={{ fill: '#57676d', fontSize: 13 }} />
              <Tooltip
                cursor={{ fill: '#edf1eb' }}
                isAnimationActive={false}
                content={({ active, payload }) => {
                  const row = payload?.[0]?.payload as Row<K> | undefined;
                  if (!active || !row) return null;
                  return (
                    <div className="rounded-md border border-line bg-surface px-3 py-2 text-sm shadow-pop">
                      <p className="mb-1 text-ink-500">{row.full}</p>
                      {series.map((s) => (
                        <p key={s.key} className="flex items-center gap-2">
                          <span aria-hidden className="h-[3px] w-3.5 rounded-full" style={{ background: s.color }} />
                          <strong>{row[s.key].toLocaleString('en')}</strong> <span className="text-ink-700">{series.length > 1 ? s.label.toLowerCase() : unit}</span>
                        </p>
                      ))}
                    </div>
                  );
                }}
              />
              {series.map((s) => (
                <Bar key={s.key} dataKey={s.key} fill={s.color} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </ChartFrame>
  );
}

/** Ranked amounts. Every value is written next to its bar, so no tooltip is needed. */
export function RankedBars({ title, description, items, format = (n) => n.toLocaleString('en'), empty = 'Nothing in this period yet.', color = SERIES.green }: { title: string; description?: string; items: { label: string; value: number; note?: string }[]; format?: (n: number) => string; empty?: string; color?: string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <section className="min-w-0 rounded-lg border border-line bg-surface px-5 pt-4 pb-5">
      <h2 className="text-lg font-bold">{title}</h2>
      {description && <p className="text-sm text-ink-500">{description}</p>}
      {items.length === 0 ? (
        <p className="py-8 text-ink-500">{empty}</p>
      ) : (
        <ul className="mt-4 grid gap-3">
          {items.map((i) => (
            <li key={i.label}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 truncate font-medium">{i.label}</span>
                <span className="font-figure tabular-nums">{format(i.value)}</span>
              </div>
              <div className="mt-1 h-2 rounded-r-[4px] bg-sunken" aria-hidden>
                <div className="h-full rounded-r-[4px]" style={{ width: `${(i.value / max) * 100}%`, minWidth: i.value ? 4 : 0, background: color }} />
              </div>
              {i.note && <p className="mt-0.5 text-xs text-ink-500">{i.note}</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const shortDay = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
const asDate = (day: string) => new Date(`${day}T12:00:00`);
export const dayLabel = (day: string) => shortDay.format(asDate(day));
export const weekLabel = (day: string) => `Week of ${shortDay.format(asDate(day))}`;
