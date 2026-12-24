import type { ReactNode } from 'react';
import { BRAND } from '@milbaant/shared';

function Article({ title, lead, children }: { title: string; lead: string; children: ReactNode }) {
  return (
    <article className="max-w-3xl">
      <title>{`${title} | ${BRAND.name}`}</title>
      <h1 className="font-display text-4xl text-brand-900">{title}</h1>
      <p className="mt-3 text-lg text-ink-700">{lead}</p>
      <div className="mt-8 grid gap-7 [&_h2]:text-xl [&_h2]:font-bold [&_li]:mt-1.5 [&_p]:mt-1.5 [&_ul]:mt-1 [&_ul]:list-disc [&_ul]:pl-5">{children}</div>
    </article>
  );
}

export function FoodSafetyPage() {
  return (
    <Article title="Food safety" lead="Good food has to stay good until it is eaten. These rules apply to everyone who handles a donation.">
      <section>
        <h2>The two-hour rule</h2>
        <p>
          Do not leave cooked food at room temperature for more than two hours in total. When it is hotter than 32°C (90°F), which is common in {BRAND.homeCity}, the limit is one hour. This is the advice of the{' '}
          <a href="https://www.fsis.usda.gov/food-safety/safe-food-handling-and-preparation/food-safety-basics/leftovers-and-food-safety" target="_blank" rel="noreferrer" className="font-semibold text-brand-800 underline underline-offset-4">
            USDA Food Safety and Inspection Service
          </a>
          .
        </p>
      </section>
      <section>
        <h2>If you donate</h2>
        <ul>
          <li>Give food you would serve to your own guests. Never donate food from people’s plates.</li>
          <li>Keep hot food hot, above 60°C (140°F), or cool it quickly in the fridge.</li>
          <li>Pack it in clean, closed containers.</li>
          <li>Enter the real preparation time and an honest safe-until time. If you are not sure, choose the earlier time.</li>
          <li>Mention nuts, milk, eggs or anything else that people may be allergic to.</li>
        </ul>
      </section>
      <section>
        <h2>If you collect and deliver</h2>
        <ul>
          <li>Look at and smell the food. If something is wrong, do not collect it. Choose “Report a problem” instead.</li>
          <li>Keep it covered and away from fuel, chemicals and direct sun.</li>
          <li>Go straight to the household. If the safe-until time passes on the way, tell the NGO.</li>
        </ul>
      </section>
      <section>
        <h2>If you receive food</h2>
        <ul>
          <li>Eat cooked food soon, or put it in the fridge straight away.</li>
          <li>Heat leftovers until they are steaming hot, 74°C (165°F).</li>
          <li>If it looks or smells wrong, do not eat it. Report it in the app so others are protected.</li>
        </ul>
      </section>
    </Article>
  );
}

export function PrivacyPage() {
  return (
    <Article title="Privacy" lead="Who sees what, in plain words.">
      <section>
        <h2>Households</h2>
        <ul>
          <li>NGOs first see only the area, the number of people and what is needed.</li>
          <li>Your name, phone number and address open to the one NGO that takes your request.</li>
          <li>The volunteer sees them after accepting the delivery. They are hidden again when it ends.</li>
          <li>Donors only see “household of 6”. They cannot open delivery photos.</li>
        </ul>
      </section>
      <section>
        <h2>Donors</h2>
        <ul>
          <li>Your exact pickup address and phone number open to the NGO that accepts your donation, and to its volunteer.</li>
          <li>Photos are re-saved when you upload them, which removes hidden details such as the GPS position.</li>
        </ul>
      </section>
      <section>
        <h2>Volunteer location</h2>
        <ul>
          <li>Sharing is off until you switch it on for a delivery and your browser asks for permission.</li>
          <li>Only the NGO and platform admins can see it, and only while the delivery is active.</li>
          <li>Stored points are deleted automatically after a set number of days.</li>
        </ul>
      </section>
      <section>
        <h2>AI assistance</h2>
        <ul>
          <li>If the platform has connected an AI provider, the words a donor speaks or types are sent to it to fill in the form.</li>
          <li>Household names, phone numbers, addresses and notes are never sent.</li>
          <li>AI only suggests. People approve, match and assign.</li>
        </ul>
      </section>
    </Article>
  );
}
