import { useCallback, useEffect, useRef, useState } from 'react';

/** The parts of the browser speech API used here. TypeScript does not ship them for every browser. */
interface SpeechResult {
  isFinal: boolean;
  0: { transcript: string };
}
interface Recognizer {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<SpeechResult> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognizerClass = new () => Recognizer;
const recognizerClass = (): RecognizerClass | null => {
  const w = window as unknown as { SpeechRecognition?: RecognizerClass; webkitSpeechRecognition?: RecognizerClass };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

export type SpeechLanguage = 'en-PK' | 'ur-PK';
export const SPEECH_LANGUAGES: { value: SpeechLanguage; label: string }[] = [
  { value: 'en-PK', label: 'English' },
  { value: 'ur-PK', label: 'اردو' },
];

const MESSAGES: Record<string, string> = {
  'not-allowed': 'The microphone is blocked. Allow it in your browser settings, or type instead.',
  'service-not-allowed': 'Voice input is switched off on this device. Type instead.',
  'audio-capture': 'No microphone was found. Type instead.',
  'no-speech': 'We did not hear anything. Tap the microphone and try again.',
  network: 'Voice input needs an internet connection. Try again, or type instead.',
  'language-not-supported': 'This browser cannot listen in this language. Try the other language, or type instead.',
};

function join(results: ArrayLike<SpeechResult>): { final: string; interim: string } {
  const finals: string[] = [];
  let interim = '';
  for (const r of Array.from(results)) {
    const text = r[0].transcript.trim();
    if (!text) continue;
    if (!r.isFinal) {
      interim += ` ${text}`;
      continue;
    }
    // Some Android versions send the whole sentence again each time it grows.
    const last = finals.at(-1);
    if (last && text.toLowerCase().startsWith(last.toLowerCase())) finals[finals.length - 1] = text;
    else finals.push(text);
  }
  return { final: finals.join(' '), interim: interim.trim() };
}

/** Speech to text in the browser. Reports clearly when it is unavailable so typing can take over. */
export function useSpeech(language: SpeechLanguage, onFinished: (transcript: string) => void) {
  const [supported] = useState(() => recognizerClass() !== null);
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [interim, setInterim] = useState('');
  const [error, setError] = useState<string | null>(null);
  const active = useRef<Recognizer | null>(null);
  const wanted = useRef(false);
  const finished = useRef(onFinished);
  useEffect(() => {
    finished.current = onFinished;
  });

  const stop = useCallback(() => {
    wanted.current = false;
    active.current?.stop();
  }, []);

  const start = useCallback(() => {
    const Class = recognizerClass();
    if (!Class || wanted.current) return;
    setError(null);
    setTranscript('');
    setInterim('');
    wanted.current = true;
    setListening(true);
    let heard = '';
    let silent = 0;

    const listen = (lang: string) => {
      const r = new Class();
      active.current = r;
      r.lang = lang;
      r.interimResults = true;
      // Phones stop after each sentence, so listening is restarted until the person taps stop.
      r.continuous = !/android|iphone|ipad/i.test(navigator.userAgent);
      let current = '';
      let fallback: string | null = null;
      r.onresult = (e) => {
        const { final, interim: open } = join(e.results);
        current = final;
        silent = 0;
        setTranscript([heard, final].filter(Boolean).join(' '));
        setInterim(open);
      };
      r.onerror = (e) => {
        if (e.error === 'aborted') return;
        if (e.error === 'language-not-supported' && lang === 'en-PK') {
          fallback = 'en-US';
          return;
        }
        if (e.error === 'no-speech' && (heard || current)) return;
        wanted.current = false;
        setError(MESSAGES[e.error] ?? 'Voice input stopped. Try again, or type instead.');
      };
      r.onend = () => {
        heard = [heard, current].filter(Boolean).join(' ');
        silent++;
        if (wanted.current && silent < 3) {
          try {
            listen(fallback ?? lang);
            return;
          } catch {
            // The browser refused to restart: finish with what was heard.
          }
        }
        wanted.current = false;
        active.current = null;
        setListening(false);
        setInterim('');
        if (heard) finished.current(heard);
      };
      r.start();
    };
    try {
      listen(language);
    } catch {
      wanted.current = false;
      setListening(false);
      setError('Voice input could not start. Type instead.');
    }
  }, [language]);

  useEffect(
    () => () => {
      wanted.current = false;
      if (active.current) {
        active.current.onend = null;
        active.current.abort();
      }
    },
    [],
  );

  return { supported, listening, transcript, interim, error, start, stop };
}
