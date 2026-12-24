# Going online

One Node.js process serves both the web app and the API. Any host that runs Node works.

## 1. Database

The app uses transactions, so MongoDB must be a replica set. Every [MongoDB Atlas](https://www.mongodb.com/atlas) cluster is one. Create a cluster and a database user, allow the address of your server under Network Access, and copy the connection string.

## 2. Settings

| Variable | Value |
|---|---|
| `NODE_ENV` | `production` |
| `MONGODB_URI` | The connection string |
| `JWT_SECRET` | At least 32 random characters: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `CLIENT_URL` | The public address, for example `https://food.example.org`. Invitation and password links use it, and with `https://` cookies become stricter |
| `TRUST_PROXY` | `1` behind the proxy of a hosting service, so rate limits see the real visitor |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Used once, to create the first admin when there is none. At least 10 characters for the password. Remove it afterwards |
| `DEMO_MODE` | `false`, or leave it out |
| `CONTACT_EMAIL` | Your address, for OpenStreetMap address search |
| `MONGOMS_DISABLE_POSTINSTALL` | `1`, so the build does not download the development database |

The server refuses to start in production without the first three, and says what is missing.

**Photos.** On a host that deletes its disk with each release, photos would be lost. Use one of these:

- `STORAGE_PROVIDER=cloudinary` with `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET`. Files are stored privately and still go through the permission check.
- A persistent disk, with `UPLOAD_DIR` pointing to it.

**AI.** Set `GEMINI_API_KEY` ([get one](https://aistudio.google.com/apikey)). `GEMINI_MODEL` chooses the model. Check the terms and prices of the plan you pick, because donors' sentences are sent to it.

## 3. Build and start

```bash
npm ci --include=dev
npm run build
npm start
```

`--include=dev` matters because many hosts skip build tools when `NODE_ENV` is `production`. Use Node 22.22 or newer. The health check address is `/api/health`.

## 4. Before real people use it

- [ ] Sign in as the admin and change the password under **Your account**
- [ ] **Settings** shows the services you expect, and demo mode is off
- [ ] Check **Categories** and **Service areas** for your city. The built-in areas are parts of Karachi
- [ ] Register a test NGO, verify it, and go once through a whole donation
- [ ] Try voice input and location sharing on a phone. Both need HTTPS
- [ ] Switch on backups in Atlas, and back up the photo storage
- [ ] Read the privacy page (`client/src/pages/public/info.tsx`) and adapt it to your organisation and the law where you work

## Web app and API on two addresses

This is possible but not recommended, because some browsers block cookies between different sites. Build the web app with `VITE_API_URL=https://api.example.org`, host `client/dist` anywhere with a rule that sends unknown paths to `index.html`, and set `CLIENT_URL` to the web app's address and `COOKIE_SAMESITE=none` on the API. Addresses under the same domain, such as `app.example.org` and `api.example.org`, avoid most problems.
