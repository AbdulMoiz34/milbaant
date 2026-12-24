# API

Everything is under `/api` and speaks JSON. Signing in sets an `httpOnly` cookie, so a browser client only needs `credentials: 'include'`. A ✓ means the account must also be verified.

Beyond the role, every service checks ownership: you can only reach records you are part of. Others answer 404, as if they did not exist.

## Answers

- Lists: `{ "items": [...], "page": 1, "pageSize": 20, "total": 57 }`
- Errors: `{ "error": { "code": "conflict", "message": "Another NGO has already accepted this donation", "fields": { "email": "..." } } }`. The message is written for people, `fields` appears for form errors.
- Codes: 400 invalid input, 401 not signed in, 403 not allowed, 404 not found or not yours, 409 not possible in the current status, 429 too many requests.

The exact shapes are TypeScript types in `shared/src/types.ts`, the input rules are in `shared/src/schemas.ts`.

## Public

| Endpoint | Who | What |
|---|---|---|
| `GET /health` | Everyone | Is the server up? |
| `GET /public/meta` | Everyone | Categories, service areas, verified NGOs (names only) and limits for the forms |
| `GET /public/impact` | Everyone | Totals for the landing page, counted from confirmed deliveries |

## Accounts

| Endpoint | Who | What |
|---|---|---|
| `POST /auth/register` | Everyone | Create a donor, NGO, volunteer or beneficiary account |
| `POST /auth/login` | Everyone | Sign in. Sets the session cookie |
| `POST /auth/logout` | Everyone | Sign out |
| `GET /auth/me` | Everyone | The signed-in account with its profile, or `null` |
| `GET /auth/invites/:token` | Everyone | Read a team invitation |
| `POST /auth/invites/:token` | Everyone | Join an NGO team |
| `POST /auth/reset/:token` | Everyone | Set a new password with a one-time link |
| `PATCH /auth/me` | Signed in | Change name or phone |
| `PATCH /auth/me/profile` | Signed in | Change the profile of your role |
| `PATCH /auth/me/availability` | Volunteer ✓ | Available, busy or offline |
| `POST /auth/change-password` | Signed in | Change the password and end all other sessions |

## Donations

| Endpoint | Who | What |
|---|---|---|
| `POST /donations` | Donor | Post a donation. Refused without `confirmed: true` |
| `GET /donations` | Donor, NGO, admin | Your donations, the ones open to your NGO (`scope=available`), or all for an admin. Filters: `status`, `group`, `stage`, `category`, `area`, `urgency`, `minAmount`, `maxDistanceKm`, `search`, `sort`, `page` |
| `GET /donations/:id` | Donor, NGO, admin | One donation with deliveries, photos and timeline |
| `PATCH /donations/:id` | Donor | Change it before an NGO accepts |
| `POST /donations/:id/cancel` | Donor, admin | Cancel it before pickup |
| `POST /donations/:id/accept` | NGO ✓ | Accept. Only one NGO can win |
| `POST /donations/:id/reject` | NGO ✓ | Decline. It stays open for others |
| `POST /donations/:id/release` | NGO ✓ | Give an accepted donation back |
| `POST /donations/:id/finish` | NGO ✓ | Close it with leftovers, or as failed |
| `POST /donations/:id/questions` | NGO ✓ | Ask the donor something |
| `POST /donations/:id/questions/:questionId/answer` | Donor | Answer a question |

## Household requests

| Endpoint | Who | What |
|---|---|---|
| `POST /requests` | Beneficiary | Ask for food or essentials |
| `GET /requests` | Beneficiary, NGO, admin | Your requests, the open ones in your areas (`scope=open`), or all for an admin |
| `GET /requests/:id` | Beneficiary, NGO, admin | One request with its delivery and timeline |
| `PATCH /requests/:id/status` | Beneficiary, NGO ✓, admin | The NGO sets `in_review`, `approved`, `rejected` or `submitted` (return it). The household or an admin can set `cancelled` before a donation is matched |

## Matching and assignments

| Endpoint | Who | What |
|---|---|---|
| `POST /allocations` | NGO ✓ | Match part of a donation with an approved request |
| `POST /allocations/:id/release` | NGO ✓ | Undo a match |
| `POST /assignments` | NGO ✓ | Ask a verified, available volunteer to deliver |
| `GET /assignments` | NGO, volunteer, admin | Deliveries you are part of |
| `GET /assignments/:id` | NGO, volunteer, admin | One delivery. Addresses only while they are needed |
| `PATCH /assignments/:id/status` | Volunteer ✓, NGO ✓ | Next step, decline or failure (volunteer), or cancel before pickup (NGO) |
| `POST /assignments/:id/notes` | Volunteer ✓ | Add a delivery note |

## Delivery

| Endpoint | Who | What |
|---|---|---|
| `POST /delivery/:id/location-consent` | Volunteer ✓ | Switch location sharing on or off |
| `POST /delivery/:id/location` | Volunteer ✓ | Send a position. Refused without consent or an active trip |
| `GET /delivery/:id/path` | NGO, admin | Positions shared during a delivery |
| `POST /delivery/:id/pickup-proof` | Volunteer ✓ | Upload pickup photos |
| `POST /delivery/:id/delivery-proof` | Volunteer ✓ | Upload delivery photos |
| `POST /delivery/:id/confirm` | Beneficiary, NGO ✓ | The household confirms or reports a problem, or the NGO verifies |

