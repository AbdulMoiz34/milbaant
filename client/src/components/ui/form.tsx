import { ChevronDown, CircleAlert } from 'lucide-react';
import { Switch as RadixSwitch } from 'radix-ui';
import { createContext, use, useId, type ComponentProps, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface FieldContextValue {
  id: string;
  describedBy: string | undefined;
  invalid: boolean;
}
const FieldContext = createContext<FieldContextValue | null>(null);

interface FieldProps {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | undefined;
  optional?: boolean;
  className?: string;
  children: ReactNode;
  /** Shown on the same line as the label, for example a small action. */
  aside?: ReactNode;
}
/** Label, hint and error message, connected to the control inside for screen readers. */
export function Field({ label, hint, error, optional, className, children, aside }: FieldProps) {
  const id = useId();
  const describedBy = [hint ? `${id}-hint` : '', error ? `${id}-error` : ''].filter(Boolean).join(' ') || undefined;
  return (
    <FieldContext value={{ id, describedBy, invalid: Boolean(error) }}>
      <div className={cn('grid content-start gap-1.5', className)}>
        <div className="flex items-baseline justify-between gap-3">
          <label htmlFor={id} className="text-sm font-semibold text-ink-900">
            {label}
            {optional && <span className="font-normal text-ink-500"> (optional)</span>}
          </label>
          {aside}
        </div>
        {hint && (
          <p id={`${id}-hint`} className="-mt-1 text-sm text-ink-500">
            {hint}
          </p>
        )}
        {children}
        {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
      </div>
    </FieldContext>
  );
}
export function FieldError({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} role="alert" className="flex items-start gap-1.5 text-sm font-medium text-danger-700">
      <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>{children}</span>
    </p>
  );
}

const control =
  'w-full rounded-md border border-line-strong bg-surface px-3 text-ink-900 transition-colors placeholder:text-ink-400 hover:border-ink-400 focus-visible:border-brand-700 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-brand-500 disabled:bg-sunken disabled:text-ink-500 aria-invalid:border-danger-600';

function useFieldProps() {
  const field = use(FieldContext);
  return field ? { id: field.id, 'aria-describedby': field.describedBy, 'aria-invalid': field.invalid || undefined } : {};
}

export function Input({ className, ...rest }: ComponentProps<'input'>) {
  return <input {...useFieldProps()} className={cn(control, 'h-11', className)} {...rest} />;
}
export function Textarea({ className, rows = 3, ...rest }: ComponentProps<'textarea'>) {
  return <textarea {...useFieldProps()} rows={rows} className={cn(control, 'min-h-20 py-2.5', className)} {...rest} />;
}
export function Select({ className, children, ...rest }: ComponentProps<'select'>) {
  return (
    <div className={cn('relative', className)}>
      <select {...useFieldProps()} className={cn(control, 'h-11 appearance-none pr-9')} {...rest}>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-ink-500" aria-hidden />
    </div>
  );
}

interface SwitchRowProps {
  label: string;
  hint?: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}
export function SwitchRow({ label, hint, checked, onChange, disabled }: SwitchRowProps) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-6">
      <div>
        <label htmlFor={id} className="font-semibold">
          {label}
        </label>
        {hint && <p className="mt-0.5 text-sm text-ink-500">{hint}</p>}
      </div>
      <RadixSwitch.Root
        id={id}
        checked={checked}
        onCheckedChange={onChange}
        disabled={disabled}
        className="relative mt-0.5 h-7 w-12 shrink-0 rounded-full bg-steel-300 transition-colors disabled:opacity-50 data-[state=checked]:bg-brand-600"
      >
        <RadixSwitch.Thumb className="block size-5.5 translate-x-[3px] rounded-full bg-white shadow-sm transition-transform data-[state=checked]:translate-x-[23px]" />
      </RadixSwitch.Root>
    </div>
  );
}

interface ChoiceProps<T extends string> {
  legend: ReactNode;
  value: T | null | undefined;
  options: { value: T; label: ReactNode; hint?: ReactNode; icon?: ReactNode }[];
  onChange: (value: T) => void;
  error?: string | undefined;
  hideLegend?: boolean;
  columns?: string;
  className?: string;
}
/** Large tappable choices backed by real radio buttons. */
export function ChoiceGroup<T extends string>({ legend, value, options, onChange, error, hideLegend, columns = 'sm:grid-cols-2', className }: ChoiceProps<T>) {
  const name = useId();
  return (
    <fieldset className={cn('grid gap-2', className)}>
      <legend className={cn('mb-1.5 text-sm font-semibold', hideLegend && 'sr-only')}>{legend}</legend>
      <div className={cn('grid gap-2', columns)}>
        {options.map((o) => (
          <label
            key={o.value}
            className="flex min-h-11 items-center gap-3 rounded-md border border-line-strong bg-surface px-3 py-2 transition-colors hover:border-ink-400 has-checked:border-brand-700 has-checked:bg-brand-50 has-checked:ring-1 has-checked:ring-brand-700 has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent-500"
          >
            <input type="radio" name={name} className="sr-only" checked={value === o.value} onChange={() => onChange(o.value)} />
            {o.icon && <span className="text-brand-700 [&_svg]:size-5">{o.icon}</span>}
            <span>
              <span className="block font-semibold">{o.label}</span>
              {o.hint && <span className="block text-sm text-ink-500">{o.hint}</span>}
            </span>
          </label>
        ))}
      </div>
      {error && <FieldError>{error}</FieldError>}
    </fieldset>
  );
}

interface CheckListProps {
  legend: ReactNode;
  hint?: ReactNode;
  options: { id: string; name: string }[];
  value: string[];
  onChange: (value: string[]) => void;
  error?: string | undefined;
}
export function CheckList({ legend, hint, options, value, onChange, error }: CheckListProps) {
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);
  return (
    <fieldset className="grid gap-1.5">
      <legend className="text-sm font-semibold">{legend}</legend>
      {hint && <p className="text-sm text-ink-500">{hint}</p>}
      <div className="flex flex-wrap gap-2 pt-1">
        {options.map((o) => (
          <label
            key={o.id}
            className="inline-flex min-h-10 items-center rounded-md border border-line-strong bg-surface px-3 text-sm font-medium transition-colors hover:border-ink-400 has-checked:border-brand-700 has-checked:bg-brand-800 has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent-500"
          >
            <input type="checkbox" className="sr-only" checked={value.includes(o.id)} onChange={() => toggle(o.id)} />
            {o.name}
          </label>
        ))}
      </div>
      {error && <FieldError>{error}</FieldError>}
    </fieldset>
  );
}

interface SegmentedProps<T extends string> {
  label: string;
  value: T;
  options: { value: T; label: ReactNode; count?: number | undefined }[];
  onChange: (value: T) => void;
  className?: string;
}
/** A compact switch between views of the same list. */
export function Segmented<T extends string>({ label, value, options, onChange, className }: SegmentedProps<T>) {
  return (
    <div role="group" aria-label={label} className={cn('flex max-w-full gap-1 overflow-x-auto rounded-md bg-sunken p-1', className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-sm px-3 text-sm font-semibold whitespace-nowrap text-ink-700 transition-colors hover:text-ink-900 aria-pressed:bg-surface aria-pressed:text-brand-800 aria-pressed:shadow-sm"
        >
          {o.label}
          {o.count !== undefined && <span className="font-figure text-xs text-ink-500">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}
