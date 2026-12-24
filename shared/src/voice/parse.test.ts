import { describe, expect, it } from 'vitest';
import { parseDonationText, isGrounded, numbersIn } from './parse';

// Friday 25 December 2026, 14:00 in Karachi
const now = new Date('2026-12-25T09:00:00Z');
const parse = (t: string, at = now) => parseDonationText(t, { now: at, timeZone: 'Asia/Karachi' });
const local = (iso: string | null) =>
  iso &&
  new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Karachi', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .format(new Date(iso))
    .replace(', ', ' ');

describe('the example from the brief', () => {
  const r = parse('I have 15 food boxes available. Rice, chicken and vegetables. They are freshly prepared. Pickup from Gulshan-e-Iqbal Karachi before 7 PM.');
  it('extracts what was said', () => {
    expect(r.draft.itemName.value).toBe('Rice, chicken and vegetables');
    expect(r.draft.categorySlug.value).toBe('cooked-meals');
    expect(r.draft.quantity.value).toEqual({ amount: 15, unit: 'boxes' });
    expect(r.draft.boxes.value).toBe(15);
    expect(r.draft.condition.value).toBe('freshly_prepared');
    expect(r.draft.pickupAddress.value).toBe('Gulshan-e-Iqbal Karachi');
    expect(r.draft.areaSlug.value).toBe('gulshan-e-iqbal');
    expect(local(r.draft.pickupBy.value)).toBe('25/12 19:00');
    expect(r.language).toBe('en');
  });
  it('never invents preparation or safe-until times', () => {
    expect(r.draft.preparedAt.value).toBeNull();
    expect(r.draft.safeUntil.value).toBeNull();
    expect(r.missing).toEqual(['preparedAt', 'safeUntil']);
  });
  it('shows the words each value came from', () => {
    expect(r.draft.quantity.evidence).toBe('15 food boxes');
    expect(r.draft.pickupBy.evidence).toBe('7 PM');
  });
});

