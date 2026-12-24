import { useId, useState } from 'react';
import { cn } from '@/lib/cn';

const TIERS = [
  { who: 'Donor', when: '5:12 PM', what: '15 boxes posted by voice', detail: 'Photo, preparation time and safe-until time are part of every post.' },
  { who: 'NGO', when: '5:20 PM', what: 'Accepted and matched', detail: 'Only verified organisations can accept. They choose the household.' },
  { who: 'Volunteer', when: '6:04 PM', what: 'Collected, with a photo', detail: 'The address opens after the volunteer accepts, and closes after delivery.' },
  { who: 'Household', when: '6:41 PM', what: 'Received and confirmed', detail: 'The donor sees that it arrived. The family stays private.' },
] as const;

/** The steel tiffin from the logo, drawn large. Each tier opens to show one handover. */
export function HeroTiffin({ className }: { className?: string }) {
  const [open, setOpen] = useState(0);
  const uid = useId().replace(/:/g, '');
  const tierTop = 152;
  const step = 96;
  return (
    <figure className={cn('mx-auto w-full max-w-[33rem]', className)}>
      <div className="relative">
      <svg viewBox="0 0 520 596" className="block h-auto w-full" role="presentation">
        <defs>
          <linearGradient id={`${uid}s`} x1="0" x2="1">
            <stop offset="0" stopColor="#7f9294" />
            <stop offset=".13" stopColor="#d3dcdc" />
            <stop offset=".3" stopColor="#f7f9f9" />
            <stop offset=".52" stopColor="#c6d1d2" />
            <stop offset=".84" stopColor="#a5b4b6" />
            <stop offset="1" stopColor="#71858a" />
          </linearGradient>
          <linearGradient id={`${uid}r`} x1="0" x2="1">
            <stop offset="0" stopColor="#95a6a8" />
            <stop offset=".28" stopColor="#ffffff" />
            <stop offset=".6" stopColor="#d7dfdf" />
            <stop offset="1" stopColor="#84979a" />
          </linearGradient>
        </defs>
        {/* carrying frame */}
        <path d="M42 560V126c0-70 54-104 118-104s118 34 118 104v434" fill="none" stroke="#5d7175" strokeWidth="15" strokeLinejoin="round" />
        <path d="M42 560V126c0-70 54-104 118-104s118 34 118 104v434" fill="none" stroke="#aebcbd" strokeWidth="6" strokeLinejoin="round" />
        <rect x="104" y="8" width="112" height="28" rx="14" fill="#e1761b" />
        <rect x="112" y="13" width="96" height="6" rx="3" fill="#f7b77c" />
        {/* lid */}
        <path d="M66 142c6-42 48-58 94-58s88 16 94 58z" fill={`url(#${uid}s)`} />
        <rect x="142" y="70" width="36" height="17" rx="8" fill="#7f9294" />
        {TIERS.map((t, i) => {
          const y = tierTop + i * step;
          const active = open === i;
          return (
            <g key={t.who} style={{ transform: `translateX(${active ? 16 : 0}px)`, transition: 'transform .28s cubic-bezier(.3,.9,.4,1)' }}>
              <path d={`M56 ${y + 12}h208v56c0 13-11 20-24 20H80c-13 0-24-7-24-20z`} fill={`url(#${uid}s)`} />
              <rect x="48" y={y - 8} width="224" height="22" rx="8" fill={`url(#${uid}r)`} />
              <text x="160" y={y + 58} textAnchor="middle" fontSize="25" fontWeight="700" fill="#17332b" style={{ fontStretch: '114%' }}>
                {t.who}
              </text>
            </g>
          );
        })}
        {TIERS.map((t, i) => {
          const y = tierTop + i * step + 46;
          const active = open === i;
          return (
            <g key={t.when}>
              <path d={`M${active ? 296 : 286} ${y}H326`} stroke={active ? '#e1761b' : '#4c8573'} strokeWidth={active ? 4 : 2.5} strokeLinecap="round" />
              <circle cx="328" cy={y} r={active ? 7 : 5} fill={active ? '#e1761b' : '#4c8573'} />
            </g>
          );
        })}
        <rect x="24" y="548" width="272" height="20" rx="10" fill="#7f9294" />
        <rect x="24" y="548" width="272" height="8" rx="4" fill="#c9d4d4" />
      </svg>
      <div className="absolute inset-y-0 right-0 left-[66%]">
        {TIERS.map((t, i) => (
          <button
            key={t.who}
            type="button"
            aria-pressed={open === i}
            aria-label={`${t.who}, ${t.when}: ${t.what}`}
            onClick={() => setOpen(i)}
            onMouseEnter={() => setOpen(i)}
            onFocus={() => setOpen(i)}
            // The invisible part to the left covers the drawn tier, so the drawing reacts too.
            className={cn('absolute left-0 w-full -translate-y-1/2 rounded-md py-1 pl-3 text-left transition-colors before:absolute before:-inset-y-4 before:right-full before:w-[190%]', open === i ? 'text-white' : 'text-white/70 hover:text-white')}
            style={{ top: `${((tierTop + i * step + 46) / 596) * 100}%` }}
          >
            <span className="font-figure block text-sm leading-tight sm:text-base">{t.when}</span>
            <span className="block text-sm leading-snug sm:text-base sm:leading-snug">{t.what}</span>
          </button>
        ))}
      </div>
      </div>
      <figcaption className="mt-2 min-h-12 text-sm text-white/85" aria-live="polite">
        <span className="font-bold text-white">Example.</span> {TIERS[open]!.detail}
      </figcaption>
    </figure>
  );
}

/** A woven border like the edge of a dastarkhwan, the cloth a shared meal is laid on. */
export function ClothBorder({ className }: { className?: string }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg aria-hidden className={cn('block h-9 w-full', className)}>
      <defs>
        <pattern id={id} width="48" height="36" patternUnits="userSpaceOnUse">
          <rect width="48" height="36" fill="#0b7a57" />
          <path d="M24 5 37 18 24 31 11 18z" fill="#f6f8f4" />
          <path d="M24 11.5 30.5 18 24 24.5 17.5 18z" fill="#e1761b" />
          <path d="M0 5 13 18 0 31zM48 5 35 18l13 13z" fill="#0c3b2e" />
          <rect width="48" height="2.5" fill="#e1761b" />
          <rect y="33.5" width="48" height="2.5" fill="#e1761b" />
        </pattern>
      </defs>
      <rect width="100%" height="36" fill={`url(#${id})`} />
    </svg>
  );
}
