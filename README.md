# Milbaant

Milbaant (مل بانٹ, "share together") connects people who have food or essentials to give with the households that need them: **donor → NGO → volunteer → household**, watched over by a super admin.

A donor says what they have. A verified NGO accepts it and matches it with a household. A verified volunteer collects and delivers it with photo proof. The household confirms. Every step has a time and a responsible person, and the donor sees it arrive without ever learning who received it.

| | |
|---|---|
| ![Landing page](docs/images/landing.webp) | ![Donating by voice](docs/images/donate-voice.webp) |
| ![An NGO decides about a donation](docs/images/ngo-donation.webp) | ![Admin overview](docs/images/admin-overview.webp) |

<img src="docs/images/volunteer-phone.webp" alt="A volunteer accepts a delivery on a phone" width="260"> <img src="docs/images/household-phone.webp" alt="A household confirms a delivery on a phone" width="260">

"Milbaant" is a working name. Change it in one place: `shared/src/brand.ts`.

## Run it

You need [Node.js](https://nodejs.org) 22.22 or newer. Nothing else has to be installed first.

```bash
npm install
npm run dev
```

Open <http://localhost:5173>.

There is no `.env` to fill in for local use. Without `MONGODB_URI` the server starts its own private MongoDB (downloaded once, during `npm install` or on the first start) and fills it with **DEMO DATA**. Your data stays in `server/.data`, uploaded photos in `server/uploads`.

## Demo accounts

All of them use the password `Demo1234`. The sign-in page also has one-tap buttons.

| Role | Email | What you find there |
|---|---|---|
| Donor | `donor@demo.test` | A home cook with active and finished donations. Also `hall@demo.test` (marriage hall) and `bakery@demo.test` |
| NGO | `ngo@demo.test` | Harbour Meals Network: something at every stage. Also `ngo2@demo.test`, and `pending-ngo@demo.test`, which still needs verification |
| Volunteer | `volunteer@demo.test` | Hamza, with a new delivery to accept. Also `volunteer2@`, `volunteer3@` (on the road) and `pending-volunteer@` |
| Beneficiary | `beneficiary@demo.test` | A household with one delivery to confirm. Also `beneficiary2@` to `beneficiary5@` |
| Super admin | `admin@demo.test` | Everything |

Everything that was seeded is labelled **Demo data** on screen and drawn pictures are stamped DEMO IMAGE. Demo donations have real deadlines, so after a day the "today" records expire. Start fresh with:

```bash
npm run seed:reset     # deletes ALL records in the configured database, then loads the demo again
```

## The demonstration

Use two or three browser profiles (or one normal and one private window) so you can watch the screens change by themselves.

1. Sign in as the **donor**.
2. Choose **Donate using voice**, or type: *"I have 15 boxes of rice and chicken. They were freshly prepared one hour ago and are safe for five hours. Pickup from House 14, Block 5, Gulshan-e-Iqbal within 3 hours."*
3. Check the form, add a photo, and choose **Confirm and post donation**.
4. Sign in as the **NGO**. The donation is already in the list, without the exact address.
5. **Accept donation**. The donor's page changes at once.
6. **Match with a household**, choose one and enter 15 boxes.
7. **Choose a volunteer** and pick Hamza.
8. Sign in as the **volunteer** and **Accept delivery**. Now the addresses open.
9. **Start trip to pickup**, switch on **Share my location** if you like, add a photo and **Confirm pickup**.
10. **Start delivery**.
11. Add a photo and **Confirm delivery**.
12. Sign in as that **household** (Rukhsana is `beneficiary@demo.test`) and choose **Yes, I received it**.
13. The **donor** sees *Completed*.
14. The **admin** sees the new totals.

`npm run test:e2e` clicks through exactly these steps in a real browser.

## Settings

Copy `.env.example` to `.env` when you want to change something. Secrets in that file never reach the browser.

| Variable | Needed | Without it |
|---|---|---|
| `MONGODB_URI` | in production | A private local database is used |
| `JWT_SECRET` | in production | A random one is created and kept in `server/.data` |
| `CLIENT_URL` | in production | `http://localhost:5173` |
| `GEMINI_API_KEY` | no | The built-in parser, ranking rules and summaries do the work |
| `STORAGE_PROVIDER=cloudinary` and the three `CLOUDINARY_*` keys | no | Photos are kept in `server/uploads` |
| `CONTACT_EMAIL` | recommended online | Used to identify the app to OpenStreetMap address search |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` | once, in production | No first admin is created |
| `DEMO_MODE` | set to `false` online | On during development, off in production |

The full list with explanations is in [`.env.example`](.env.example). An admin can see which services are connected under **Settings**.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | API on port 4000 and web app on port 5173, both reload on change |
| `npm run build` | Finished web app in `client/dist`, finished server in `server/dist` |
| `npm start` | Runs the finished build on port 4000. One server delivers both the app and the API |
| `npm test` | Unit tests for the parser and API tests against a real MongoDB |
| `npm run test:e2e` | Builds the app and tests it in a real browser with a temporary database, in about six minutes. Uses Google Chrome, or run `npx playwright install chromium` once. `E2E_ONLY=demo npm run test:e2e` runs only the demonstration |
| `npm run typecheck`, `npm run lint` | Static checks |
| `npm run seed`, `npm run seed:reset` | Load the demo data, or start it again |

## How it is built

```
shared/   Rules used by both sides: roles, permissions, status transitions, validation, voice parser
server/   Express API, MongoDB models, workflows, live updates, scheduled jobs, storage, AI
client/   React app: one folder of pages per role, shared components, data hooks
e2e/      Browser tests
docs/     Details
```

- [Architecture](docs/ARCHITECTURE.md): layers, data model, status flows, who can see what, security
- [API](docs/API.md): every endpoint and who may call it
- [Going online](docs/DEPLOY.md): database, hosting, storage, first admin
- [Phases](docs/PHASES.md): what was built in each phase, with files, settings and tests

React 19, Vite, TypeScript, Tailwind CSS 4, React Router, TanStack Query, Recharts and Leaflet in the browser. Node.js, Express 5, MongoDB with Mongoose, Socket.IO and Zod on the server.

## Good to know

- **Voice** uses the speech recognition of the browser. Where a browser does not have it, the app offers typing instead. English and Urdu can be chosen. Browsers only listen on `localhost` or over HTTPS, and many of them send the audio to a speech service of their maker.
- **On a phone in the same network**, run `npm run dev -w client -- --host` next to `npm run dev:server` and open the address Vite prints. Voice and location need HTTPS there, everything else works.
- **Maps** come from OpenStreetMap. If they cannot be loaded, pins and addresses still work.
- **Email and SMS** are not sent. Notifications live in the app. Invitations and password resets are links that a person passes on.
- **MongoDB on older systems:** if the automatic database does not start on your computer, use a free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster and put its address into `MONGODB_URI`.
- **A port is busy:** change `PORT` in `.env` for the API. The web app follows it.
