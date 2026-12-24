import { hourValue, hourWords } from './lexicon';
import { LEFT, RIGHT, plain, words, wordsRe } from './normalize';

/* ------------------------------------------------------------------ Time zone helpers (no dependencies) */

interface LocalParts {
  y: number;
  m: number;
  d: number;
  h: number;
  min: number;
  weekday: number;
}

function offsetMs(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(date);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

export function localParts(date: Date, timeZone: string): LocalParts {
  const l = new Date(date.getTime() + offsetMs(date, timeZone));
  return {
    y: l.getUTCFullYear(),
    m: l.getUTCMonth() + 1,
    d: l.getUTCDate(),
    h: l.getUTCHours(),
    min: l.getUTCMinutes(),
    weekday: l.getUTCDay(),
  };
}

/** The moment a wall clock in `timeZone` shows the given time. Day overflow is allowed. */
export function zonedTime(y: number, m: number, d: number, h: number, min: number, timeZone: string): Date {
  const guess = Date.UTC(y, m - 1, d, h, min);
  const first = guess - offsetMs(new Date(guess), timeZone);
  const second = guess - offsetMs(new Date(first), timeZone);
  return new Date(second);
}

export function clockLabel(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit' }).format(date);
}

/* ------------------------------------------------------------------ Finding time expressions */

type Meridiem = 'am' | 'pm';
export interface ClockHit {
  kind: 'clock';
  start: number;
  end: number;
  hour: number;
  minute: number;
  meridiem: Meridiem | null;
  range?: 'start' | 'end';
}
export interface MomentHit {
  kind: 'moment';
  start: number;
  end: number;
  date: Date;
  direction: 'future' | 'past';
  endOfDay?: boolean;
}
export type TimeHit = ClockHit | MomentHit;

const HOUR = `(\\d{1,2}|${[...new Set(hourWords())].sort((a, b) => b.length - a.length).join('|')})`;
const FRACTION = words(['saadhe', 'sadhe', 'saarhe', 'sarhe', 'sawa', 'paune', 'pone', 'half past', 'ساڑھے', 'سوا', 'پونے']);
const CLOCK = `(?:o'?\\s?clock|baje|bajay|bajey|bjy|bje|${plain('بجے')}|${plain('بجکر')})`;
const MERIDIEM = '(am|pm)';

const RANGE_RE = new RegExp(
  `${LEFT}${HOUR}(?::(\\d{2}))?\\s*(?:${MERIDIEM}|${CLOCK})?\\s*(?:and|to|till|until|se|say|${plain('سے')}|${plain('تا')})\\s*${HOUR}(?::(\\d{2}))?\\s*(?:${MERIDIEM}|${CLOCK})${RIGHT}`,
  'gu',
);
const CLOCK_RE = new RegExp(
  `(?:(${FRACTION})\\s+)?${LEFT}${HOUR}(?::(\\d{2}))?\\s*(?:${MERIDIEM}|${CLOCK})${RIGHT}`,
  'gu',
);
const COLON_RE = new RegExp(`${LEFT}(\\d{1,2}):(\\d{2})${RIGHT}(?!\\s*${MERIDIEM})`, 'gu');
const BARE_RE = new RegExp(
  `${LEFT}(?:before|by|until|till|til|around)\\s+${HOUR}(?=\\s*(?:$|[.,;!?]|today|tonight|tomorrow|this|in the|please|and|sharp))`,
  'gu',
);
const NOON_RE = new RegExp(`${LEFT}(noon|midday|midnight)${RIGHT}`, 'gu');

const AMOUNT = `(\\d{1,3}|an?|half an|${[...new Set(hourWords())].sort((a, b) => b.length - a.length).join('|')})`;
const HOUR_UNIT = `(hours?|hrs?|minutes?|mins?|days?|ghantay|ghante|ghanta|ghanton|din|${plain('گھنٹے')}|${plain('گھنٹہ')}|${plain('گھنٹوں')}|${plain('منٹ')}|${plain('دن')})`;
const AGO_RE = new RegExp(
  `${LEFT}(?:about\\s+|around\\s+)?${AMOUNT}\\s*${HOUR_UNIT}\\s*(?:ago|back|pehle|pehlay|${plain('پہلے')})${RIGHT}`,
  'gu',
);
const AHEAD_RE = new RegExp(
  `${LEFT}(?:in|within|for|next|another|the next|for the next|for another)\\s+(?:about\\s+|the\\s+)?(?:next\\s+)?${AMOUNT}\\s*${HOUR_UNIT}${RIGHT}(?!\\s*(?:ago|back))`,
  'gu',
);
const AHEAD_UR_RE = new RegExp(
  `${LEFT}(?:agle\\s+|${plain('اگلے')}\\s+)?${AMOUNT}\\s*${HOUR_UNIT}\\s*(?:mein|main|ke andar|kay andar|tak|${plain('میں')}|${plain('کے اندر')}|${plain('تک')})${RIGHT}`,
  'gu',
);
const JUST_NOW_RE = wordsRe(
  ['just now', 'just cooked', 'just made', 'just prepared', 'just finished cooking', 'right now', 'abhi bana', 'abhi bani', 'abhi bane', 'abhi banaya', 'abhi pakaya', 'abhi paka', 'abhi paki', 'abhi tayyar', 'abhi abhi', 'ابھی بنا', 'ابھی بنی', 'ابھی بنے', 'ابھی بنایا', 'ابھی پکایا', 'ابھی پکا', 'ابھی پکی', 'ابھی تیار', 'ابھی ابھی'],
  'gu',
);

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const DAY_MONTH_RE = new RegExp(`${LEFT}(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH}(?:,?\\s+(\\d{4}))?${RIGHT}`, 'gu');
const MONTH_DAY_RE = new RegExp(`${LEFT}${MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?${RIGHT}`, 'gu');
const NUMERIC_DATE_RE = new RegExp(`${LEFT}(\\d{1,2})[/.](\\d{1,2})[/.](\\d{2,4})${RIGHT}`, 'gu');

function amountValue(raw: string): number {
  if (raw === 'a' || raw === 'an') return 1;
  if (raw === 'half an') return 0.5;
  return hourValue(raw);
}
function unitMs(raw: string): number {
  if (/^(min|منٹ)/.test(raw) || raw === plain('منٹ')) return 60_000;
  if (/^(day|din)/.test(raw) || raw === plain('دن')) return 86_400_000;
  return 3_600_000;
}

export function findTimes(text: string, now: Date, timeZone: string): TimeHit[] {
  const hits: TimeHit[] = [];
  const free = (start: number, end: number) => hits.every((h) => end <= h.start || start >= h.end);
  const add = (hit: TimeHit) => {
    if (free(hit.start, hit.end)) hits.push(hit);
  };
  const span = (m: RegExpMatchArray) => ({ start: m.index!, end: m.index! + m[0].length });
  const today = localParts(now, timeZone);

  // Dates such as "best before 15 March 2027"
  const addDate = (m: RegExpMatchArray, day: number, month: number, year: number | null) => {
    if (month < 1 || month > 12 || day < 1 || day > 31) return;
    let y = year ?? today.y;
    if (y < 100) y += 2000;
    if (year === null && zonedTime(y, month, day, 23, 59, timeZone) < now) y += 1;
    const check = new Date(Date.UTC(y, month - 1, day));
    if (check.getUTCMonth() !== month - 1) return;
    add({ kind: 'moment', ...span(m), date: zonedTime(y, month, day, 23, 59, timeZone), direction: 'future', endOfDay: true });
  };
  for (const m of text.matchAll(DAY_MONTH_RE)) {
    addDate(m, Number(m[1]), MONTHS.indexOf(m[2]!.slice(0, 3)) + 1, m[3] ? Number(m[3]) : null);
  }
  for (const m of text.matchAll(MONTH_DAY_RE)) {
    addDate(m, Number(m[2]), MONTHS.indexOf(m[1]!.slice(0, 3)) + 1, m[3] ? Number(m[3]) : null);
  }
  for (const m of text.matchAll(NUMERIC_DATE_RE)) addDate(m, Number(m[1]), Number(m[2]), Number(m[3]));

  // Relative times
  for (const m of text.matchAll(AGO_RE)) {
    const n = amountValue(m[1]!);
    if (n > 0) add({ kind: 'moment', ...span(m), date: new Date(now.getTime() - n * unitMs(m[2]!)), direction: 'past' });
  }
  for (const re of [AHEAD_RE, AHEAD_UR_RE]) {
    for (const m of text.matchAll(re)) {
      const n = amountValue(m[1]!);
      if (n > 0) add({ kind: 'moment', ...span(m), date: new Date(now.getTime() + n * unitMs(m[2]!)), direction: 'future' });
    }
  }
  for (const m of text.matchAll(JUST_NOW_RE)) add({ kind: 'moment', ...span(m), date: now, direction: 'past' });

  // "between 5 and 7 pm"
  for (const m of text.matchAll(RANGE_RE)) {
    const h1 = hourValue(m[1]!);
    const h2 = hourValue(m[4]!);
    if (!(h1 >= 0 && h1 <= 23 && h2 >= 0 && h2 <= 23)) continue;
    const { start, end } = span(m);
    const split = start + m[0].lastIndexOf(m[4]!);
    const mer2 = (m[6] as Meridiem | undefined) ?? null;
    const mer1 = (m[3] as Meridiem | undefined) ?? (h1 <= h2 || h2 === 12 ? mer2 : mer2 === 'pm' ? 'am' : null);
    if (!free(start, end)) continue;
    hits.push({ kind: 'clock', start, end: split, hour: h1, minute: Number(m[2] ?? 0), meridiem: mer1, range: 'start' });
    hits.push({ kind: 'clock', start: split, end, hour: h2, minute: Number(m[5] ?? 0), meridiem: mer2, range: 'end' });
  }
  for (const m of text.matchAll(CLOCK_RE)) {
    let hour = hourValue(m[2]!);
    let minute = Number(m[3] ?? 0);
    if (!(hour >= 0 && hour <= 23)) continue;
    const fraction = m[1];
    if (fraction) {
      if (fraction === 'sawa' || fraction === plain('سوا')) minute = 15;
      else if (['paune', 'pone', plain('پونے')].includes(fraction)) {
        hour = hour === 1 ? 12 : hour - 1;
        minute = 45;
      } else minute = 30;
    }
    add({ kind: 'clock', ...span(m), hour, minute, meridiem: (m[4] as Meridiem | undefined) ?? null });
  }
  for (const m of text.matchAll(COLON_RE)) {
    const hour = Number(m[1]);
    const minute = Number(m[2]);
    if (hour <= 23 && minute <= 59) add({ kind: 'clock', ...span(m), hour, minute, meridiem: null });
  }
  for (const m of text.matchAll(NOON_RE)) {
    add({ kind: 'clock', ...span(m), hour: 12, minute: 0, meridiem: m[1] === 'midnight' ? 'am' : 'pm' });
  }
  for (const m of text.matchAll(BARE_RE)) {
    const hour = hourValue(m[1]!);
    if (!(hour >= 1 && hour <= 12)) continue;
    const start = m.index! + m[0].lastIndexOf(m[1]!);
    add({ kind: 'clock', start, end: start + m[1]!.length, hour, minute: 0, meridiem: null });
  }
  return hits.sort((a, b) => a.start - b.start);
}

/* ------------------------------------------------------------------ Turning a clock time into a moment */

const MORNING = wordsRe(['morning', 'subah', 'صبح', 'سویرے']);
const AFTERNOON = wordsRe(['afternoon', 'dopahar', 'dopehar', 'dupehar', 'دوپہر']);
const EVENING = wordsRe(['evening', 'shaam', 'sham', 'شام']);
const NIGHT = wordsRe(['night', 'tonight', 'raat', 'رات']);
const TOMORROW = wordsRe(['tomorrow', 'kal', 'کل']);
const YESTERDAY = wordsRe(['yesterday', 'last night', 'kal', 'کل', 'گزشتہ رات']);
const TODAY = wordsRe(['today', 'tonight', 'aaj', 'آج']);
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

export interface ResolvedTime {
  date: Date | null;
  sure: boolean;
  note?: string;
}

export function resolveClock(
  hit: ClockHit,
  clause: string,
  sentence: string,
  role: 'deadline' | 'prepared',
  now: Date,
  timeZone: string,
): ResolvedTime {
  const today = localParts(now, timeZone);
  let hour = hit.hour;
  let dayShift = 0;
  let sure = true;
  let note: string | undefined;
  const said = hit.minute ? `${hit.hour}:${String(hit.minute).padStart(2, '0')}` : String(hit.hour);
  const candidates = (h: number, shift: number) => zonedTime(today.y, today.m, today.d + shift, h, hit.minute, timeZone);

  // Which day?
  let dayGiven = false;
  const weekday = WEEKDAYS.findIndex((w) => wordsRe([w]).test(sentence));
  if (role === 'deadline' && TOMORROW.test(sentence)) {
    dayShift = 1;
    dayGiven = true;
  } else if (role === 'prepared' && YESTERDAY.test(clause)) {
    dayShift = -1;
    dayGiven = true;
  } else if (TODAY.test(sentence)) {
    dayGiven = true;
  } else if (weekday >= 0) {
    dayShift = (weekday - today.weekday + 7) % 7;
    dayGiven = true;
  }

  // Morning or evening?
  if (hit.meridiem) {
    hour = (hour % 12) + (hit.meridiem === 'pm' ? 12 : 0);
    if (hit.meridiem === 'am' && hour === 0 && role === 'deadline') dayShift += 1;
  } else if (hour <= 12) {
    if (MORNING.test(clause)) hour = hour % 12;
    else if (AFTERNOON.test(clause)) hour = hour === 11 ? 11 : (hour % 12) + 12;
    else if (EVENING.test(clause)) hour = (hour % 12) + 12;
    else if (NIGHT.test(clause)) {
      if (hour === 12 || hour <= 4) {
        hour = hour % 12;
        if (role === 'deadline') dayShift += 1;
      } else hour = (hour % 12) + 12;
    } else {
      sure = false;
      note = `You said "${said}" without am or pm. Check that this is right.`;
      const early = hour % 12;
      const late = early + 12;
      if (role === 'deadline') hour = !dayGiven && candidates(early, dayShift) > now ? early : late;
      else hour = candidates(late, dayShift) <= now ? late : early;
    }
  }

  let date = candidates(hour, dayShift);
  if (role === 'deadline' && date <= now) {
    return {
      date: null,
      sure: false,
      note: `${clockLabel(date, timeZone)} today has already passed. Choose the right day and time.`,
    };
  }
  if (role === 'prepared' && date.getTime() > now.getTime() + 5 * 60_000 && !dayGiven && !wordsRe(['ready', 'will be', 'tayyar', 'تیار']).test(clause)) {
    date = candidates(hour, -1);
    sure = false;
    note = 'This is read as yesterday. Check the day.';
  }
  return note ? { date, sure, note } : { date, sure };
}

/** "this morning" and similar: helpful to mention, too vague to turn into a time. */
export function vagueTime(clause: string): string | null {
  const m = clause.match(
    new RegExp(`${LEFT}(this morning|this afternoon|this evening|last night|earlier today|today|aaj subah|aaj|${plain('آج صبح')}|${plain('آج')})${RIGHT}`, 'u'),
  );
  return m ? m[1]! : null;
}
