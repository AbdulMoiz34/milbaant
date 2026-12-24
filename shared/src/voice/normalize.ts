/**
 * Lower-cases text, converts Urdu digits and letter variants, and keeps a map back to
 * the original so every extracted value can show the exact words it came from.
 */
export interface NormalizedText {
  text: string;
  original: string;
  /** Words as spoken between two normalized positions. */
  slice(start: number, end: number): string;
}

const CHARS: Record<string, string> = {
  'ي': 'ی', 'ى': 'ی', 'ك': 'ک', 'ه': 'ہ', 'ة': 'ہ', 'ۃ': 'ہ', 'ۂ': 'ہ', 'أ': 'ا', 'إ': 'ا', 'ٱ': 'ا',
  '،': ',', '؛': ';', '۔': '.', '؟': '?', '’': "'", '‘': "'", '“': '"', '”': '"',
  '-': ' ', '–': ' ', '—': ' ', '\u200c': ' ', '\u00a0': ' ', '\t': ' ',
};
const DROP = /[\u064B-\u0655\u0670\u200B\u200D-\u200F\u061C]/;

export function normalize(input: string): NormalizedText {
  const original = input.normalize('NFC');
  const map: number[] = [];
  let text = '';
  for (let i = 0; i < original.length; i++) {
    const raw = original[i]!;
    if (DROP.test(raw)) continue;
    const code = raw.charCodeAt(0);
    let ch = CHARS[raw] ?? raw.toLowerCase();
    if (code >= 0x06f0 && code <= 0x06f9) ch = String(code - 0x06f0);
    if (code >= 0x0660 && code <= 0x0669) ch = String(code - 0x0660);
    // "7 p.m." becomes "7 pm" so the dots do not look like sentence ends.
    if (ch === '.') {
      const before = text.slice(-3);
      if (/(^|[\s\d])[ap]$/.test(before) && /^\.\s?m\b/i.test(original.slice(i, i + 4))) continue;
      if (/[\s\d][ap]m$/.test(text.slice(-3)) && /^\.\s*[a-z]?/.test(original.slice(i)) && /[ap]\.\s?m$/i.test(original.slice(0, i))) {
        continue;
      }
    }
    for (const c of ch) {
      text += c;
      map.push(i);
    }
  }
  return {
    text,
    original,
    slice(start, end) {
      if (end <= start || start >= map.length) return '';
      return original
        .slice(map[start]!, map[Math.min(end, map.length) - 1]! + 1)
        .replace(/^[\s,.;:]+|[\s,.;:]+$/g, '');
    },
  };
}

export const plain = (s: string) => normalize(s).text.trim();

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const LEFT = '(?<![\\p{L}\\p{N}])';
export const RIGHT = '(?![\\p{L}\\p{N}])';

/** Whole-word matcher that also works for Urdu script. */
export function words(list: readonly string[]): string {
  const sorted = [...new Set(list.map(plain))].sort((a, b) => b.length - a.length);
  return `${LEFT}(?:${sorted.map((w) => escape(w).replace(/\s+/g, '\\s+')).join('|')})${RIGHT}`;
}
export const wordsRe = (list: readonly string[], flags = 'u') => new RegExp(words(list), flags);
