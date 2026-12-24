import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';

/** Shows a link with a copy button. The text stays selectable in case the clipboard is blocked. */
export function CopyLink({ url }: { url: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'blocked'>('idle');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setState('copied');
    } catch {
      setState('blocked');
    }
    setTimeout(() => setState('idle'), 3000);
  };
  return (
    <div className="grid gap-1.5">
      <div className="flex items-center gap-2 rounded-md border border-line-strong bg-paper py-1 pr-1 pl-3">
        <span className="min-w-0 flex-1 truncate text-sm font-medium select-all">{url}</span>
        <Button size="sm" variant="secondary" icon={state === 'copied' ? <Check aria-hidden /> : <Copy aria-hidden />} onClick={() => void copy()}>
          {state === 'copied' ? 'Copied' : 'Copy link'}
        </Button>
      </div>
      {state === 'blocked' && <p className="text-sm text-ink-700">Copying is blocked here. Select the link and copy it yourself.</p>}
    </div>
  );
}