## NGOs, volunteers and teams

| Endpoint | Who | What |
|---|---|---|
| `GET /ngos` | Signed in | Verified NGOs. Admins can see every status |
| `GET /ngos/:id` | Signed in | One NGO |
| `PATCH /ngos/:id/verify` | Admin | Verify, do not approve, or suspend |
| `GET /ngos/:id/documents` | Admin | Its verification papers |
| `GET /volunteers` | NGO, admin | Volunteers of your NGO and verified independent ones, or all for an admin |
| `GET /volunteers/:id` | NGO, admin | One volunteer |
| `GET /volunteers/:id/documents` | NGO, admin | Verification papers |
| `PATCH /volunteers/:id/verify` | NGO, admin | Verify, do not approve, or suspend |
| `GET /team` | NGO | Team members and open invitations |
| `POST /team/invites` | NGO | Create an invitation link (owner) |
| `DELETE /team/invites/:id` | NGO | Cancel an invitation (owner) |
| `DELETE /team/members/:id` | NGO | Remove a member (owner) |

## Dashboards

| Endpoint | Who | What |
|---|---|---|
| `GET /dashboard/donor` | Donor | Donor overview |
| `GET /dashboard/ngo` | NGO | NGO overview: stages, what needs action |
| `GET /dashboard/ngo/impact` | NGO | Impact figures |

## Photos and documents

| Endpoint | Who | What |
|---|---|---|
| `POST /media/images` | Donor | Upload donation photos before posting |
| `GET /media/images/:id` | Signed in | A photo, after a permission check |
| `DELETE /media/images/:id` | Donor | Remove a photo that is not posted yet |
| `GET /media/documents` | Signed in | Your verification papers |
| `POST /media/documents` | Signed in | Upload a paper |
| `GET /media/documents/:id` | Signed in | Open a paper |
| `DELETE /media/documents/:id` | Signed in | Remove a paper |

## Address search

| Endpoint | Who | What |
|---|---|---|
| `GET /geo/search` | Signed in | Find an address |
| `GET /geo/describe` | Signed in | The address and area of a point |

## Notifications, problem reports and ratings

| Endpoint | Who | What |
|---|---|---|
| `GET /notifications` | Signed in | Your notifications |
| `POST /notifications/read-all` | Signed in | Mark all as read |
| `PATCH /notifications/:id/read` | Signed in | Mark one as read |
| `POST /complaints` | Donor, NGO, volunteer, beneficiary | Report a problem |
| `GET /complaints` | Signed in | Your reports, those about your NGO, or all for an admin |
| `GET /complaints/:id` | Signed in | One report |
| `PATCH /complaints/:id` | Admin | Change its status and write the outcome |
| `POST /reviews` | Signed in | Rate an NGO or volunteer after a completed delivery you were part of |

## AI assistance

| Endpoint | Who | What |
|---|---|---|
| `POST /ai/voice-to-donation` | Donor | Turn spoken or typed words into a draft |
| `POST /ai/donation-description` | Donor | Suggest a description |
| `POST /ai/matching-suggestions` | Donor, NGO, admin | Rank NGOs, requests or volunteers, with reasons |

## Admin

| Endpoint | Who | What |
|---|---|---|
| `GET /admin/overview` | Admin | Totals, pending work, last 14 days |
| `GET /admin/insights` | Admin | What the numbers say |
| `GET /admin/reports` | Admin | Analytics for a period (`from`, `to`) |
| `GET /admin/reports/export/:kind` | Admin | CSV of `donations`, `requests` or `deliveries`, without household details |
| `GET /admin/users` | Admin | Find accounts |
| `GET /admin/users/:id` | Admin | One account |
| `PATCH /admin/users/:id/status` | Admin | Suspend or reactivate |
| `PATCH /admin/users/:id/role` | Admin | Change the role |
| `POST /admin/users/:id/reset-link` | Admin | Create a one-time password link |
| `POST /admin/requests/:id/contact` | Admin | Open a household's contact details. Recorded in the audit log |
| `GET /admin/audit-logs` | Admin | The audit log |
| `GET /admin/system` | Admin | Which services are connected. Never shows a key |
| `GET /admin/settings` | Admin | Platform settings |
| `PUT /admin/settings` | Admin | Change them |
| `GET /admin/categories` | Admin | All categories |
| `POST /admin/categories` | Admin | Add one |
| `PUT /admin/categories/:id` | Admin | Change one |
| `DELETE /admin/categories/:id` | Admin | Delete one that is not used |
| `GET /admin/service-areas` | Admin | All areas |
| `POST /admin/service-areas` | Admin | Add one |
| `PUT /admin/service-areas/:id` | Admin | Change one |
| `DELETE /admin/service-areas/:id` | Admin | Delete one that is not used |

## Live events (Socket.IO)

The connection uses the same cookie. The server puts each person into rooms for their account, role and NGO. Events carry only IDs and statuses, and the app then loads the record through the API.

| Event | Content |
|---|---|
| `notification:new` | The notification |
| `donation:changed`, `request:changed`, `assignment:changed` | ID and new status |
| `tracking:location` | Assignment ID and position. Only for the responsible NGO and admins, only while shared |
| `verification:changed` | Your new verification status |
