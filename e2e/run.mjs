/**
 * Clicks through the whole product in a real browser: one donation from the donor's voice to the
 * household's confirmation, then every page of every role on phone, tablet and desktop sizes.
 *
 *   npm run test:e2e                   uses Google Chrome when installed
 *   npx playwright install chromium    once, if Chrome is not installed
 */
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { chromium, expect } from '@playwright/test';
import { ROOT, URL_BASE, build, startServer } from './server.mjs';

const sharp = createRequire(path.join(ROOT, 'server', 'package.json'))('sharp');
const OUTPUT = path.join(ROOT, 'e2e', 'output');
const PASSWORD = 'Demo1234';
const SPOKEN = 'I have 15 boxes of rice and chicken. They were freshly prepared one hour ago and are safe for five hours. Pickup from House 14, Block 5, Gulshan-e-Iqbal within 3 hours.';

/* ------------------------------------------------------------------ Reporting */

const results = [];
async function step(name, run) {
  const started = Date.now();
  try {
    await run();
    results.push({ name, ok: true });
    console.log(`  ok    ${name} (${((Date.now() - started) / 1000).toFixed(1)} s)`);
  } catch (error) {
    results.push({ name, ok: false });
    console.log(`  FAIL  ${name}\n        ${String(error?.message ?? error).split('\n').slice(0, 14).join('\n        ')}`);
    throw error;
  }
}
/** Later checks still run when one of these fails. */
const check = (name, run) => step(name, run).catch(() => undefined);

/* ------------------------------------------------------------------ Browser helpers */

let browser;
const problems = [];
const EXPECTED = /tile\.openstreetmap\.org|ERR_TUNNEL_CONNECTION_FAILED|ERR_INTERNET_DISCONNECTED|ERR_NAME_NOT_RESOLVED|ERR_PROXY/;

