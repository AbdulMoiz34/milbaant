import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { CircleCheck } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useParams, useSearchParams } from 'react-router';
import { acceptInviteSchema, loginSchema, setPasswordSchema, type LoginInput } from '@milbaant/shared';
import { Button } from '@/components/ui/button';
import { DemoTag, ErrorState, Notice, QueryView } from '@/components/ui/display';
import { Field, FieldError, Input } from '@/components/ui/form';
import { useMeta } from '@/features/meta';
import { useAcceptInvite, useLogin } from '@/features/session';
import { api, errorMessage } from '@/lib/api';
import { applyServerErrors } from '@/lib/form';
import { AuthFrame } from './auth-frame';

const DEMO_PASSWORD = 'Demo1234';
const DEMO_ACCOUNTS = [
  { role: 'Donor', email: 'donor@demo.test' },
  { role: 'NGO', email: 'ngo@demo.test' },
  { role: 'Volunteer', email: 'volunteer@demo.test' },
  { role: 'Beneficiary', email: 'beneficiary@demo.test' },
  { role: 'Super admin', email: 'admin@demo.test' },
];

export function LoginPage() {
  const [params] = useSearchParams();
  const meta = useMeta();
  const login = useLogin(params.get('next'));
  const { register, handleSubmit, formState, setError, setValue } = useForm<LoginInput>({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } });
  const [message, setMessage] = useState<string | null>(null);
  const submit = async (values: LoginInput) => {
    setMessage(null);
    await login.mutateAsync(values).catch((e: unknown) => setMessage(applyServerErrors(e, setError, ['email', 'password'])));
  };
  const signInAs = (email: string) => {
    setValue('email', email);
    setValue('password', DEMO_PASSWORD);
    void submit({ email, password: DEMO_PASSWORD });
  };
  return (
    <AuthFrame
      title="Sign in"
      lead={
        <>
          New here?{' '}
          <Link to="/register" className="font-semibold text-brand-800 underline underline-offset-4">
            Create an account
          </Link>
        </>
      }
    >
      {params.get('reset') === 'done' && (
        <div className="mb-5">
          <Notice tone="good" icon={CircleCheck} title="Your password is changed">
            Sign in with the new one.
          </Notice>
        </div>
      )}
      <form noValidate onSubmit={(e) => void handleSubmit(submit)(e)} className="grid gap-5">
        <Field label="Email" error={formState.errors.email?.message}>
          <Input type="email" autoComplete="username" {...register('email')} />
        </Field>
        <Field label="Password" error={formState.errors.password?.message}>
          <Input type="password" autoComplete="current-password" {...register('password')} />
        </Field>
        {message && <FieldError>{message}</FieldError>}
        <Button type="submit" size="lg" loading={login.isPending}>
          Sign in
        </Button>
        <p className="text-sm text-ink-500">Forgot your password? A platform admin can send you a one-time link to set a new one.</p>
      </form>

      {meta.data?.demoMode && (
        <section aria-labelledby="demo-title" className="mt-9 rounded-lg border border-dashed border-accent-600 bg-accent-50 p-5">
          <div className="flex items-center gap-2">
            <h2 id="demo-title" className="font-bold">
              Try a sample account
            </h2>
            <DemoTag />
          </div>
          <p className="mt-1 text-sm text-ink-700">
            One tap signs you in. All of them use the password <strong>{DEMO_PASSWORD}</strong>.
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {DEMO_ACCOUNTS.map((a) => (
              <button key={a.email} type="button" disabled={login.isPending} onClick={() => signInAs(a.email)} className="min-h-12 rounded-md border border-line-strong bg-surface px-3 py-1.5 text-left leading-tight hover:border-ink-400 disabled:opacity-60">
                <span className="block font-semibold">{a.role}</span>
                <span className="block text-xs text-ink-500">{a.email}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </AuthFrame>
  );
}

/** A colleague opens the link an NGO owner shared with them. */
export function JoinTeamPage() {
  const { token = '' } = useParams();
  const invite = useQuery({ queryKey: ['invite', token], queryFn: () => api.get<{ email: string; ngoName: string }>(`/auth/invites/${token}`), retry: false });
  const accept = useAcceptInvite(token);
  const { register, handleSubmit, formState, setError } = useForm({ resolver: zodResolver(acceptInviteSchema), defaultValues: { name: '', phone: '', password: '' } });
  const [message, setMessage] = useState<string | null>(null);
  return (
    <AuthFrame title="Join your team" lead={invite.data ? `${invite.data.ngoName} invited you. Your sign-in email will be ${invite.data.email}.` : undefined}>
      <QueryView query={invite}>
        {() => (
          <form
            noValidate
            onSubmit={(e) => void handleSubmit((v) => accept.mutateAsync(v).then(() => undefined, (err: unknown) => setMessage(applyServerErrors(err, setError, ['name', 'phone', 'password']))))(e)}
            className="grid gap-5"
          >
            <Field label="Full name" error={formState.errors.name?.message}>
              <Input autoComplete="name" {...register('name')} />
            </Field>
            <Field label="Phone" error={formState.errors.phone?.message}>
              <Input type="tel" autoComplete="tel" {...register('phone')} />
            </Field>
            <Field label="Choose a password" hint="At least 8 characters, with a letter and a number" error={formState.errors.password?.message}>
              <Input type="password" autoComplete="new-password" {...register('password')} />
            </Field>
            {message && <FieldError>{message}</FieldError>}
            <Button type="submit" size="lg" loading={accept.isPending}>
              Join the team
            </Button>
          </form>
        )}
      </QueryView>
    </AuthFrame>
  );
}

export function ResetPasswordPage() {
  const { token = '' } = useParams();
  const { register, handleSubmit, formState } = useForm({ resolver: zodResolver(setPasswordSchema), defaultValues: { password: '' } });
  const [error, setFailure] = useState<unknown>(null);
  return (
    <AuthFrame title="Set a new password">
      {error ? (
        <ErrorState error={new Error(errorMessage(error))} />
      ) : (
        <form
          noValidate
          onSubmit={(e) => void handleSubmit((v) => api.post(`/auth/reset/${token}`, v).then(() => window.location.assign('/login?reset=done'), setFailure))(e)}
          className="grid gap-5"
        >
          <Field label="New password" hint="At least 8 characters, with a letter and a number" error={formState.errors.password?.message}>
            <Input type="password" autoComplete="new-password" {...register('password')} />
          </Field>
          <Button type="submit" size="lg" loading={formState.isSubmitting}>
            Save new password
          </Button>
        </form>
      )}
    </AuthFrame>
  );
}
