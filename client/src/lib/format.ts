import { useEffect, useState } from 'react';

const time = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });
const dayMonth = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
const full = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
export const dayDifference = (d: Date, from = new Date()) => Math.round((startOfDay(d) - startOfDay(from)) / 86_400_000);

export const formatTime = (iso: string) => time.format(new Date(iso));
export const formatDate = (iso: string) => full.format(new Date(iso));

/* Numbers stay on one line with their unit: \u00a0 is a space that does not break. */

/** "7:30 PM", "tomorrow, 9:00 AM" or "12 Jan, 4:00 PM" */
export function formatWhen(iso: string): string {
  const d = new Date(iso);
  const days = dayDifference(d);
  if (days === 0) return time.format(d);
  if (days === 1) return `tomorrow, ${time.format(d)}`;
  if (days === -1) return `yesterday, ${time.format(d)}`;
  return `${d.getFullYear() === new Date().getFullYear() ? dayMonth.format(d) : full.format(d)}, ${time.format(d)}`;
}

export function formatAgo(iso: string, now = Date.now()): string {
  const minutes = Math.round((now - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}\u00a0min\u00a0ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}\u00a0h\u00a0ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}\u00a0${days === 1 ? 'day' : 'days'}\u00a0ago`;
  return formatDate(iso);
}

/** "2 h 10 min" */
export function formatDuration(ms: number): string {
  const minutes = Math.max(0, Math.round(ms / 60_000));
  if (minutes < 60) return `${minutes}\u00a0min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return minutes % 60 ? `${hours}\u00a0h ${minutes % 60}\u00a0min` : `${hours}\u00a0h`;
  return `${Math.round(hours / 24)}\u00a0days`;
}
export function formatMinutes(minutes: number | null): string {
  return minutes === null ? 'No data yet' : formatDuration(minutes * 60_000);
}

/** Values for <input type="datetime-local"> in the visitor's own time zone. */
export function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
export const fromLocalInput = (value: string): string | null => (value ? new Date(value).toISOString() : null);

export const formatBytes = (n: number) => (n < 1_048_576 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1_048_576).toFixed(1)} MB`);
export const initials = (name: string) =>
  name
    .replace(/\(.*?\)/g, '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en')} ${n === 1 ? one : many}`;
export const lowerFirst = (s: string) => (/^[A-Z]{2}/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));

/** Re-renders on a timer so "2 min ago" and deadlines stay true. */
export function useNow(everyMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);
  return now;
}