async function person(options = {}) {
  const context = await browser.newContext({ baseURL: URL_BASE, viewport: { width: 1440, height: 900 }, timezoneId: 'Asia/Karachi', locale: 'en-GB', ...options });
  context.setDefaultTimeout(12_000);
  const page = await context.newPage();
  watch(page);
  return { context, page };
}
function watch(page) {
  page.on('pageerror', (e) => problems.push(`${page.url()}: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error' && !EXPECTED.test(`${m.text()} ${m.location().url}`)) problems.push(`${page.url()}: ${m.text()}`);
  });
  page.on('response', (r) => {
    if (r.status() >= 500) problems.push(`${r.status()} ${r.url()}`);
  });
}
async function signIn(page, email) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).not.toHaveURL(/login/);
}
const api = (page, url) => page.evaluate((u) => fetch(u).then((r) => r.json()), url);
const picture = async (color, name) => ({ name, mimeType: 'image/jpeg', buffer: await sharp({ create: { width: 900, height: 700, channels: 3, background: color } }).jpeg().toBuffer() });

/** Everything the server sends to a page, over the API and over the live connection. */
function listenIn(page) {
  const received = [];
  page.on('response', async (r) => {
    if (r.url().includes('/api/') && (r.headers()['content-type'] ?? '').includes('json')) received.push(await r.text().catch(() => ''));
  });
  page.on('websocket', (ws) => ws.on('framereceived', (f) => received.push(String(f.payload))));
  return received;
}

/** A microphone that "hears" one sentence. Everything after it is the real app. */
function fakeMicrophone(sentence) {
  class FakeRecognition {
    start() {
      setTimeout(() => this.onresult?.({ results: [Object.assign([{ transcript: sentence.slice(0, 24) }], { isFinal: false })] }), 150);
      setTimeout(() => this.onresult?.({ results: [Object.assign([{ transcript: sentence }], { isFinal: true })] }), 400);
    }
    stop() {
      setTimeout(() => this.onend?.(), 50);
    }
    abort() {}
  }
  window.SpeechRecognition = window.webkitSpeechRecognition = FakeRecognition;
}

/* ------------------------------------------------------------------ The demonstration, step by step */

async function demonstration() {
  console.log('\nOne donation, from voice to confirmation');
  const donor = await person();
  const sentToDonor = listenIn(donor.page);
  await donor.context.addInitScript(fakeMicrophone, SPOKEN);
  const ngo = await person();
  const volunteer = await person({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, permissions: ['geolocation'], geolocation: { latitude: 24.9205, longitude: 67.0885 } });
  const household = await person({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const admin = await person();
  let id = '';
  let before;

  await signIn(admin.page, 'admin@demo.test');
  before = (await api(admin.page, '/api/admin/overview')).totals;
  // The NGO already has its list open when the donation is posted.
  await signIn(ngo.page, 'ngo@demo.test');
  await ngo.page.goto('/ngo/donations');
  await expect(ngo.page.getByRole('link', { name: 'Chicken biryani' })).toBeVisible();

  await step('1. The donor signs in', async () => {
    await signIn(donor.page, 'donor@demo.test');
    await expect(donor.page).toHaveURL(/\/donor$/);
    await expect(donor.page.getByRole('heading', { name: /Welcome, Sana/ })).toBeVisible();
  });
  await step('2. The donor speaks, checks the form, and nothing is posted before confirming', async () => {
    const { page } = donor;
    const count = (await api(page, '/api/donations')).total;
    await page.getByRole('link', { name: /Donate using voice/ }).click();
    await page.getByRole('button', { name: 'Start speaking' }).click();
    await expect(page.getByText(SPOKEN)).toBeVisible();
    await page.getByRole('button', { name: 'Stop and fill in the form' }).click();
    await expect(page.getByRole('heading', { name: 'Check what we understood' })).toBeVisible();
    await expect(page.getByLabel('Item')).toHaveValue('Rice and chicken');
    await expect(page.getByLabel('Quantity')).toHaveValue('15');
    await expect(page.getByLabel('Pickup address')).toHaveValue('House 14, Block 5, Gulshan-e-Iqbal');
    await expect(page.getByLabel('Prepared at')).not.toHaveValue('');
    await expect(page.getByLabel('Safe to eat until')).not.toHaveValue('');
    await expect(page.getByLabel('Pick up before')).not.toHaveValue('');
    expect((await api(page, '/api/donations')).total).toBe(count);
  });
  await step('3. The donor adds a photo and posts the donation', async () => {
    const { page } = donor;
    await page.locator('input[type=file]').first().setInputFiles(await picture('#c98a45', 'dinner.jpg'));
    await expect(page.getByRole('button', { name: /Remove photo/ })).toBeVisible();
    await page.getByRole('button', { name: 'Confirm and post donation' }).click();
    await expect(page).toHaveURL(/\/donor\/donations\/[a-f\d]{24}/);
    id = page.url().match(/donations\/([a-f\d]{24})/)[1];
    await expect(page.getByRole('heading', { name: 'Rice and chicken', level: 1 })).toBeVisible();
    await expect(page.getByText('Waiting for an NGO').first()).toBeVisible();
  });
  await step('4. The NGO sees it at once, without the exact address', async () => {
    const { page } = ngo;
    await expect(page.getByRole('link', { name: 'Rice and chicken' }).first()).toBeVisible();
    await page.goto(`/ngo/donations/${id}`);
    await expect(page.getByText('Exact address opens after you accept')).toBeVisible();
    await expect(page.getByText('House 14, Block 5')).toHaveCount(0);
  });
  await step('5. The NGO accepts, and the donor sees it without reloading', async () => {
    await ngo.page.getByRole('button', { name: 'Accept donation' }).click();
    await expect(ngo.page.getByText('House 14, Block 5, Gulshan-e-Iqbal').first()).toBeVisible();
    await expect(donor.page.getByText('Accepted by NGO').first()).toBeVisible();
  });
  await step('6. The NGO matches it with a household', async () => {
    const { page } = ngo;
    await page.getByRole('button', { name: 'Match with a household' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Match with a household' });
    await dialog.getByRole('radio', { name: /Rukhsana Bibi/ }).check();
    await dialog.getByLabel(/How many/).fill('15');
    await dialog.getByRole('button', { name: 'Match 15 boxes' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText(/for Rukhsana Bibi/)).toBeVisible();
  });
  await step('7. The NGO chooses a volunteer', async () => {
    const { page } = ngo;
    await page.getByRole('button', { name: 'Choose a volunteer' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Choose a volunteer' });
    // Only verified, available volunteers are offered: Zainab is not verified and Usman is busy.
    await expect(dialog.getByRole('radio')).toHaveCount(2);
    await dialog.getByRole('radio', { name: /Hamza Raza/ }).check();
    await dialog.getByRole('button', { name: 'Ask this volunteer' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText('Volunteer assigned').first()).toBeVisible();
  });
  await step('8. The volunteer signs in on a phone and accepts', async () => {
    const { page } = volunteer;
    await signIn(page, 'volunteer@demo.test');
    await page.getByRole('listitem').filter({ hasText: 'Rice and chicken' }).getByRole('link').click();
    await expect(page.getByText('The exact address opens after you accept.').first()).toBeVisible();
    await page.getByRole('button', { name: 'Accept delivery' }).click();
    await expect(page.getByText('House 221, Street 4, Liaquatabad No. 4')).toBeVisible();
    const map = await page.getByRole('link', { name: 'Navigate' }).first().getAttribute('href');
    expect(map).toMatch(/^https:\/\/www\.google\.com\/maps\/dir/);
  });
  await step('9. The volunteer starts, shares a real position, and confirms the pickup with a photo', async () => {
    const { page, context } = volunteer;
    await ngo.page.goto('/ngo/deliveries');
    await page.getByRole('button', { name: 'Start trip to pickup' }).click();
    const card = ngo.page.getByRole('listitem').filter({ hasText: 'Rice and chicken' });
    await expect(card.getByText('Location not shared')).toBeVisible();
    await page.getByRole('switch', { name: 'Share my location' }).click();
    await expect(page.getByText('Position sent just now')).toBeVisible();
    await expect(card.getByText('Last position just now')).toBeVisible();
    const id2 = page.url().match(/tasks\/([a-f\d]{24})/)[1];
    expect((await api(ngo.page, `/api/assignments/${id2}`)).lastLocation).toMatchObject({ lat: 24.9205, lng: 67.0885 });
    await context.setGeolocation({ latitude: 24.921, longitude: 67.0901 });
    await expect(page.getByRole('button', { name: 'Confirm pickup' })).toBeDisabled();
    await page.locator('input[type=file]').setInputFiles(await picture('#6fa05c', 'pickup.jpg'));
    await page.getByRole('button', { name: 'Confirm pickup' }).click();
    await expect(page.getByRole('button', { name: 'Start delivery' })).toBeVisible();
    await expect(donor.page.getByText('Picked up').first()).toBeVisible();
  });
  await step('10. The volunteer leaves for the household', async () => {
    await volunteer.page.getByRole('button', { name: 'Start delivery' }).click();
    await expect(volunteer.page.getByRole('button', { name: 'Confirm delivery' })).toBeVisible();
  });
  await step('11. The volunteer uploads delivery proof', async () => {
    const { page } = volunteer;
    await page.locator('input[type=file]').setInputFiles(await picture('#31695a', 'door.jpg'));
    await page.getByRole('button', { name: 'Confirm delivery' }).click();
    await expect(page.getByText('Delivered. Thank you.')).toBeVisible();
    // The household's address closes again as soon as the delivery has ended.
    await expect(page.getByText('House 221, Street 4, Liaquatabad No. 4')).toHaveCount(0);
  });
  await step('12. The household confirms on a phone', async () => {
    const { page } = household;
    await signIn(page, 'beneficiary@demo.test');
    await page.getByRole('link', { name: 'Cooked food for the family' }).click();
    await expect(page.getByRole('heading', { name: 'Did everything arrive?' })).toBeVisible();
    await expect(page.getByAltText(/Photo of your delivery/).first()).toBeVisible();
    await page.getByRole('button', { name: 'Yes, I received it' }).click();
    await expect(page.getByText('Received', { exact: true }).first()).toBeVisible();
  });
  await step('13. The donor sees the completed delivery, without learning who received it', async () => {
    const { page } = donor;
    await expect(page.getByText('Completed', { exact: true }).first()).toBeVisible();
    const text = await page.locator('main').innerText();
    expect(text).toContain('household of 6');
    // Not on the screen, and not hidden in anything the server sent either.
    const everything = [text, ...sentToDonor].join('\n');
    expect(sentToDonor.length).toBeGreaterThan(10);
    for (const secret of ['Rukhsana', 'House 221', '0300 0000013']) expect(everything.includes(secret), secret).toBe(false);
  });
  await step('14. The admin sees the new totals', async () => {
    const after = (await api(admin.page, '/api/admin/overview')).totals;
    expect(after.donations).toBe(before.donations + 1);
    expect(after.completedDeliveries).toBe(before.completedDeliveries + 1);
    await admin.page.goto('/admin');
    await expect(admin.page.getByRole('link', { name: 'Completed deliveries' })).toBeVisible();
    await admin.page.goto(`/admin/donations/${id}`);
    await expect(admin.page.getByText('Donation completed').first()).toBeVisible();
    await expect(admin.page.locator('main')).not.toContainText('Rukhsana');
  });
  for (const p of [donor, ngo, volunteer, household, admin]) await p.context.close();
}

/* ------------------------------------------------------------------ Other journeys */

async function otherJourneys() {
  console.log('\nOther journeys');
  await check('A donor can type in Urdu and gets asked for what is missing', async () => {
    const { page, context } = await person();
    await signIn(page, 'bakery@demo.test');
    await page.goto('/donor/donate?mode=text');
    await page.getByLabel('What do you have?').fill('میرے پاس 10 ڈبے بریانی ہے، نارتھ ناظم آباد سے لے جائیں');
    await page.getByRole('button', { name: 'Fill in the form' }).click();
    await expect(page.getByLabel('Quantity')).toHaveValue('10');
    await expect(page.getByText(/details? still needed/)).toBeVisible();
    await page.getByRole('button', { name: 'Confirm and post donation' }).click();
    await expect(page).toHaveURL(/donate/);
    await expect(page.getByRole('alert').first()).toBeVisible();
    await context.close();
  });
  await check('A browser without speech recognition offers typing instead', async () => {
    const { page, context } = await person();
    await context.addInitScript(() => {
      delete window.SpeechRecognition;
      delete window.webkitSpeechRecognition;
    });
    await signIn(page, 'donor@demo.test');
    await page.goto('/donor/donate');
    await expect(page.getByText('This browser cannot listen')).toBeVisible();
    await page.getByRole('button', { name: 'Type instead' }).click();
    await expect(page.getByLabel('What do you have?')).toBeVisible();
    await context.close();
  });
  await check('New people can register in every role, and NGOs wait for an admin', async () => {
    const basics = async (page, name, email) => {
      await page.getByLabel(/full name/i).fill(name);
      await page.getByLabel('Email').fill(email);
      await page.getByLabel('Phone').fill('0300 1234567');
      await page.getByLabel('Password').fill('Secret123');
    };
    const submit = (page) => page.locator('form button[type=submit]').click();

    const donor = await person();
    await donor.page.goto('/register?role=donor');
    await basics(donor.page, 'Test Donor', 'donor@example.org');
    await submit(donor.page);
    await expect(donor.page).toHaveURL(/\/donor$/);
    await donor.context.close();

    const volunteer = await person();
    await volunteer.page.goto('/register?role=volunteer');
    await basics(volunteer.page, 'Test Volunteer', 'volunteer@example.org');
    await volunteer.page.getByLabel('How will you travel?').selectOption('bicycle');
    await volunteer.page.getByText('Clifton', { exact: true }).click();
    await submit(volunteer.page);
    await expect(volunteer.page.getByText('Waiting for verification')).toBeVisible();
    await volunteer.context.close();

    const home = await person();
    await home.page.goto('/register?role=beneficiary');
    await basics(home.page, 'Test Household', 'home@example.org');
    await home.page.getByLabel('People in your household').fill('4');
    await home.page.getByLabel('Area').selectOption({ label: 'Clifton' });
    await home.page.getByLabel('Home address').fill('Flat 3, Block 2');
    await submit(home.page);
    await expect(home.page).toHaveURL(/\/beneficiary$/);
    await home.context.close();

    const admin = await person();
    await signIn(admin.page, 'admin@demo.test');
    const { page, context } = await person();
    await page.goto('/register?role=ngo');
    await basics(page, 'Test Owner', 'owner@example.org');
    await page.getByLabel('Organisation name').fill('Test Kitchen Trust');
    await page.getByLabel('Registration number').fill('TKT-77');
    await page.getByLabel('Office address').fill('Office 1, Block 2, Clifton');
    await page.getByText('Clifton', { exact: true }).click();
    await submit(page);
    await expect(page.getByText('Your organisation is waiting for verification')).toBeVisible();
    await admin.page.goto('/admin/verifications');
    await admin.page.getByRole('link', { name: 'Test Kitchen Trust' }).click();
    await admin.page.getByRole('button', { name: 'Verify', exact: true }).click();
    await admin.page.getByRole('alertdialog').getByRole('button', { name: 'Verify', exact: true }).click();
    // The NGO's open page changes by itself.
    await expect(page.getByText('Your organisation is waiting for verification')).toHaveCount(0);
    await admin.context.close();
    await context.close();
  });
  await check('A household asks for help, an NGO reviews it, and contact details open only then', async () => {
    const home = await person({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await signIn(home.page, 'beneficiary2@demo.test');
    await home.page.goto('/beneficiary/new');
    await home.page.getByRole('button', { name: 'Send request' }).click();
    await expect(home.page.getByText('Choose what you need')).toBeVisible();
    await home.page.getByText('Cooked meals', { exact: true }).click();
    await home.page.getByLabel('In your own words').fill('Lunch for tomorrow');
    await home.page.getByLabel('Quantity').fill('4');
    await home.page.getByText('This week', { exact: true }).click();
    await home.page.getByRole('button', { name: 'Send request' }).click();
    await expect(home.page.getByRole('heading', { name: 'Lunch for tomorrow' })).toBeVisible();
    const ngo = await person();
    await signIn(ngo.page, 'ngo@demo.test');
    await ngo.page.goto('/ngo/requests');
    await ngo.page.getByRole('link', { name: 'Lunch for tomorrow' }).click();
    await expect(ngo.page.getByText('Flat 12')).toHaveCount(0);
    await ngo.page.getByRole('button', { name: 'Start review' }).click();
    await expect(ngo.page.getByText('Flat 12, Block 18, Gulistan-e-Johar')).toBeVisible();
    await ngo.page.getByRole('button', { name: 'Approve request' }).click();
    await expect(home.page.getByText('Approved').first()).toBeVisible();
    await home.context.close();
    await ngo.context.close();
  });
  await check('A household reports a missing item, and the admin resolves it', async () => {
    const { page, context } = await person();
    await signIn(page, 'beneficiary@demo.test');
    await page.getByRole('link', { name: 'Lunch for six' }).click();
    await page.getByRole('button', { name: 'Something is wrong' }).click();
    await page.getByText('Something was missing').click();
    await page.getByLabel('Tell us more').fill('Two boxes were missing');
    await page.getByRole('button', { name: 'Send report' }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
    const admin = await person();
    await signIn(admin.page, 'admin@demo.test');
    await admin.page.goto('/admin/complaints');
    await admin.page.getByRole('link', { name: /Missing items in delivery/ }).click();
    await expect(admin.page.getByText('Two boxes were missing')).toBeVisible();
    await admin.page.getByText('Resolved', { exact: true }).click();
    await admin.page.getByLabel('Outcome').fill('Two more boxes were sent.');
    await admin.page.getByRole('button', { name: 'Save' }).click();
    await page.goto('/reports');
    await expect(page.getByText('Two more boxes were sent.')).toBeVisible();
    await admin.context.close();
    await context.close();
  });
  await check('A volunteer switches availability and reports a delivery that cannot be completed', async () => {
    const { page, context } = await person({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await signIn(page, 'volunteer@demo.test');
    await page.getByRole('radio', { name: 'Busy' }).click();
    await expect(page.getByText('Nobody asks you for new ones')).toBeVisible();
    await page.getByRole('radio', { name: 'Available' }).click();
    await page.getByRole('link', { name: /See and accept/ }).first().click();
    await page.getByRole('button', { name: 'Accept delivery' }).click();
    await page.getByRole('button', { name: 'I cannot complete this delivery' }).click();
    await page.getByRole('dialog').getByRole('radio', { name: 'Vehicle problem' }).check({ force: true });
    await page.getByRole('button', { name: 'End this delivery' }).click();
    await expect(page.getByText('Vehicle problem')).toBeVisible();
    await context.close();
  });
  await check('An invited colleague joins the NGO team with a link', async () => {
    const owner = await person();
    await signIn(owner.page, 'ngo2@demo.test');
    await owner.page.goto('/ngo/team');
    await owner.page.getByLabel('Their email').fill('colleague@example.org');
    await owner.page.getByRole('button', { name: 'Create invitation link' }).click();
    const link = await owner.page.getByText(/\/join\//).innerText();
    const { page, context } = await person();
    await page.goto(link);
    await page.getByLabel('Full name').fill('New Colleague');
    await page.getByLabel('Phone').fill('0300 7654321');
    await page.getByLabel('Choose a password').fill('Secret123');
    await page.getByRole('button', { name: /Join/ }).click();
    await expect(page).toHaveURL(/\/ngo$/);
    await owner.context.close();
    await context.close();
  });
  await check('Roles cannot open each other’s pages', async () => {
    const { page, context } = await person();
    await page.goto('/admin');
    await expect(page).toHaveURL(/login/);
    await signIn(page, 'donor@demo.test');
    for (const url of ['/admin', '/ngo/donations', '/volunteer', '/beneficiary']) {
      await page.goto(url);
      await expect(page).toHaveURL(/\/donor$/);
    }
    const refused = await Promise.all(['/api/admin/overview', '/api/requests', '/api/volunteers'].map((u) => page.request.get(u).then((r) => r.status())));
    expect(refused).toEqual([403, 403, 403]);
    await context.close();
  });
}

/* ------------------------------------------------------------------ Every page, every size */

const PAGES = {
  public: { email: null, start: ['/', '/login', '/register', '/register?role=ngo', '/register?role=volunteer', '/register?role=beneficiary', '/privacy', '/food-safety'] },
  donor: { email: 'hall@demo.test', start: ['/donor', '/donor/donate', '/donor/donate?mode=form', '/donor/donations', '/donor/donations?view=closed', '/donor/ngos', '/notifications', '/account', '/reports'] },
  ngo: { email: 'ngo@demo.test', start: ['/ngo', '/ngo/donations', '/ngo/donations?view=active', '/ngo/donations?view=closed', '/ngo/requests', '/ngo/requests?view=approved', '/ngo/deliveries', '/ngo/deliveries?view=closed', '/ngo/volunteers', '/ngo/volunteers?view=pending', '/ngo/impact', '/ngo/team', '/ngo/organisation', '/account'] },
  volunteer: { email: 'volunteer2@demo.test', start: ['/volunteer', '/volunteer/history', '/volunteer/verification', '/account'] },
  beneficiary: { email: 'beneficiary3@demo.test', start: ['/beneficiary', '/beneficiary/new', '/beneficiary/requests', '/beneficiary/requests?view=closed', '/account'] },
  admin: { email: 'admin@demo.test', start: ['/admin', '/admin/verifications', '/admin/verifications?kind=volunteers', '/admin/users', '/admin/roles', '/admin/donations', '/admin/requests', '/admin/deliveries', '/admin/complaints', '/admin/reports', '/admin/categories', '/admin/areas', '/admin/audit', '/admin/settings', '/account'] },
};
const SIZES = { phone: { width: 360, height: 780 }, tablet: { width: 820, height: 1180 }, desktop: { width: 1440, height: 900 } };

/** Detail pages differ only in the id, so one of each kind is enough. */
const shape = (url) => url.replace(/[a-f\d]{24}/g, ':id').replace(/\?.*$/, '');

async function everyPage() {
  console.log('\nEvery page of every role: no dead links, no errors, no sideways scrolling, accessible');
  for (const [role, { email, start }] of Object.entries(PAGES)) {
    await check(`${role} pages`, async () => {
      const faults = [];
      const { page, context } = await person();
      if (email) await signIn(page, email);
      const queue = [...start];
      const seen = new Set(start.map((u) => (u.includes('?') ? u : shape(u))));
      let visited = 0;
      while (queue.length) {
        const url = queue.shift();
        visited++;
        for (const [size, viewport] of Object.entries(SIZES)) {
          await page.setViewportSize(viewport);
          await page.goto(url);
          await expect(page.locator('h1').first()).toBeVisible();
          await page.waitForLoadState('networkidle').catch(() => undefined);
          const facts = await page.evaluate(() => ({
            wide: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            title: document.title,
            lost: document.body.innerText.includes('This page does not exist'),
            broken: [...document.images].filter((i) => i.complete && i.naturalWidth === 0 && !/openstreetmap/.test(i.src)).map((i) => i.src),
          }));
          if (facts.lost) faults.push(`${url} is a dead link`);
          if (facts.wide > 1) faults.push(`${url} scrolls sideways by ${facts.wide}px on ${size}`);
          if (!facts.title) faults.push(`${url} has no title`);
          for (const src of facts.broken) faults.push(`${url} has a broken picture ${src}`);
          if (size !== 'tablet') {
            const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('.leaflet-container').analyze();
            for (const v of violations) faults.push(`${url} on ${size}: ${v.id} (${v.nodes.length}x) ${v.nodes[0].target} ${v.nodes[0].failureSummary?.split('\n')[1]?.trim() ?? ''}`);
          }
        }
        const links = await page.evaluate(() => [...document.querySelectorAll('a[href^="/"]')].map((a) => a.getAttribute('href')).filter((h) => !h.startsWith('/api')));
        for (const link of links) {
          const kind = shape(link);
          if (seen.has(kind) || seen.has(link)) continue;
          seen.add(kind);
          queue.push(link);
        }
      }
      await context.close();
      if (faults.length) throw new Error([`${faults.length} faults on ${visited} pages:`, ...new Set(faults)].join('\n'));
      results.at(-1) && (results.pages = (results.pages ?? 0) + visited);
    });
  }
}

/* ------------------------------------------------------------------ Run */

// E2E_ONLY=demo, journeys or pages runs one part.
const only = process.env.E2E_ONLY;
mkdirSync(OUTPUT, { recursive: true });
console.log('Building and starting the app with a temporary database');
build();
const server = await startServer();
const executablePath = process.env.E2E_CHROME;
const args = process.getuid?.() === 0 ? ['--no-sandbox'] : [];
browser = await chromium.launch(executablePath ? { executablePath, args } : { channel: 'chrome', args }).catch(() => chromium.launch({ args }));
let failed = false;
try {
  if (!only || only === 'demo') await demonstration();
  if (!only || only === 'journeys') await otherJourneys();
  if (!only || only === 'pages') await everyPage();
} catch {
  failed = true;
} finally {
  await browser.close();
  await server.stop();
}
await check('No errors in the browser console and no server faults', async () => {
  if (problems.length) throw new Error([...new Set(problems)].slice(0, 20).join('\n'));
});
const bad = results.filter((r) => !r.ok);
console.log(`\n${results.length - bad.length} of ${results.length} checks passed${results.pages ? `, ${results.pages} pages visited in three sizes` : ''}.`);
process.exit(failed || bad.length ? 1 : 0);
