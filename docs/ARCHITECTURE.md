# Architecture

## The parts

```
client (React)                     server (Express)                          MongoDB
──────────────                     ────────────────                          ───────
pages/<role>      ── REST /api ──▶ routes ─▶ middleware ─▶ controllers
features (hooks)                   (permission) (validation)   │
components                                                     ▼
lib/realtime     ◀── Socket.IO ──  realtime ◀── services (workflows) ──────▶ models
                                                 │      │      │
                                             storage   ai    jobs

shared (TypeScript, used by both): roles and permissions, status transitions,
validation schemas, API types, voice parser, distances, brand
```

| Folder | Responsibility |
|---|---|
| `shared/src` | Every rule that must be the same on both sides. The browser uses it to show the right buttons and messages, the server uses it to decide |
| `server/src/routes` | The list of endpoints. Each one names the permission it needs |
| `server/src/middleware` | Session, permissions, rate limits, uploads, errors |
| `server/src/controllers` | Read and validate the request, call one service, send the answer. No business logic |
| `server/src/services` | The business logic. `workflow.ts` runs each change, `present.ts` decides what each person may read |
| `server/src/models` | Mongoose schemas and indexes |
| `server/src/ai`, `storage`, `realtime`, `jobs` | Gemini and its fallbacks, photo storage, live updates, scheduled work |
| `client/src/features` | Data hooks and form logic. Pages do not call the API directly |
| `client/src/components` | `ui` (buttons, fields, dialogs), `domain` (donation rows, maps, timelines), `layout` |
| `client/src/pages/<role>` | One folder per role, downloaded only by people with that role |

## One change, from click to screen

Every action that changes something runs inside `runWorkflow` (`server/src/services/workflow.ts`):

1. Check that the person may do this and that the status allows it.
2. In **one MongoDB transaction**, save the change, its timeline event, its audit entry and its notifications. Either all of them are saved or none.
3. After the transaction, tell the affected people over Socket.IO **which record changed**, nothing more. Their app then loads it through the normal API, so live updates can never show more than a page load would.

Two NGOs accepting the same donation, two coordinators assigning the same delivery, or a double click are settled by conditional updates and partial unique indexes: only one open match per request, and only one open delivery per match.

## Data model

The 16 collections from the brief:

| Collection | Holds | Belongs to | Status |
|---|---|---|---|
| `users` | Sign-in, contact details, role | | active, suspended |
| `donorprofiles` | Donor type, usual pickup place | user | |
| `ngoprofiles` | Registration, areas, categories, team members | owner and members | verification |
| `volunteerprofiles` | Vehicle, areas, availability | user, NGO | verification, availability |
| `beneficiaryprofiles` | Household size and address | user | |
| `donations` | What, how much, condition, times, pickup, questions | donor, NGO | see below |
| `donationimages` | Address and details of a stored photo. Never the photo itself | donation or assignment | |
| `beneficiaryrequests` | What a household needs, where | beneficiary, NGO | see below |
| `allocations` | A part of one donation for one request | donation, request, NGO | see below |
| `volunteerassignments` | One delivery of one allocation, with its full history | allocation, volunteer, NGO | see below |
| `deliverytrackings` | Positions with time, deleted after the period set by the admin | assignment | |
| `notifications` | In-app messages, deleted after 180 days | user | read or not |
| `reviews` | Ratings after a completed delivery | allocation, author | |
| `complaints` | Problem reports and their outcome | reporter, NGO | open to resolved |
| `verificationdocuments` | Details of an uploaded paper | owner or NGO | |
| `auditlogs` | Who did what, when, from which address | actor | |

Five more were needed: `categories`, `serviceareas`, `platformsettings`, `activityevents` (the timelines) and `accesstokens` (invitations and password links, stored only as hashes).

All records have an ID and created and updated times. Indexes cover the fields the lists filter and sort by.

Distances are measured from the centre of the area until an NGO has accepted. Otherwise someone could work out a private address by trying different distances.

## Status flows

A donation can be split: 40 boxes may go to five households. So each household gets an **allocation**, and each allocation its own **assignment**.

