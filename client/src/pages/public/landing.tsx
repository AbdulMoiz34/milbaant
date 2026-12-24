import { BadgeCheck, Camera, Clock, FileClock, Lock, MapPinOff, Mic, Square } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { BRAND, parseDonationText, type PublicImpact } from '@milbaant/shared';
import { DraftSummary } from '@/components/domain/draft-summary';
import { ClothBorder, HeroTiffin } from '@/components/domain/hero-tiffin';
import { PublicFooter, PublicHeader } from '@/components/layout/public-layout';
import { Button } from '@/components/ui/button';
import { DemoTag, Skeleton } from '@/components/ui/display';
import { useImpact } from '@/features/meta';
import { useSpeech } from '@/features/speech';
import { cn } from '@/lib/cn';

export function LandingPage() {
  return (
    <>
      <title>{`${BRAND.name}: ${BRAND.tagline.toLowerCase()}`}</title>
      <div className="bg-brand-900 text-white">
        <PublicHeader inverse />
        <section className="mx-auto grid max-w-6xl gap-x-10 gap-y-12 px-4 pt-8 pb-10 sm:px-6 md:pt-12 lg:grid-cols-[1.12fr_1fr] lg:px-8 lg:pb-6">
          <div className="self-center">
            <h1 className="font-display text-[2.6rem] leading-[1.04] text-balance sm:text-5xl lg:text-[4.1rem] lg:leading-[1.02]">You have extra food. Someone nearby needs it tonight.</h1>
            <p className="mt-5 max-w-[34rem] text-lg text-white/90">
              Post it in under a minute, even by voice. A verified NGO finds the household, a volunteer collects it, and you see when it arrives.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild variant="accent" size="lg">
                <Link to="/register?role=donor">Donate food</Link>
              </Button>
              <Button asChild variant="inverse" size="lg">
                <Link to="/register?role=beneficiary">Ask for help</Link>
              </Button>
            </div>
            <p className="mt-6 text-sm text-white/80">
              Running an NGO, or have a motorbike and an hour?{' '}
              <Link to="/register?role=ngo" className="font-semibold text-white underline underline-offset-4">
                Register your NGO
              </Link>{' '}
              or{' '}
              <Link to="/register?role=volunteer" className="font-semibold text-white underline underline-offset-4">
                volunteer
              </Link>
              .
            </p>
          </div>
          <HeroTiffin />
        </section>
        <ClothBorder />
      </div>

      <main>
        <VoiceSection />
        <HowSection />
        <RolesSection />
        <ImpactSection />
        <TrustSection />
        <section className="bg-accent-500 text-brand-950">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6 px-4 py-12 sm:px-6 lg:px-8">
            <div>
              <h2 className="font-display text-3xl">Food left over today?</h2>
              <p className="mt-1 text-lg">Tell us what you have. It takes about as long as a phone call.</p>
            </div>
            <Button asChild size="lg">
              <Link to="/register?role=donor">Donate food</Link>
            </Button>
          </div>
        </section>
      </main>
      <PublicFooter />
    </>
  );
}

function Section({ id, title, lead, children, className }: { id?: string; title: string; lead?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section id={id} className={cn('scroll-mt-4', className)}>
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        <div className="max-w-2xl">
          <h2 className="font-display text-3xl text-balance text-brand-900 lg:text-4xl">{title}</h2>
          {lead && <p className="mt-3 text-lg text-ink-700">{lead}</p>}
        </div>
        <div className="mt-9">{children}</div>
      </div>
    </section>
  );
}

const EXAMPLES = [
  { label: 'English', text: 'I have 15 food boxes available. Rice, chicken and vegetables. They are freshly prepared. Pickup from Gulshan-e-Iqbal Karachi before 11 PM.' },
  { label: 'اردو', text: 'میرے پاس چکن بریانی کے پندرہ ڈبے ہیں۔ کھانا تازہ ہے۔ گلشن اقبال سے رات گیارہ بجے سے پہلے لے جائیں۔' },
  { label: 'Roman Urdu', text: 'Mere paas 20 packet biryani hain, taza khana hai, Nazimabad se raat 11 baje tak utha lein' },
];

