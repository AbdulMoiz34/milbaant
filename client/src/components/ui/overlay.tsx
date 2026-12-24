import { X } from 'lucide-react';
import { AlertDialog as RadixAlert, Dialog as RadixDialog, DropdownMenu as RadixMenu, Popover as RadixPopover } from 'radix-ui';
import { useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Button, type ButtonProps } from './button';
import { Field, Textarea } from './form';

const backdrop = 'fixed inset-0 z-50 bg-brand-950/55 animate-[fade-in_.15s_ease-out]';

interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}
/** A sheet from the bottom on phones, a centred dialog on larger screens. */
export function Dialog({ open, onOpenChange, title, description, children, footer, wide }: DialogProps) {
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className={backdrop} />
        <RadixDialog.Content
          className={cn(
            'fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] animate-[sheet-in_.2s_ease-out] flex-col rounded-t-xl bg-surface shadow-pop focus:outline-none',
            'sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:max-h-[86dvh] sm:w-[calc(100vw-3rem)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:animate-[fade-in_.15s_ease-out] sm:rounded-xl',
            wide ? 'sm:max-w-3xl' : 'sm:max-w-lg',
          )}
          {...(description ? {} : { 'aria-describedby': undefined })}
        >
          <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
            <div>
              <RadixDialog.Title className="font-display text-xl">{title}</RadixDialog.Title>
              {description && <RadixDialog.Description className="mt-1 text-sm text-ink-500">{description}</RadixDialog.Description>}
            </div>
            <RadixDialog.Close className="-mt-1 -mr-2 grid size-11 shrink-0 place-items-center rounded-md text-ink-500 hover:bg-sunken" aria-label="Close">
              <X className="size-5" aria-hidden />
            </RadixDialog.Close>
          </div>
          <div className="overflow-y-auto px-5 py-5">{children}</div>
          {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{footer}</div>}
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}

interface ConfirmProps {
  trigger: ReactNode;
  title: string;
  description: ReactNode;
  action: string;
  variant?: ButtonProps['variant'];
  /** Asks for a reason and passes it on. */
  reason?: { label: string; placeholder?: string; optional?: boolean };
  onConfirm: (reason: string) => Promise<unknown>;
  cancelLabel?: string;
}
/** Asks before anything that affects other people or cannot be undone. */
export function ConfirmButton({ trigger, title, description, action, variant = 'primary', reason, onConfirm, cancelLabel = 'Go back' }: ConfirmProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState<string>();
  const run = async () => {
    if (reason && !reason.optional && text.trim().length < 3) {
      setError('Write a short reason');
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      await onConfirm(text.trim());
      setOpen(false);
      setText('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <RadixAlert.Root open={open} onOpenChange={(o) => !busy && setOpen(o)}>
      <RadixAlert.Trigger asChild>{trigger}</RadixAlert.Trigger>
      <RadixAlert.Portal>
        <RadixAlert.Overlay className={backdrop} />
        <RadixAlert.Content className="fixed inset-x-3 bottom-3 z-50 grid animate-[sheet-in_.2s_ease-out] gap-4 rounded-xl bg-surface p-5 shadow-pop focus:outline-none sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:w-full sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:animate-[fade-in_.15s_ease-out] sm:p-6">
          <div>
            <RadixAlert.Title className="font-display text-xl">{title}</RadixAlert.Title>
            <RadixAlert.Description asChild>
              <div className="mt-1.5 text-ink-700">{description}</div>
            </RadixAlert.Description>
          </div>
          {reason ? (
            <Field label={reason.label} error={error} {...(reason.optional ? { optional: true } : {})}>
              <Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={reason.placeholder} maxLength={300} rows={2} />
            </Field>
          ) : (
            error && (
              <p role="alert" className="text-sm font-medium text-danger-700">
                {error}
              </p>
            )
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <RadixAlert.Cancel asChild>
              <Button variant="secondary" disabled={busy}>
                {cancelLabel}
              </Button>
            </RadixAlert.Cancel>
            <Button variant={variant} loading={busy} onClick={() => void run()}>
              {action}
            </Button>
          </div>
        </RadixAlert.Content>
      </RadixAlert.Portal>
    </RadixAlert.Root>
  );
}

export function Menu({ trigger, children, label }: { trigger: ReactNode; children: ReactNode; label: string }) {
  return (
    <RadixMenu.Root modal={false}>
      <RadixMenu.Trigger asChild>{trigger}</RadixMenu.Trigger>
      <RadixMenu.Portal>
        <RadixMenu.Content aria-label={label} align="end" sideOffset={6} className="z-50 min-w-56 animate-[fade-in_.12s_ease-out] rounded-lg border border-line bg-surface p-1.5 shadow-pop">
          {children}
        </RadixMenu.Content>
      </RadixMenu.Portal>
    </RadixMenu.Root>
  );
}
export function MenuItem({ children, onSelect, asChild, danger }: { children: ReactNode; onSelect?: () => void; asChild?: boolean; danger?: boolean }) {
  return (
    <RadixMenu.Item
      {...(asChild ? { asChild: true } : {})}
      {...(onSelect ? { onSelect } : {})}
      className={cn(
        'flex min-h-10 cursor-pointer items-center gap-2.5 rounded-sm px-2.5 text-sm font-medium outline-none data-highlighted:bg-sunken [&_svg]:size-4.5 [&_svg]:text-ink-500',
        danger && 'text-danger-700 [&_svg]:text-danger-600',
      )}
    >
      {children}
    </RadixMenu.Item>
  );
}
export const MenuSeparator = () => <RadixMenu.Separator className="my-1.5 h-px bg-line" />;

export function Popover({ trigger, children, label, open, onOpenChange }: { trigger: ReactNode; children: ReactNode; label: string; open?: boolean; onOpenChange?: (o: boolean) => void }) {
  return (
    <RadixPopover.Root {...(open === undefined ? {} : { open })} {...(onOpenChange ? { onOpenChange } : {})}>
      <RadixPopover.Trigger asChild>{trigger}</RadixPopover.Trigger>
      <RadixPopover.Portal>
        <RadixPopover.Content
          aria-label={label}
          align="end"
          sideOffset={8}
          collisionPadding={12}
          className="z-50 w-[min(24rem,calc(100vw-1.5rem))] animate-[fade-in_.12s_ease-out] overflow-hidden rounded-lg border border-line bg-surface shadow-pop focus:outline-none"
        >
          {children}
        </RadixPopover.Content>
      </RadixPopover.Portal>
    </RadixPopover.Root>
  );
}