```
Assignment  assigned → accepted → on the way to pickup → picked up → on the way → delivered
            (declined, failed, or cancelled by the NGO before pickup)

Allocation  allocated → assigned → picked up → in transit → delivered → completed
            (failed: assign again or release)

Donation    submitted → accepted → allocated → assigned → picked up → in transit → delivered → completed
            (cancelled, expired, failed)

Request     submitted → in review → approved → matched → assigned → out for delivery → delivered → received
            (rejected, cancelled)
```

- Allowed steps are listed in `shared/src/status.ts`. Anything else is refused with a clear message.
- The donation's status is not set by hand. It always follows from its **least advanced** delivery, so "delivered" is never shown while a box is still on the road.
- A delivery is **completed** when it has a delivery photo and either the household confirms it or the NGO verifies it. The admin can require the NGO's check for every delivery. When a household reports a problem, the NGO's check is always needed.
- Donations close by themselves when nobody accepted them before the pickup time ended, or when the safe-until time passes before pickup.

## Who can see what

| | Donor's exact address and phone | Household's name, phone, address | Delivery photo | Volunteer's position |
|---|---|---|---|---|
| Donor | own | never, only "household of 6" | no, only that it exists | no |
| NGO, before accepting | no, only the area | no, only area and size | no | no |
| NGO, responsible | yes | yes | yes | yes, when shared |
| Volunteer | from accepting until the end of the delivery | from accepting until the end of the delivery | own | own |
| Household | no | own | yes | no, only the status |
| Admin | yes | closed. Opened per request, and recorded in the audit log | yes | yes, when shared |

This is decided in one file, `server/src/services/present.ts`, and covered by `server/tests/privacy.test.ts`. Exports never contain household details.

**Location** is stored only when all three are true: the volunteer switched it on for this delivery, the browser gave permission, and the volunteer is travelling. It stops by itself when the delivery ends. Without it the app shows the real status instead. No position is ever made up.

## Security

- Passwords are hashed with bcrypt. Sessions are signed tokens in an `httpOnly` cookie that scripts cannot read. A new password, a role change or a suspension ends every session at once.
- Permissions are one table in `shared/src/roles.ts`. The API checks it on every request, and the admin's Roles page shows the same table. Unverified NGOs and volunteers are refused by the same check.
- IDs sent by the browser are never trusted: each service loads the record and checks who owns it. A record someone may not see answers "not found".
- All input is validated with Zod. Unknown fields are dropped.
- Uploads are limited by size and type, then decoded and saved again. That proves a photo is a photo and removes hidden data such as the GPS position phones write into pictures. Files are served through the API after a permission check, never from a public folder.
- Rate limits for sign-in, registration, uploads, AI and address search. Security headers and a strict content policy with Helmet. CORS and an origin check for every change.
- Important actions are written to the audit log together with the change itself.

## AI, and what happens without it

| Feature | With a Gemini key | Without |
|---|---|---|
| Voice or text to donation | Gemini reads the message, the built-in parser reads it too | Built-in parser for English, Urdu and Roman Urdu |
| Description | Written from the form | Composed from the form |
| Matching | Gemini explains the ranking | The ranking with its reasons |
| Admin insights | Summary in plain words | The same figures as short statements |

Safeguards, in code rather than only in the prompt:

- A value from Gemini is used only if it comes with words that really occur in what the donor said. Times and quantities that were not said stay empty, and the form asks for them.
- Texts that contain a number which is not in the platform's own figures are thrown away.
- The donor always confirms. AI endpoints cannot change any record, and suggestions never accept, match or assign anything.
- The key stays on the server. If the service is slow, refuses or answers in the wrong shape, the built-in rules take over without an error for the user.

## Jobs

Every minute the server closes donations whose time has passed, sends pickup reminders, and removes photos that were uploaded more than a day ago but never posted. Two servers can run these at the same time without doing anything twice.

## Limits to know about

- An NGO's list of open donations looks at the 500 newest ones in its areas when it is filtered by urgency or distance.
- Live updates are sent by the server process a person is connected to. To run several server processes, add the Socket.IO MongoDB or Redis adapter.
- Notifications are in the app only. There is no email, SMS or push message yet.
- The interface is in English with Urdu for the most important household and donor texts. Voice and text input understand Urdu.
- Address search uses the free OpenStreetMap service, which is meant for light use. `NOMINATIM_URL` can point to your own.
