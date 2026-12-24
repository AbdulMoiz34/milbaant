/**
 * Turns a spoken or typed sentence into a donation draft without any external service.
 * Handles English, Urdu and Roman Urdu. It only reports what was said: every value
 * carries the words it came from, and anything not mentioned stays empty.
 */
import { DEFAULT_CATEGORIES, type Condition, type Unit } from '../catalog';
import { KARACHI_AREAS } from '../geo';
import type { DonationDraft, DraftField, ParsedField, Quantity, VoiceParseResult } from '../types';
import {
  CONDITION_CUES,
  COOKED_CUES,
  DEADLINE_WORDS,
  DOZEN,
  ENGLISH_NUMBERS,
  HUNDRED,
  ITEMS,
  PEOPLE_WORDS,
  PICKUP_CUES,
  PREPARED_CUES,
  RAW_CUES,
  ROMAN_NUMBERS,
  ROMAN_URDU_CUES,
  SAFE_CUES,
  THOUSAND,
  UNIT_WORDS,
  URDU_NUMBERS,
  type ItemEntry,
} from './lexicon';
import { LEFT, RIGHT, normalize, plain, words, wordsRe, type NormalizedText } from './normalize';
import { findTimes, resolveClock, vagueTime, type TimeHit } from './time';

export interface ParsePlace {
  slug: string;
  name: string;
  aliases: string[];
}
export interface ParseOptions {
  now?: Date;
  timeZone?: string;
  places?: ParsePlace[];
}

const empty = <T>(note?: string): ParsedField<T> => ({
  value: null,
  evidence: null,
  confidence: 'check',
  ...(note ? { note } : {}),
});
const said = <T>(value: T, evidence: string, sure = true, note?: string): ParsedField<T> => ({
  value,
  evidence,
  confidence: sure ? 'stated' : 'check',
  ...(note ? { note } : {}),
});

/* ------------------------------------------------------------------ Sentences and clauses */

function isBreak(text: string, i: number): boolean {
  const ch = text[i]!;
  if (ch === '\n' || ch === ';' || ch === '!' || ch === '?') return true;
  return ch === '.' && !(/\d/.test(text[i - 1] ?? '') && /\d/.test(text[i + 1] ?? ''));
}
function sentenceAt(text: string, pos: number): [number, number] {
  let a = Math.min(pos, text.length - 1);
  while (a > 0 && !isBreak(text, a - 1)) a--;
  let b = pos;
  while (b < text.length && !isBreak(text, b)) b++;
  return [a, b];
}
const CONJUNCTION = new RegExp(`,|${words(['and', 'but', 'aur', 'lekin', 'اور', 'لیکن', 'مگر'])}`, 'gu');
function clauseAt(text: string, start: number, end: number): [number, number] {
  const [base, limit] = sentenceAt(text, start);
  let a = base;
  let b = limit;
  for (const m of text.slice(base, limit).matchAll(CONJUNCTION)) {
    const from = base + m.index!;
    const to = from + m[0].length;
    if (to <= start) a = Math.max(a, to);
    else if (from >= end) {
      b = from;
      break;
    }
    if (from >= end) break;
  }
  return [a, b];
}

/* ------------------------------------------------------------------ Quantities */

interface Token {
  text: string;
  start: number;
  end: number;
}
const tokenize = (text: string): Token[] =>
  [...text.matchAll(/\d[\d,]*(?:\.\d+)?|[\p{L}']+/gu)].map((m) => ({
    text: m[0],
    start: m.index!,
    end: m.index! + m[0].length,
  }));

const UNIT_LOOKUP = new Map<string, Unit>();
for (const [unit, list] of Object.entries(UNIT_WORDS) as [Unit, string[]][]) {
  for (const w of list) UNIT_LOOKUP.set(plain(w), unit);
}
const PEOPLE = new Set(PEOPLE_WORDS.map(plain));
const COUNTABLE = new Set(['roti', 'naan', 'parathas', 'samosas', 'burgers', 'pizza', 'sandwiches', 'kebabs', 'bread', 'buns', 'cakes', 'eggs', 'apples', 'bananas', 'oranges', 'mangoes', 'blankets', 'quilts', 'jackets', 'sweaters', 'soap', 'diapers', 'books', 'notebooks', 'school bags']);