describe('English', () => {
  it('reads ranges, relative times, servings and big pots', () => {
    const r = parse('We cooked two daigs of beef pulao an hour ago, enough for 150 people. Safe until 11 pm. Collect from Royal Marquee, Shahrah-e-Faisal between 9 and 10:30 pm');
    expect(r.draft.itemName.value).toBe('Beef pulao');
    expect(r.draft.quantity.value).toEqual({ amount: 2, unit: 'pots' });
    expect(r.draft.servings.value).toBe(150);
    expect(local(r.draft.preparedAt.value)).toBe('25/12 13:00');
    expect(local(r.draft.safeUntil.value)).toBe('25/12 23:00');
    expect(local(r.draft.pickupStart.value)).toBe('25/12 21:00');
    expect(local(r.draft.pickupBy.value)).toBe('25/12 22:30');
    expect(r.draft.pickupAddress.value).toBe('Royal Marquee, Shahrah-e-Faisal');
  });
  it('reads number words', () => {
    const r = parse('twenty-five packets of biscuits, sealed, expiry 15 March 2027, pick up from shop 4, Tariq Road by 8pm');
    expect(r.draft.quantity.value).toEqual({ amount: 25, unit: 'packs' });
    expect(r.draft.categorySlug.value).toBe('bakery');
    expect(r.draft.condition.value).toBe('sealed');
    expect(local(r.draft.safeUntil.value)).toBe('15/03 23:59');
    expect(r.draft.areaSlug.value).toBe('pechs');
    expect(r.draft.pickupAddress.value).toBe('shop 4, Tariq Road');
    expect(local(r.draft.pickupBy.value)).toBe('25/12 20:00');
  });
  it('keeps countable items without a unit', () => {
    const r = parse('50 blankets, brand new, pickup from Clifton Block 5 tomorrow by 5pm');
    expect(r.draft.quantity.value).toEqual({ amount: 50, unit: 'pieces' });
    expect(r.draft.categorySlug.value).toBe('clothing-bedding');
    expect(r.draft.condition.value).toBe('new');
    expect(local(r.draft.pickupBy.value)).toBe('26/12 17:00');
    expect(r.missing).toEqual([]);
  });
  it('separates packaging from quantity', () => {
    const r = parse('20 kg of uncooked rice packed in 4 bags. Collect from Saddar before 6 pm. Best before 01/08/2027');
    expect(r.draft.quantity.value).toEqual({ amount: 20, unit: 'kg' });
    expect(r.draft.boxes.value).toBe(4);
    expect(r.draft.categorySlug.value).toBe('groceries');
    expect(local(r.draft.safeUntil.value)).toBe('01/08 23:59');
  });
  it('does not guess a day when the time has passed', () => {
    const r = parse('10 boxes of biryani, pickup from Nazimabad before 1 pm');
    expect(r.draft.pickupBy.value).toBeNull();
    expect(r.draft.pickupBy.note).toMatch(/already passed/);
    expect(r.missing).toContain('pickupBy');
  });
  it('flags times without am or pm', () => {
    const r = parse('12 lunch boxes, daal chawal, pickup from Landhi before 7');
    expect(local(r.draft.pickupBy.value)).toBe('25/12 19:00');
    expect(r.draft.pickupBy.confidence).toBe('check');
  });
  it('keeps vague times empty but explains why', () => {
    const r = parse('30 packets of qorma cooked this morning. Pick up from Malir before 5 pm.');
    expect(r.draft.preparedAt.value).toBeNull();
    expect(r.draft.preparedAt.note).toContain('this morning');
  });
  it('asks for a deadline when only a start time was given', () => {
    const r = parse('40 sandwiches. Pickup at 6 pm from Bahadurabad.');
    expect(local(r.draft.pickupStart.value)).toBe('25/12 18:00');
    expect(r.draft.pickupBy.value).toBeNull();
  });
  it('returns nothing for vague input', () => {
    const r = parse('Some extra stuff from our event');
    expect(r.draft.quantity.value).toBeNull();
    expect(r.draft.itemName.value).toBeNull();
    expect(r.draft.pickupAddress.value).toBeNull();
    expect(r.missing).toContain('itemName');
  });
  it('reads safe-for durations', () => {
    const r = parse('8 trays of pasta, refrigerated, safe for 6 hours, prepared at 11 am, collect from DHA phase 6 within 3 hours');
    expect(local(r.draft.safeUntil.value)).toBe('25/12 20:00');
    expect(local(r.draft.preparedAt.value)).toBe('25/12 11:00');
    expect(local(r.draft.pickupBy.value)).toBe('25/12 17:00');
    expect(r.draft.condition.value).toBe('refrigerated');
    expect(r.draft.areaSlug.value).toBe('dha');
  });
  it('handles 7 p.m. with dots', () => {
    const r = parse('15 boxes of chicken biryani. Pickup from Korangi before 7 p.m. Freshly cooked.');
    expect(r.draft.itemName.value).toBe('Chicken biryani');
    expect(local(r.draft.pickupBy.value)).toBe('25/12 19:00');
    expect(r.draft.condition.value).toBe('freshly_prepared');
  });
  it('accepts dishes it does not know, marked for checking', () => {
    const r = parse('12 boxes of hyderabadi khatti macchi from house 12 Gulberg before 9 pm');
    expect(r.draft.itemName.confidence).toBe('check');
    expect(r.draft.itemName.value).toBe('Hyderabadi khatti macchi');
  });
});

