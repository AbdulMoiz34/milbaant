import { useEffect, useState } from 'react';

/** What is typed, and the same text once typing pauses. */
export function useSearchText(initial = ''): [string, (text: string) => void, string] {
  const [text, setText] = useState(initial);
  const [settled, setSettled] = useState(initial);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  return [text, setText, settled];
}

/** Address parameters without the filters that are not set. */
export const withoutEmpty = (values: Record<string, string>) => Object.fromEntries(Object.entries(values).filter(([, v]) => v));