interface NumberRead {
  value: number;
  next: number;
  roman: boolean;
}
function readNumber(tokens: Token[], i: number): NumberRead | null {
  const first = tokens[i];
  if (!first) return null;
  const t = first.text;
  let value: number;
  let next = i + 1;
  let roman = false;
  if (/^\d/.test(t)) value = Number(t.replace(/,/g, ''));
  else if (t === 'a' && tokens[i + 1] && (DOZEN.has(tokens[i + 1]!.text) || HUNDRED.has(tokens[i + 1]!.text))) value = 1;
  else if (t === 'half' && tokens[i + 1]?.text === 'a' && tokens[i + 2] && DOZEN.has(tokens[i + 2]!.text)) {
    return { value: 6, next: i + 3, roman };
  } else if (DOZEN.has(t)) return { value: 12, next, roman };
  else if (ENGLISH_NUMBERS.has(t)) {
    value = ENGLISH_NUMBERS.get(t)!;
    const ones = tokens[next] ? ENGLISH_NUMBERS.get(tokens[next]!.text) : undefined;
    if (value >= 20 && ones !== undefined && ones < 10) {
      value += ones;
      next++;
    }
  } else if (URDU_NUMBERS.has(t)) value = URDU_NUMBERS.get(t)!;
  else if (ROMAN_NUMBERS.has(t)) {
    value = ROMAN_NUMBERS.get(t)!;
    roman = true;
  } else if (t === 'sau' || t === plain('سو')) return { value: 100, next, roman: t === 'sau' };
  else return null;

  const scale = tokens[next]?.text;
  if (scale && DOZEN.has(scale)) return { value: value * 12, next: next + 1, roman };
  if (scale && (HUNDRED.has(scale) || THOUSAND.has(scale))) {
    value *= HUNDRED.has(scale) ? 100 : 1000;
    next++;
    if (tokens[next]?.text === 'and') {
      const rest = readNumber(tokens, next + 1);
      if (rest && rest.value < 100) return { value: value + rest.value, next: rest.next, roman };
    } else {
      const rest = tokens[next] && !ROMAN_NUMBERS.has(tokens[next]!.text) ? readNumber(tokens, next) : null;
      if (rest && rest.value < 100) return { value: value + rest.value, next: rest.next, roman };
    }
  }
  return { value, next, roman };
}

interface QuantityHit {
  quantity: Quantity;
  start: number;
  end: number;
  packaging: boolean;
}

function findQuantities(n: NormalizedText, times: TimeHit[], items: ItemHit[]) {
  const tokens = tokenize(n.text);
  const quantities: QuantityHit[] = [];
  const people: { value: number; start: number; end: number }[] = [];
  const inTime = (t: Token) => times.some((h) => t.start < h.end && t.end > h.start);
  for (let i = 0; i < tokens.length; i++) {
    if (inTime(tokens[i]!)) continue;
    const num = readNumber(tokens, i);
    if (!num || !(num.value > 0)) continue;
    let found = false;
    for (let j = num.next; j < Math.min(tokens.length, num.next + 5); j++) {
      const t = tokens[j]!;
      if (/[,.;!?]/.test(n.text.slice(tokens[j - 1]!.end, t.start))) break;
      if (inTime(t)) break;
      const start = tokens[i]!.start;
      if (PEOPLE.has(t.text) && j <= num.next + 2) {
        people.push({ value: Math.round(num.value), start, end: t.end });
        found = true;
        break;
      }
      const unit = UNIT_LOOKUP.get(t.text);
      if (unit && !(num.roman && j > num.next + 2)) {
        const before = n.text.slice(Math.max(0, start - 8), start);
        quantities.push({
          quantity: { amount: num.value, unit },
          start,
          end: t.end,
          packaging: /(?:^|\s)in\s+$/.test(before),
        });
        found = true;
        break;
      }
      if (readNumber(tokens, j) && !ROMAN_NUMBERS.has(t.text)) break;
    }
    if (!found && !num.roman) {
      const nextToken = tokens[num.next];
      const item = nextToken && items.find((it) => it.start >= nextToken.start && it.start <= nextToken.end + 12);
      if (item && COUNTABLE.has(item.entry.name)) {
        quantities.push({ quantity: { amount: num.value, unit: 'pieces' }, start: tokens[i]!.start, end: item.end, packaging: false });
        found = true;
      }
    }
    if (found) i = num.next - 1;
  }
  return { quantities, people };
}