describe('Urdu', () => {
  it('reads Urdu script', () => {
    const r = parse('میرے پاس چکن بریانی کے پندرہ ڈبے ہیں۔ کھانا تازہ ہے۔ گلشن اقبال سے شام سات بجے سے پہلے لے جائیں۔');
    expect(r.language).toBe('ur');
    expect(r.draft.itemName.value).toBe('Chicken biryani');
    expect(r.draft.quantity.value).toEqual({ amount: 15, unit: 'boxes' });
    expect(r.draft.condition.value).toBe('freshly_prepared');
    expect(r.draft.areaSlug.value).toBe('gulshan-e-iqbal');
    expect(r.draft.pickupAddress.value).toBe('گلشن اقبال');
    expect(local(r.draft.pickupBy.value)).toBe('25/12 19:00');
    expect(r.draft.safeUntil.value).toBeNull();
  });
  it('reads Urdu digits, fractions and past times', () => {
    const r = parse('۲۰ کلو چاول اور دال پکائی ہے، دو گھنٹے پہلے تیار ہوئی۔ ناظم آباد سے رات ساڑھے نو بجے تک اٹھا لیں');
    expect(r.draft.quantity.value).toEqual({ amount: 20, unit: 'kg' });
    expect(local(r.draft.preparedAt.value)).toBe('25/12 12:00');
    expect(local(r.draft.pickupBy.value)).toBe('25/12 21:30');
    expect(r.draft.areaSlug.value).toBe('nazimabad');
  });
});

describe('Roman Urdu', () => {
  it('reads Roman Urdu', () => {
    const r = parse('Mere paas 20 kilo chawal hain, Nazimabad se kal subah 11 baje tak utha lein');
    expect(r.language).toBe('roman-ur');
    expect(r.draft.itemName.value).toBe('Rice');
    expect(r.draft.categorySlug.value).toBe('groceries');
    expect(r.draft.quantity.value).toEqual({ amount: 20, unit: 'kg' });
    expect(r.draft.areaSlug.value).toBe('nazimabad');
    expect(local(r.draft.pickupBy.value)).toBe('26/12 11:00');
  });
  it('reads Roman Urdu numbers only next to a unit', () => {
    const r = parse('das dabbe biryani ke hain, taza khana hai, North Karachi se shaam 6 baje se pehle le jayen');
    expect(r.draft.quantity.value).toEqual({ amount: 10, unit: 'boxes' });
    expect(r.draft.areaSlug.value).toBe('north-karachi');
    expect(local(r.draft.pickupBy.value)).toBe('25/12 18:00');
    const english = parse('Please do pick up the food from Clifton before 8 pm');
    expect(english.draft.quantity.value).toBeNull();
  });
});

describe('places without the word "from"', () => {
  it('reads an address straight after "pickup"', () => {
    const r = parse('200 ration bags. Pickup Korangi industrial area warehouse 5 between 10 am and 4 pm tomorrow');
    expect(r.draft.pickupAddress.value).toBe('Korangi industrial area warehouse 5');
    expect(local(r.draft.pickupStart.value)).toBe('26/12 10:00');
    expect(local(r.draft.pickupBy.value)).toBe('26/12 16:00');
  });
  it('stops at the Urdu postposition', () => {
    const r = parse('30 dabbe chicken biryani ke hain jo 12 baje bane the, pickup Bahadurabad char minar chowrangi ke pass se 5 baje se pehle');
    expect(r.draft.pickupAddress.value).toBe('Bahadurabad char minar chowrangi');
    expect(local(r.draft.preparedAt.value)).toBe('25/12 12:00');
    expect(local(r.draft.pickupBy.value)).toBe('25/12 17:00');
  });
  it('drops the Urdu word for address', () => {
    const r = parse('40 پیکٹ کھانا، ابھی بنا ہے، پتہ دکان نمبر 5 طارق روڈ، رات نو بجے سے پہلے لے جائیں');
    expect(r.draft.pickupAddress.value).toBe('دکان نمبر 5 طارق روڈ');
    expect(local(r.draft.preparedAt.value)).toBe('25/12 14:00');
  });
});

describe('grounding helpers used to check AI output', () => {
  it('accepts only words that were said', () => {
    expect(isGrounded('15 food boxes', 'I have 15 food boxes, thanks')).toBe(true);
    expect(isGrounded('safe until 10 PM', 'I have 15 food boxes')).toBe(false);
    expect(isGrounded('', 'anything')).toBe(false);
  });
  it('reads numbers in words and digits', () => {
    expect([...numbersIn('two hundred and fifty meals in 12 boxes')]).toEqual(expect.arrayContaining([250, 12]));
    expect([...numbersIn('پندرہ ڈبے')]).toContain(15);
  });
});
