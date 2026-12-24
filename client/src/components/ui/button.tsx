import { LoaderCircle } from 'lucide-react';
import { Slot } from 'radix-ui';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';

type Variant = 'primary' | 'accent' | 'secondary' | 'quiet' | 'danger' | 'inverse';
type Size = 'sm' | 'md' | 'lg';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-brand-800 text-white hover:bg-brand-900 active:bg-brand-950',
  accent: 'bg-accent-500 text-brand-950 hover:bg-[#ee8a34] active:bg-[#d06b13]',
  secondary: 'border border-line-strong bg-surface text-ink-900 hover:border-ink-400 hover:bg-paper active:bg-sunken',
  quiet: 'text-brand-800 hover:bg-brand-50 active:bg-brand-100',
  danger: 'border border-danger-200 bg-surface text-danger-700 hover:bg-danger-50 active:bg-danger-100',
  inverse: 'border border-white/35 text-white hover:bg-white/10 active:bg-white/15',
};
const SIZES: Record<Size, string> = {
  sm: 'min-h-9 gap-1.5 px-3 text-sm',
  md: 'min-h-11 gap-2 px-4 text-base',
  lg: 'min-h-13 gap-2.5 px-6 text-lg',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  icon?: ReactNode;
  /** Renders the child element (for example a link) with button styling. */
  asChild?: boolean;
  block?: boolean;
}

export function Button({ variant = 'primary', size = 'md', loading, icon, asChild, block, className, children, disabled, type = 'button', ...rest }: ButtonProps) {
  const classes = cn(
    'inline-flex shrink-0 items-center justify-center rounded-md text-center font-semibold transition-colors select-none disabled:opacity-55 [&_svg]:size-[1.15em] [&_svg]:shrink-0',
    VARIANTS[variant],
    SIZES[size],
    block && 'w-full',
    className,
  );
  if (asChild) {
    return (
      <Slot.Root className={classes} {...rest}>
        {children}
      </Slot.Root>
    );
  }
  return (
    <button type={type} className={classes} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading ? <LoaderCircle className="animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  );
}

export function IconButton({ label, className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn('relative inline-grid size-11 shrink-0 place-items-center rounded-md text-ink-700 transition-colors hover:bg-sunken disabled:opacity-50 [&_svg]:size-5', className)}
      {...rest}
    >
      {children}
    </button>
  );
}