/* ------------------------------------------------------------------ Items */

interface ItemHit {
  entry: ItemEntry;
  start: number;
  end: number;
}
const ITEM_MATCHERS = ITEMS.map((entry) => ({ entry, re: wordsRe(entry.words, 'gu') }));

function findItems(text: string): ItemHit[] {
  const all: ItemHit[] = [];
  for (const { entry, re } of ITEM_MATCHERS) {
    for (const m of text.matchAll(re)) all.push({ entry, start: m.index!, end: m.index! + m[0].length });
  }
  all.sort((a, b) => b.end - b.start - (a.end - a.start));
  const kept: ItemHit[] = [];
  for (const hit of all) {
    if (kept.every((k) => hit.end <= k.start || hit.start >= k.end)) kept.push(hit);
  }
  kept.sort((a, b) => a.start - b.start);
  const seen = new Set<string>();
  return kept.filter((h) => (seen.has(h.entry.name) ? false : seen.add(h.entry.name)));
}

function joinNames(names: string[]): string {
  const text = names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "chicken biryani" stays one dish; "rice, chicken and vegetables" stays a list. */
function nameItems(n: NormalizedText, hits: ItemHit[], language: VoiceParseResult['language']): string {
  const groups: ItemHit[][] = [];
  for (const hit of hits) {
    const last = groups.at(-1);
    const previous = last?.at(-1);
    if (previous && /^\s+$/.test(n.text.slice(previous.end, hit.start))) last!.push(hit);
    else groups.push([hit]);
  }
  return joinNames(
    groups.map((group) => {
      const spoken = n.slice(group[0]!.start, group.at(-1)!.end).toLowerCase();
      if (language === 'en') return spoken;
      if (language === 'roman-ur' && group.length > 1) return spoken;
      return group.map((h) => h.entry.name).join(' ');
    }),
  );
}

/* ------------------------------------------------------------------ Places */

const STOP = `(?=\\s*,?\\s*(?:${words(['before', 'by', 'until', 'till', 'between', 'after', 'around', 'today', 'tonight', 'tomorrow', 'within', 'latest', 'anytime', 'any time', 'please', 'thanks', 'thank you', 'it is', "it's", 'they are', 'the food', 'food is', 'we are', 'i am', 'this morning', 'this evening', 'this afternoon', 'good until', 'safe until', 'expires'])}|(?:from|at|in)\\s+(?:the\\s+next\\s+)?\\d)|[.!?;\\n]|$)`;
const PICKUP_FROM = new RegExp(
  `${LEFT}(?:pick\\s?up|pick it up|pick them up|picked up|collect(?:ion|ed)?|come|available)${RIGHT}[^.!?;]{0,30}?${LEFT}(?:from|at|in|near)\\s+(?!\\d)(.+?)${STOP}`,
  'u',
);
const ADDRESS_IS = new RegExp(
  `${LEFT}(?:address is|pickup address|address|located at|located in|location is|we are at|we are in|i am at|i am in|i'm at|i'm in|we're at|we're in)${RIGHT}\\s*:?\\s*(.+?)${STOP}`,
  'u',
);
const FROM_PLACE = new RegExp(`${LEFT}from\\s+(?!\\d)(.+?)${STOP}`, 'u');
/** "Pickup Korangi warehouse 5 before 4", including Urdu word order where "se" ends the place. */
const PICKUP_DIRECT = new RegExp(
  `${LEFT}(?:pick\\s?up|collect|پک اپ)${RIGHT}\\s*:?\\s+(?!(?:from|at|in|near|is|it|them|by|before|on|and|kar)${RIGHT}|\\d)(.+?)(?:(?=\\s+${words(['ke pass', 'ke paas', 'kay paas', 'se', 'say', 'mein', 'سے', 'میں', 'کے پاس'])})|${STOP})`,
  'u',
);
const SPECIFIC = /\d|(?<!\p{L})(?:house|flat|apartment|shop|plot|street|road|lane|building|tower|plaza|near|opposite|behind|hall|marquee|banquet|lawn|restaurant|hotel|bakery|school|masjid|mosque|office|makan|dukan|gali|مکان|دکان|گلی|سڑک|روڈ|ہال|نزد|قریب|مسجد|پلازہ|عمارت)(?!\p{L})/u;
const RIGHT_OF_AREA = new RegExp(
  `^(?:\\s*,?\\s*(?:(?:block|phase|sector|street|town|plot|house|بلاک|فیز|سیکٹر|گلی)\\s*(?:no\\.?\\s*)?[\\p{L}\\d]{1,4}|karachi|کراچی))+`,
  'u',
);
const LEFT_STOP = new RegExp(
  `.*(?:,|${words(['hai', 'hain', 'aur', 'and', 'from', 'at', 'in', 'near me', 'liye', 'khana', 'dabbe', 'dabbay', 'is', 'are', 'pickup', 'pick up', 'collect', 'mein', 'pata', 'پتہ', 'ہے', 'ہیں', 'اور', 'لیے', 'کھانا', 'ڈبے', 'میں', 'پک اپ'])})\\s*`,
  'su',
);

interface Place {
  address: ParsedField<string>;
  area: ParsedField<string>;
}
function findPlace(n: NormalizedText, places: ParsePlace[]): Place {
  // The area: the longest known name anywhere in the text.
  let area: { slug: string; start: number; end: number } | null = null;
  for (const p of places) {
    for (const m of n.text.matchAll(wordsRe([p.name, p.slug.replace(/-/g, ' '), ...p.aliases], 'gu'))) {
      const length = m[0].length;
      if (!area || length > area.end - area.start) area = { slug: p.slug, start: m.index!, end: m.index! + length };
    }
  }
  const areaField = area ? said(area.slug, n.slice(area.start, area.end)) : empty<string>();

  const build = (start: number, end: number): Place => {
    const spoken = n.slice(start, end);
    const specific = SPECIFIC.test(n.text.slice(start, end));
    return {
      address: said(
        spoken,
        spoken,
        specific,
        specific ? undefined : 'Add the house, shop or building so the volunteer can find you.',
      ),
      area: areaField,
    };
  };

  for (const re of [PICKUP_FROM, ADDRESS_IS]) {
    const m = n.text.match(re);
    if (m?.[1] && m[1].trim().length >= 3) {
      const start = m.index! + m[0].lastIndexOf(m[1]);
      return build(start, start + m[1].length);
    }
  }
  const direct = n.text.match(PICKUP_DIRECT);
  if (area && direct?.[1]) {
    const start = direct.index! + direct[0].lastIndexOf(direct[1]);
    if (area.start >= start && area.end <= start + direct[1].length) return build(start, start + direct[1].length);
  }
  const from = n.text.match(FROM_PLACE);
  if (from?.[1]) {
    const start = from.index! + from[0].lastIndexOf(from[1]);
    const end = start + from[1].length;
    const hasArea = area && area.start >= start && area.end <= end;
    if (hasArea || SPECIFIC.test(from[1])) return build(start, end);
  }
  if (area) {
    const right = n.text.slice(area.end).match(RIGHT_OF_AREA);
    const end = area.end + (right ? right[0].length : 0);
    const [clauseStart] = clauseAt(n.text, area.start, area.end);
    let left = n.text.slice(clauseStart, area.start);
    const stop = left.match(LEFT_STOP);
    if (stop) left = left.slice(stop[0].length);
    if (left.trim().split(/\s+/).length > 8) left = '';
    return build(area.start - left.length, end);
  }
  return { address: empty(), area: areaField };
}

/* ------------------------------------------------------------------ Main */

type Role = 'pickup' | 'prepared' | 'safe';
const CUES: [Role, RegExp][] = [
  ['pickup', wordsRe(PICKUP_CUES, 'gu')],
  ['prepared', wordsRe(PREPARED_CUES, 'gu')],
  ['safe', wordsRe(SAFE_CUES, 'gu')],
];
function nearestCue(text: string, from: number, to: number, hit: TimeHit): Role | null {
  let best: { role: Role; distance: number } | null = null;
  const region = text.slice(from, to);
  for (const [role, re] of CUES) {
    for (const m of region.matchAll(re)) {
      const start = from + m.index!;
      const end = start + m[0].length;
      const distance = end <= hit.start ? hit.start - end : start >= hit.end ? start - hit.end + 6 : 0;
      if (!best || distance < best.distance) best = { role, distance };
    }
  }
  return best?.role ?? null;
}
const DEADLINE_BEFORE = new RegExp(`${words(DEADLINE_WORDS)}(?:\\s+(?:about|around|today|tonight|tomorrow|aaj|kal|\\p{L}+day))?\\s*(?:at\\s*)?$`, 'u');
const DEADLINE_AFTER = new RegExp(`^\\s*(?:${words(['today', 'tonight', 'tomorrow', 'aaj', 'kal'])}\\s*)?${words(['se pehle', 'se pehlay', 'say pehle', 'tak', 'سے پہلے', 'تک'])}`, 'u');

const RULES = new Map(DEFAULT_CATEGORIES.map((c) => [c.slug, c]));

export function detectLanguage(text: string): VoiceParseResult['language'] {
  const letters = text.match(/\p{L}/gu) ?? [];
  const urdu = text.match(/\p{Script=Arabic}/gu) ?? [];
  if (letters.length && urdu.length / letters.length > 0.4) return 'ur';
  const cues = plain(text).match(wordsRe(ROMAN_URDU_CUES, 'gu')) ?? [];
  return cues.length >= 2 ? 'roman-ur' : 'en';
}

export function parseDonationText(input: string, options: ParseOptions = {}): VoiceParseResult {
  const now = options.now ?? new Date();
  const timeZone = options.timeZone ?? 'Asia/Karachi';
  const places = options.places ?? KARACHI_AREAS;
  const n = normalize(input.trim());
  const text = n.text;
  const language = detectLanguage(n.original);

  const times = findTimes(text, now, timeZone);
  const items = findItems(text);
  const { quantities, people } = findQuantities(n, times, items);

  /* Quantity, boxes, servings */
  const main = quantities.find((q) => !q.packaging) ?? quantities[0] ?? null;
  const others = quantities.filter((q) => q !== main && !q.packaging);
  let quantity: ParsedField<Quantity> = empty();
  if (main) {
    quantity = said(
      main.quantity,
      n.slice(main.start, main.end),
      others.length === 0,
      others.length ? `You also mentioned ${others.map((o) => n.slice(o.start, o.end)).join(' and ')}. Post it separately or add it to the description.` : undefined,
    );
  } else if (people.length) {
    const p = people[0]!;
    quantity = said({ amount: p.value, unit: 'meals' as Unit }, n.slice(p.start, p.end), false, 'Taken from the number of people. Change it if you counted boxes.');
  }
  const boxHit = quantities.find((q) => q.quantity.unit === 'boxes') ?? quantities.find((q) => q.packaging);
  const boxes = boxHit ? said(Math.round(boxHit.quantity.amount), n.slice(boxHit.start, boxHit.end)) : empty<number>();
  const servings = people[0] ? said(people[0].value, n.slice(people[0].start, people[0].end)) : empty<number>();

  /* Items and category */
  const cooked = text.match(wordsRe(COOKED_CUES));
  const raw = text.match(wordsRe(RAW_CUES));
  let itemName: ParsedField<string> = empty();
  if (items.length) {
    itemName = said(nameItems(n, items, language), n.slice(items[0]!.start, items.at(-1)!.end));
  } else {
    const units = words(Object.values(UNIT_WORDS).flat());
    const of = text.match(new RegExp(`${units}\\s+of\\s+([\\p{L}][\\p{L}\\s']{2,40}?)(?=\\s+${words(['from', 'for', 'at', 'in', 'available', 'ready', 'that', 'which', 'is', 'are', 'pickup', 'pick', 'before', 'by', 'left', 'cooked', 'prepared'])}|[.,;!?\\n]|$)`, 'u'));
    if (of?.[1]) {
      const start = of.index! + of[0].lastIndexOf(of[1]);
      const spoken = n.slice(start, start + of[1].length);
      itemName = said(joinNames([spoken]), spoken, false);
    }
  }

  const unit = main?.quantity.unit;
  const servedUnits: Unit[] = ['boxes', 'meals', 'pots', 'trays'];
  const dish = items.find((i) => !i.entry.raw);
  let category: ParsedField<string> = empty();
  if (dish) {
    category = said(dish.entry.category, n.slice(dish.start, dish.end));
  } else if (items.length) {
    const first = items[0]!;
    const looksCooked = !raw && (cooked !== null || (unit !== undefined && servedUnits.includes(unit)));
    category = looksCooked
      ? said('cooked-meals', cooked ? n.slice(cooked.index!, cooked.index! + cooked[0].length) : n.slice(first.start, first.end), cooked !== null)
      : said(first.entry.category, n.slice(first.start, first.end), first.entry.category !== 'cooked-meals');
  } else if (cooked) {
    category = said('cooked-meals', n.slice(cooked.index!, cooked.index! + cooked[0].length), false);
  }
  const rules = category.value ? RULES.get(category.value) : undefined;

  /* Condition */
  let condition: ParsedField<Condition> = empty();
  for (const cue of CONDITION_CUES) {
    const m = text.match(wordsRe(cue.words));
    if (!m) continue;
    let value: Condition | null = cue.condition;
    const essentials = rules?.group === 'essentials';
    if (essentials && !['new', 'sealed', 'good_used'].includes(value)) continue;
    if (!essentials && ['new', 'good_used'].includes(value)) continue;
    if (value === 'freshly_prepared') {
      if (category.value === 'fruit-vegetables') value = 'fresh_produce';
      else if (category.value === 'groceries' || category.value === 'dairy-drinks') value = null;
    }
    if (value) {
      condition = said(value, n.slice(m.index!, m.index! + m[0].length));
      break;
    }
  }

  /* Place */
  const place = findPlace(n, places);

  /* Times */
  let preparedAt: ParsedField<string> = empty();
  let safeUntil: ParsedField<string> = empty();
  let pickupStart: ParsedField<string> = empty();
  let pickupBy: ParsedField<string> = empty();
  for (const hit of times) {
    const [cs, ce] = clauseAt(text, hit.start, hit.end);
    const [ss, se] = sentenceAt(text, hit.start);
    const clause = text.slice(cs, ce);
    const sentence = text.slice(ss, se);
    const evidence = n.slice(hit.start, hit.end);
    const deadline = DEADLINE_BEFORE.test(text.slice(Math.max(0, hit.start - 24), hit.start)) || DEADLINE_AFTER.test(text.slice(hit.end, hit.end + 24));
    let role = nearestCue(text, cs, ce, hit) ?? nearestCue(text, ss, hit.start, hit);
    let certain = role !== null;
    if (!role && (deadline || (hit.kind === 'clock' && hit.range))) role = 'pickup';
    if (!role && hit.kind === 'moment' && hit.direction === 'past') role = 'prepared';
    if (!role) continue;
    if (hit.kind === 'moment') {
      if (hit.direction === 'past') role = 'prepared';
      const field = said(hit.date.toISOString(), evidence, certain && !hit.endOfDay);
      if (role === 'prepared' && !preparedAt.value) preparedAt = field;
      if (role === 'safe' && !safeUntil.value) safeUntil = { ...field, confidence: 'stated' };
      if (role === 'pickup' && !pickupBy.value) pickupBy = field;
      continue;
    }
    // "ready for pickup before 7" is a deadline, never a preparation time.
    if (role === 'prepared' && deadline && !/ready\s+(?:by|before)\s*$/.test(text.slice(Math.max(0, hit.start - 14), hit.start))) {
      role = 'pickup';
      certain = false;
    }
    const resolved = resolveClock(hit, clause, sentence, role === 'prepared' ? 'prepared' : 'deadline', now, timeZone);
    const field: ParsedField<string> = resolved.date
      ? said(resolved.date.toISOString(), evidence, resolved.sure && certain, resolved.note)
      : { value: null, evidence, confidence: 'check', ...(resolved.note ? { note: resolved.note } : {}) };
    if (role === 'prepared') {
      if (!preparedAt.value) preparedAt = field;
    } else if (role === 'safe') {
      if (!safeUntil.value) safeUntil = field;
    } else if (hit.range === 'start') {
      pickupStart = field;
    } else if (hit.range === 'end' || deadline) {
      if (!pickupBy.value) pickupBy = field;
    } else if (!pickupStart.value) {
      pickupStart = field;
      if (!pickupBy.value) pickupBy = empty('You gave a start time. Until when can it be collected?');
    }
  }
  if (!preparedAt.value && !preparedAt.note) {
    const sentences = [...text.matchAll(wordsRe(PREPARED_CUES, 'gu'))].map((m) => clauseAt(text, m.index!, m.index! + m[0].length));
    for (const [a, b] of sentences) {
      const vague = vagueTime(text.slice(a, b));
      if (vague) {
        preparedAt = empty(`You said "${vague}". Enter the time it was prepared.`);
        break;
      }
    }
  }

  const draft: DonationDraft = {
    itemName,
    categorySlug: category,
    quantity,
    boxes,
    servings,
    condition,
    preparedAt,
    safeUntil,
    pickupAddress: place.address,
    areaSlug: place.area,
    pickupStart,
    pickupBy,
  };
  return { draft, missing: missingFields(draft), language, source: 'rules', transcript: n.original };
}

/** What the donor still has to fill in before the donation can be posted. */
export function missingFields(draft: DonationDraft): DraftField[] {
  const required: DraftField[] = ['itemName', 'categorySlug', 'quantity', 'condition', 'pickupAddress', 'areaSlug', 'pickupBy'];
  const rules = draft.categorySlug.value ? RULES.get(draft.categorySlug.value) : undefined;
  if (rules?.requiresPreparedAt) required.push('preparedAt');
  if (rules?.requiresExpiry) required.push('safeUntil');
  return required.filter((key) => draft[key].value === null);
}

/** True when the quoted words really appear in the transcript. Used to reject invented AI values. */
export function isGrounded(evidence: string | null | undefined, transcript: string): boolean {
  if (!evidence) return false;
  const squash = (s: string) => plain(s).replace(/[^\p{L}\p{N}:.]+/gu, ' ').replace(/\.(?!\d)/g, ' ').replace(/\s+/g, ' ').trim();
  const needle = squash(evidence);
  return needle.length > 0 && squash(transcript).includes(needle);
}

/** Every number mentioned in a text, written as digits or words, in any supported language. */
export function numbersIn(text: string): Set<number> {
  const tokens = tokenize(plain(text));
  const found = new Set<number>();
  for (let i = 0; i < tokens.length; i++) {
    const num = readNumber(tokens, i);
    if (num) found.add(num.value);
  }
  return found;
}