/** The real parser, running in the visitor's browser. Nothing typed here is sent anywhere. */
function VoiceSection() {
  const [text, setText] = useState(EXAMPLES[0]!.text);
  const [lang, setLang] = useState<'en-PK' | 'ur-PK'>('en-PK');
  const speech = useSpeech(lang, setText);
  const shown = speech.listening ? [speech.transcript, speech.interim].filter(Boolean).join(' ') : text;
  const result = useMemo(() => parseDonationText(shown || ' ', { timeZone: BRAND.timeZone }), [shown]);
  const isUrdu = result.language === 'ur';
  return (
    <Section title="Say it the way you would on the phone" lead="Speak or type in English, Urdu or Roman Urdu. The app fills in the form, and you check it before anything is posted.">
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_1.05fr]">
        <div className="grid gap-4">
          <div className="rounded-xl border border-line-strong bg-surface p-2 focus-within:border-brand-700">
            <label htmlFor="try-voice" className="sr-only">
              What do you have to donate?
            </label>
            <textarea
              id="try-voice"
              value={shown}
              readOnly={speech.listening}
              onChange={(e) => setText(e.target.value)}
              rows={5}
              dir="auto"
              maxLength={600}
              className={cn('block w-full resize-none rounded-lg bg-transparent px-3 py-2 text-lg outline-none', isUrdu && 'urdu')}
            />
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-1 pt-2">
              {speech.supported ? (
                <>
                  <Button variant={speech.listening ? 'accent' : 'primary'} onClick={speech.listening ? speech.stop : speech.start} icon={speech.listening ? <Square aria-hidden /> : <Mic aria-hidden />}>
                    {speech.listening ? 'Stop' : 'Try speaking'}
                  </Button>
                  <button type="button" onClick={() => setLang(lang === 'en-PK' ? 'ur-PK' : 'en-PK')} className="min-h-11 px-2 text-sm font-semibold text-brand-800 underline underline-offset-4" disabled={speech.listening}>
                    Listening in {lang === 'en-PK' ? 'English' : 'Urdu'}. Change
                  </button>
                </>
              ) : (
                <p className="px-2 py-2 text-sm text-ink-500">Voice works in Chrome, Edge and Safari. You can always type.</p>
              )}
            </div>
          </div>
          {speech.error && (
            <p role="alert" className="text-sm font-medium text-danger-700">
              {speech.error}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-ink-500">Examples:</span>
            {EXAMPLES.map((e) => (
              <button key={e.label} type="button" onClick={() => setText(e.text)} className={cn('min-h-9 rounded-md border px-3 font-semibold', text === e.text ? 'border-brand-700 bg-brand-50 text-brand-800' : 'border-line-strong bg-surface text-ink-700 hover:border-ink-400')}>
                {e.label}
              </button>
            ))}
          </div>
        </div>
        <div className="rounded-xl border border-line bg-surface px-6 pt-5 pb-4">
          <p className="text-lg font-bold">What the app understood</p>
          <DraftSummary result={result} className="mt-2" />
        </div>
      </div>
    </Section>
  );
}

const STEPS = [
  { title: 'Post', text: 'A donor says or types what they have, adds a photo, and confirms.' },
  { title: 'Accept', text: 'A verified NGO nearby reviews it and takes responsibility.' },
  { title: 'Match', text: 'The NGO chooses a household whose request it has approved.' },
  { title: 'Collect', text: 'A verified volunteer picks up the food and photographs it.' },
  { title: 'Confirm', text: 'The household confirms, and everyone sees it is complete.' },
];
function HowSection() {
  return (
    <Section id="how" title="Five steps, each with a time and a name" className="border-y border-line bg-surface">
      <ol className="grid gap-y-8 md:grid-cols-5">
        {STEPS.map((s, i) => (
          <li key={s.title} className="grid grid-cols-[3rem_1fr] gap-x-3 md:block md:border-l md:border-line-strong md:px-5 md:first:border-0 md:first:pl-0">
            <span aria-hidden className="font-display text-3xl text-brand-600 md:text-4xl">
              {i + 1}
            </span>
            <div className="md:mt-2">
              <h3 className="text-xl font-bold">{s.title}</h3>
              <p className="mt-1 text-ink-700">{s.text}</p>
            </div>
          </li>
        ))}
      </ol>
    </Section>
  );
}

const ROLES = [
  { name: 'Donors', who: 'Homes, restaurants, bakeries, marriage halls, shops', points: ['Post by voice, text or form', 'See which NGO accepted and who is collecting', 'Get told when it arrives'], cta: 'Donate food', to: '/register?role=donor' },
  { name: 'NGOs', who: 'Registered organisations, checked by an admin', points: ['See donations in your areas, most urgent first', 'Approve household requests and match them', 'Assign volunteers and follow each delivery'], cta: 'Register your NGO', to: '/register?role=ngo' },
  { name: 'Volunteers', who: 'Anyone with some time and a way to travel', points: ['Choose when you are available', 'Get both addresses after you accept', 'Share your location only during a delivery, only if you want to'], cta: 'Volunteer', to: '/register?role=volunteer' },
  { name: 'Households', who: 'Families who need food or essentials', points: ['Ask once, in a short form', 'Follow your request in plain words', 'Your name and address stay private'], cta: 'Ask for help', to: '/register?role=beneficiary' },
];
function RolesSection() {
  return (
    <Section id="roles" title="Four groups, one clear job each">
      <div className="divide-y divide-line-strong border-y border-line-strong">
        {ROLES.map((r) => (
          <article key={r.name} className="grid items-start gap-x-8 gap-y-3 py-7 md:grid-cols-[1.1fr_1.5fr_auto]">
            <div>
              <h3 className="font-display text-2xl text-brand-900">{r.name}</h3>
              <p className="mt-1 text-ink-500">{r.who}</p>
            </div>
            <ul className="grid gap-1.5">
              {r.points.map((p) => (
                <li key={p} className="flex gap-2.5">
                  <span aria-hidden className="mt-2.5 h-1.5 w-3.5 shrink-0 rounded-full bg-accent-500" />
                  {p}
                </li>
              ))}
            </ul>
            <Button asChild variant="secondary" className="justify-self-start md:min-w-44">
              <Link to={r.to}>{r.cta}</Link>
            </Button>
          </article>
        ))}
      </div>
    </Section>
  );
}

const FIGURES: { key: keyof PublicImpact; label: string }[] = [
  { key: 'completedDeliveries', label: 'deliveries confirmed' },
  { key: 'peopleReached', label: 'people in those households' },
  { key: 'verifiedNgos', label: 'verified NGOs' },
  { key: 'verifiedVolunteers', label: 'verified volunteers' },
];
function ImpactSection() {
  const { data, isError } = useImpact();
  const none = data && data.completedDeliveries === 0;
  return (
    <section className="bg-brand-900 text-white">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="font-display max-w-xl text-3xl text-balance lg:text-4xl">Impact we count, not estimate</h2>
          {data?.includesDemoData && (
            <span className="rounded-md bg-paper px-2 py-1">
              <DemoTag />
            </span>
          )}
        </div>
        {none ? (
          <p className="mt-6 max-w-xl text-lg text-white/90">No delivery has been completed yet. The first confirmed one will appear here.</p>
        ) : isError ? (
          <p className="mt-6 text-lg text-white/90">The figures cannot be loaded right now.</p>
        ) : (
          <dl className="mt-10 grid gap-x-6 gap-y-8 border-t border-white/25 pt-6 sm:grid-cols-2 lg:grid-cols-4">
            {FIGURES.map((f) => (
              <div key={f.key} className="flex flex-col-reverse justify-end">
                <dt className="mt-1 text-lg text-white/85">{f.label}</dt>
                <dd className="font-figure text-5xl leading-none">{data ? Number(data[f.key]).toLocaleString('en') : <Skeleton className="h-14 w-24 bg-white/20" />}</dd>
              </div>
            ))}
          </dl>
        )}
        <p className="mt-9 max-w-2xl text-sm text-white/80">These figures come from completed deliveries with photo proof and a confirmation. A household that is helped more than once is counted once.</p>
      </div>
    </section>
  );
}

const TRUST = [
  { icon: BadgeCheck, title: 'Organisations are checked first', text: 'An admin reviews registration papers. Until then an NGO cannot see or accept anything.' },
  { icon: Lock, title: 'Families stay private', text: 'Donors never see who received the food. A volunteer sees the address only during the delivery.' },
  { icon: Clock, title: 'Food has a time limit', text: 'Every food donation needs a safe-until time. When it passes, the donation closes by itself.' },
  { icon: Camera, title: 'Proof at both ends', text: 'Pickup and delivery each need a photo before the step can be completed.' },
  { icon: MapPinOff, title: 'Location is a choice', text: 'Volunteers decide whether to share it. Sharing stops the moment a delivery ends.' },
  { icon: FileClock, title: 'Decisions leave a trace', text: 'Approvals, changes and cancellations are recorded with a name and a time.' },
];
function TrustSection() {
  return (
    <Section id="trust" title="Trust is built into each step" lead="Food and home addresses need care. These rules are enforced by the system, not left to good intentions.">
      <ul className="grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
        {TRUST.map((t) => (
          <li key={t.title}>
            <t.icon className="size-7 text-brand-600" strokeWidth={1.8} aria-hidden />
            <h3 className="mt-2.5 text-lg font-bold">{t.title}</h3>
            <p className="mt-0.5 text-ink-700">{t.text}</p>
          </li>
        ))}
      </ul>
    </Section>
  );
}
