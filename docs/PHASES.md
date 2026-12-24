# Phases

What each phase delivered, the files it created, the settings it needs, and how it was tested. The project started empty: there was no existing code to keep or change.

## Phase 1: Architecture and project setup

**Done:** stack and structure, roles and permissions, database design, status flows, and the rules shared by server and browser.

**Files**
- `package.json`, `tsconfig.base.json`, `.oxlintrc.json`, `.editorconfig`, `.nvmrc`, `.gitignore`, `.env.example`
- `shared/src/`: `brand`, `catalog`, `geo`, `roles`, `schemas`, `status`, `types`

**Settings:** none.

## Phase 2: UI foundation

**Done:** design system, landing page, sign-in and registration for four roles, one layout per role with sidebar, top bar and phone navigation.

**Files**
- `client/`: `index.html`, `vite.config.ts`, `src/main.tsx`, `src/styles/index.css`, `src/app/*`, `src/lib/*`
- `client/src/components/ui/*`, `client/src/components/layout/*`
- `client/src/components/domain/tiffin.tsx`, `hero-tiffin.tsx`, `draft-summary.tsx`, `category-icon.tsx`
- `client/src/pages/public/*`, `client/src/features/session.ts`, `meta.ts`

**Settings:** `VITE_API_URL`, only when the web app and the API use two addresses.

## Phase 3: Core backend

**Done:** API with 21 collections and their indexes, registration, sessions, permissions, organisation and volunteer verification, donation and request endpoints, demo data.

**Files**
- `server/src/`: `index`, `app`, `config/env`, `db/connect`, `routes/index`, `middleware/*`, `controllers/*`, `models/*`, `utils/*`
- `server/src/services/`: `workflow`, `session`, `accounts`, `people`, `organisations`, `catalog`, `settings`, `present`, `bootstrap`
- `server/src/seed/*`

**Settings:** `MONGODB_URI`, `JWT_SECRET`, `CLIENT_URL`, `ADMIN_*`, `DEMO_MODE`. All optional for local use.

**Tests:** `server/tests/accounts.test.ts`

## Phase 4: Donation workflows

**Done:** donation by voice, text or form with an editable preview, photos, NGO review with filters, accept, decline, questions, give back, matching one donation with several households, volunteer assignment.

**Files**
- `shared/src/voice/*` (parser for English, Urdu and Roman Urdu)
- `server/src/services/donations.ts`, `requests.ts`, `deliveries.ts`, `media.ts`, `server/src/storage/index.ts`
- `client/src/features/`: `speech`, `donation-form`, `donations`, `requests`, `organisations`
- `client/src/components/domain/`: `photos`, `place-field`, `donation-row`, `donation-view`, `request-view`, `documents`, `volunteer-row`, `verify-actions`, `copy-link`
- `client/src/pages/donor/*`, `client/src/pages/ngo/*`

**Settings:** `STORAGE_PROVIDER`, `CLOUDINARY_*`, `UPLOAD_DIR`, `MAX_UPLOAD_MB`. Optional.

**Tests:** `shared/src/voice/parse.test.ts`, `server/tests/lifecycle.test.ts`

## Phase 5: Delivery and live tracking

**Done:** the volunteer's step-by-step delivery with timestamps, photo proof, notes and failure reports, location sharing by consent, live map with the last known position, household confirmation, automatic updates on every open screen, timeline.

**Files**
- `server/src/realtime/socket.ts`, `server/src/jobs/scheduler.ts`, `server/src/services/geocode.ts`
- `client/src/lib/realtime.tsx`, `client/src/features/deliveries.ts`
- `client/src/components/domain/`: `map`, `delivery-map`, `deliveries-board`, `bits`
- `client/src/pages/volunteer/*`, `client/src/pages/beneficiary/*`

**Settings:** `GEOCODER`, `NOMINATIM_URL`, `CONTACT_EMAIL`. Optional.

**Tests:** `server/tests/privacy.test.ts` (who can see what, location rules, live events)

## Phase 6: AI and notifications

**Done:** voice parser with evidence for every value, description assistant, matching assistant with reasons, admin insights, in-app notifications that arrive live.

**Files**
- `server/src/ai/*`, `server/src/services/matching.ts`, `notifications.ts`, `feedback.ts`
- `client/src/features/support.ts`, `client/src/pages/ngo/match-dialogs.tsx`, `client/src/pages/shared/*`

**Settings:** `GEMINI_API_KEY`, `GEMINI_MODEL`. Without a key the built-in rules are used.

**Tests:** `server/tests/assist.test.ts`, with a stand-in for the Gemini service

## Phase 7: Admin and analytics

**Done:** overview with what needs a decision, verifications with documents, accounts, roles, monitoring of donations, requests and deliveries, problem reports, analytics with CSV files, categories, service areas, audit log, settings.

**Files**
- `server/src/services/admin.ts`, `stats.ts`
- `client/src/features/admin.ts`, `client/src/components/domain/charts.tsx`, `complaint-row.tsx`
- `client/src/pages/admin/*`

**Settings:** none.

## Phase 8: Testing and polish

**Done:** browser tests, accessibility and phone layout fixes, documentation.

**Files:** `e2e/run.mjs`, `e2e/server.mjs`, `README.md`, `docs/*`

**What the tests cover**

| Command | Covers |
|---|---|
| `npm test` | 24 parser tests. 61 API tests against a real MongoDB with transactions: accounts and permissions, the whole journey, split donations, failures and deadlines, two people acting at the same moment, privacy, location rules, AI safeguards |
| `npm run test:e2e` | The 14 steps of the demonstration with five people signed in at once, eight more journeys, and every page of every role on phone, tablet and desktop size: no dead links, no errors in the console, no sideways scrolling, and automated accessibility checks (WCAG 2.1 A and AA) |
| `npm run typecheck`, `npm run lint` | Types and common mistakes in all three packages |

**Found and fixed on the way**
- Live updates did not start after signing in until the page was loaded again.
- The name of a household was hidden on screen but still part of the timeline the API sent to donors, admins, and NGOs that had not taken the request.
- Administrators saw household addresses without a reason. Now they open them one by one, and each time is recorded.
- Contrast, labels for screen readers, and pages that were a little too wide on small phones.
