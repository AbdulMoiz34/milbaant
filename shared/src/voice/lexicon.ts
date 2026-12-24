import type { Condition, Unit } from '../catalog';
import { plain } from './normalize';

/* ------------------------------------------------------------------ Numbers */

const ENGLISH: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11,
  twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const URDU: Record<string, number> = {
  'ایک': 1, 'دو': 2, 'تین': 3, 'چار': 4, 'پانچ': 5, 'چھ': 6, 'چھے': 6, 'چھہ': 6, 'سات': 7, 'آٹھ': 8, 'نو': 9, 'دس': 10,
  'گیارہ': 11, 'بارہ': 12, 'تیرہ': 13, 'چودہ': 14, 'پندرہ': 15, 'سولہ': 16, 'سترہ': 17, 'اٹھارہ': 18, 'انیس': 19,
  'بیس': 20, 'اکیس': 21, 'بائیس': 22, 'تئیس': 23, 'چوبیس': 24, 'پچیس': 25, 'تیس': 30, 'پینتیس': 35, 'چالیس': 40,
  'پینتالیس': 45, 'پچاس': 50, 'پچپن': 55, 'ساٹھ': 60, 'ستر': 70, 'پچھتر': 75, 'اسی': 80, 'نوے': 90,
};
/** Only trusted directly before a unit or "baje", because several look like English words. */
const ROMAN: Record<string, number> = {
  ek: 1, aik: 1, do: 2, teen: 3, tin: 3, char: 4, chaar: 4, panch: 5, paanch: 5, chay: 6, chhe: 6, cheh: 6, chah: 6,
  saat: 7, sat: 7, aath: 8, ath: 8, nau: 9, das: 10, dus: 10, gyarah: 11, gyara: 11, barah: 12, bara: 12, terah: 13,
  tera: 13, chaudah: 14, chauda: 14, pandrah: 15, pandra: 15, solah: 16, sola: 16, satrah: 17, satra: 17,
  atharah: 18, athara: 18, unnees: 19, bees: 20, pachees: 25, pachis: 25, tees: 30, paintees: 35, chalees: 40,
  chalis: 40, paintalees: 45, pachaas: 50, pachas: 50, sattar: 70, assi: 80, nabbay: 90,
};

const byKey = (o: Record<string, number>) => new Map(Object.entries(o).map(([k, v]) => [plain(k), v]));
export const ENGLISH_NUMBERS = byKey(ENGLISH);
export const URDU_NUMBERS = byKey(URDU);
export const ROMAN_NUMBERS = byKey(ROMAN);
export const HUNDRED = new Set(['hundred', 'sau', plain('سو')]);
export const THOUSAND = new Set(['thousand', 'hazar', 'hazaar', plain('ہزار')]);
export const DOZEN = new Set(['dozen', 'darjan', plain('درجن')]);

export function hourWords(): string[] {
  const pick = (m: Map<string, number>) => [...m].filter(([, v]) => v >= 1 && v <= 12).map(([k]) => k);
  return [...pick(ENGLISH_NUMBERS), ...pick(URDU_NUMBERS), ...pick(ROMAN_NUMBERS)];
}
export function hourValue(word: string): number {
  if (/^\d+$/.test(word)) return Number(word);
  return ENGLISH_NUMBERS.get(word) ?? URDU_NUMBERS.get(word) ?? ROMAN_NUMBERS.get(word) ?? NaN;
}

/* ------------------------------------------------------------------ Units */

export const UNIT_WORDS: Record<Unit, string[]> = {
  boxes: ['box', 'boxes', 'boxs', 'container', 'containers', 'carton', 'cartons', 'dabba', 'dabbe', 'dabbay', 'dabbey', 'dabay', 'daba', 'dabe', 'dabbon', 'ڈبہ', 'ڈبا', 'ڈبے', 'ڈبوں', 'باکس', 'باکسز', 'بکس'],
  packs: ['pack', 'packs', 'packet', 'packets', 'pkt', 'pkts', 'parcel', 'parcels', 'پیکٹ', 'پیکٹس', 'پیکٹوں', 'پیک', 'پارسل'],
  meals: ['meal', 'meals', 'portion', 'portions', 'serving', 'servings', 'plate', 'plates', 'thali', 'پلیٹ', 'پلیٹیں', 'پلیٹوں'],
  kg: ['kg', 'kgs', 'kilo', 'kilos', 'kilogram', 'kilograms', 'کلو', 'کلوگرام', 'کلو گرام'],
  litres: ['litre', 'litres', 'liter', 'liters', 'ltr', 'ltrs', 'لیٹر'],
  bags: ['bag', 'bags', 'sack', 'sacks', 'thaila', 'thaile', 'thailay', 'thailiyan', 'bori', 'boriyan', 'تھیلا', 'تھیلے', 'تھیلی', 'تھیلیاں', 'بوری', 'بوریاں', 'بیگ', 'بیگز'],
  trays: ['tray', 'trays', 'ٹرے', 'ٹرے'],
  pieces: ['piece', 'pieces', 'pcs', 'pc', 'item', 'items', 'adad', 'عدد', 'پیس'],
  pots: ['daig', 'daigs', 'daigain', 'daigen', 'deg', 'degs', 'degain', 'cauldron', 'cauldrons', 'pot', 'pots', 'دیگ', 'دیگیں', 'دیگوں'],
};

/** Words that show the number is about people, not the quantity. */
export const PEOPLE_WORDS = ['people', 'persons', 'person', 'guests', 'guest', 'log', 'logon', 'logo', 'afraad', 'afrad', 'bando', 'bandon', 'لوگ', 'لوگوں', 'افراد', 'بندوں', 'مہمانوں'];

/* ------------------------------------------------------------------ Items */

export interface ItemEntry {
  name: string;
  category: string;
  words: string[];
  /** Raw ingredients that are cooked food only when the speaker says so. */
  raw?: boolean;
}

export const ITEMS: ItemEntry[] = [
  // Cooked dishes
  { name: 'biryani', category: 'cooked-meals', words: ['biryani', 'biriyani', 'biriani', 'biryanis', 'بریانی'] },
  { name: 'pulao', category: 'cooked-meals', words: ['pulao', 'pulav', 'pilau', 'palao', 'pulaw', 'پلاؤ', 'پلاو'] },
  { name: 'karahi', category: 'cooked-meals', words: ['karahi', 'karhai', 'کڑاہی', 'کڑھائی'] },
  { name: 'qorma', category: 'cooked-meals', words: ['qorma', 'korma', 'قورمہ', 'قورما'] },
  { name: 'haleem', category: 'cooked-meals', words: ['haleem', 'halim', 'حلیم'] },
  { name: 'nihari', category: 'cooked-meals', words: ['nihari', 'نہاری'] },
  { name: 'curry', category: 'cooked-meals', words: ['curry', 'salan', 'سالن'] },
  { name: 'kebabs', category: 'cooked-meals', words: ['kebab', 'kebabs', 'kabab', 'kababs', 'kabob', 'کباب'] },
  { name: 'tikka', category: 'cooked-meals', words: ['tikka', 'ٹکہ', 'تکہ'] },
  { name: 'roti', category: 'cooked-meals', words: ['roti', 'rotis', 'rotiyan', 'chapati', 'chapatis', 'روٹی', 'روٹیاں'] },
  { name: 'naan', category: 'cooked-meals', words: ['naan', 'naans', 'نان'] },
  { name: 'parathas', category: 'cooked-meals', words: ['paratha', 'parathas', 'پراٹھا', 'پراٹھے'] },
  { name: 'samosas', category: 'cooked-meals', words: ['samosa', 'samosas', 'samosay', 'سموسہ', 'سموسے'] },
  { name: 'pakoras', category: 'cooked-meals', words: ['pakora', 'pakoras', 'pakoray', 'پکوڑے', 'پکوڑا'] },
  { name: 'halwa puri', category: 'cooked-meals', words: ['halwa puri', 'halwa poori', 'حلوہ پوری'] },
  { name: 'pasta', category: 'cooked-meals', words: ['pasta', 'macaroni', 'پاستا'] },
  { name: 'noodles', category: 'cooked-meals', words: ['noodles', 'chowmein', 'نوڈلز'] },
  { name: 'burgers', category: 'cooked-meals', words: ['burger', 'burgers', 'برگر'] },
  { name: 'pizza', category: 'cooked-meals', words: ['pizza', 'pizzas', 'پیزا'] },
  { name: 'sandwiches', category: 'cooked-meals', words: ['sandwich', 'sandwiches', 'سینڈوچ'] },
  { name: 'soup', category: 'cooked-meals', words: ['soup', 'سوپ'] },
  { name: 'kheer', category: 'cooked-meals', words: ['kheer', 'کھیر'] },
  { name: 'zarda', category: 'cooked-meals', words: ['zarda', 'زردہ'] },
  { name: 'salad', category: 'cooked-meals', words: ['salad', 'سلاد'] },
  // Ingredients that are often part of a cooked meal
  { name: 'rice', category: 'groceries', raw: true, words: ['rice', 'chawal', 'چاول'] },
  { name: 'lentils', category: 'groceries', raw: true, words: ['daal', 'dal', 'lentils', 'lentil', 'دال', 'دالیں'] },
  { name: 'chickpeas', category: 'groceries', raw: true, words: ['chana', 'channa', 'chickpeas', 'چنے', 'چنا'] },
  { name: 'vegetables', category: 'fruit-vegetables', raw: true, words: ['vegetables', 'vegetable', 'veggies', 'sabzi', 'sabziyan', 'سبزی', 'سبزیاں', 'سبزیوں'] },
  { name: 'chicken', category: 'cooked-meals', raw: true, words: ['chicken', 'murgh', 'murghi', 'چکن', 'مرغی', 'مرغ'] },
  { name: 'beef', category: 'cooked-meals', raw: true, words: ['beef', 'بیف'] },
  { name: 'mutton', category: 'cooked-meals', raw: true, words: ['mutton', 'مٹن'] },
  { name: 'meat', category: 'cooked-meals', raw: true, words: ['meat', 'gosht', 'گوشت'] },
  { name: 'fish', category: 'cooked-meals', raw: true, words: ['fish', 'machli', 'مچھلی'] },
  { name: 'eggs', category: 'groceries', raw: true, words: ['egg', 'eggs', 'anday', 'انڈے', 'انڈا'] },
  // Bakery
  { name: 'bread', category: 'bakery', words: ['bread', 'breads', 'loaves', 'double roti', 'ڈبل روٹی', 'بریڈ'] },
  { name: 'buns', category: 'bakery', words: ['bun', 'buns'] },
  { name: 'cakes', category: 'bakery', words: ['cake', 'cakes', 'کیک'] },
  { name: 'pastries', category: 'bakery', words: ['pastry', 'pastries', 'croissants', 'پیسٹری'] },
  { name: 'biscuits', category: 'bakery', words: ['biscuit', 'biscuits', 'cookies', 'rusk', 'بسکٹ'] },
  // Fruit and vegetables
  { name: 'fruit', category: 'fruit-vegetables', words: ['fruit', 'fruits', 'phal', 'پھل'] },
  { name: 'apples', category: 'fruit-vegetables', words: ['apple', 'apples', 'سیب'] },
  { name: 'bananas', category: 'fruit-vegetables', words: ['banana', 'bananas', 'kelay', 'کیلے'] },
  { name: 'oranges', category: 'fruit-vegetables', words: ['orange', 'oranges', 'kinnow', 'مالٹے', 'کینو'] },
  { name: 'mangoes', category: 'fruit-vegetables', words: ['mango', 'mangoes', 'mangos'] },
  { name: 'potatoes', category: 'fruit-vegetables', words: ['potato', 'potatoes', 'aloo', 'آلو'] },
  { name: 'onions', category: 'fruit-vegetables', words: ['onion', 'onions', 'pyaz', 'پیاز'] },
  { name: 'tomatoes', category: 'fruit-vegetables', words: ['tomato', 'tomatoes', 'tamatar', 'ٹماٹر'] },
  // Groceries
  { name: 'flour', category: 'groceries', words: ['flour', 'atta', 'aata', 'آٹا', 'آٹے'] },
  { name: 'sugar', category: 'groceries', words: ['sugar', 'cheeni', 'chini', 'چینی'] },
  { name: 'cooking oil', category: 'groceries', words: ['cooking oil', 'oil', 'تیل'] },
  { name: 'ghee', category: 'groceries', words: ['ghee', 'گھی'] },
  { name: 'ration', category: 'groceries', words: ['ration', 'rations', 'rashan', 'groceries', 'grocery', 'راشن'] },
  { name: 'dates', category: 'groceries', words: ['khajoor', 'dates', 'کھجور', 'کھجوریں'] },
  { name: 'tea', category: 'groceries', words: ['tea', 'chai patti', 'چائے کی پتی'] },
  // Milk and drinks
  { name: 'milk', category: 'dairy-drinks', words: ['milk', 'doodh', 'دودھ'] },
  { name: 'yogurt', category: 'dairy-drinks', words: ['yogurt', 'yoghurt', 'dahi', 'دہی'] },
  { name: 'juice', category: 'dairy-drinks', words: ['juice', 'juices', 'جوس'] },
  { name: 'drinking water', category: 'dairy-drinks', words: ['drinking water', 'mineral water', 'water bottles', 'bottled water', 'پینے کا پانی'] },
  // Essentials
  { name: 'blankets', category: 'clothing-bedding', words: ['blanket', 'blankets', 'kambal', 'کمبل'] },
  { name: 'quilts', category: 'clothing-bedding', words: ['quilt', 'quilts', 'razai', 'رضائی'] },
  { name: 'clothes', category: 'clothing-bedding', words: ['clothes', 'clothing', 'kapray', 'kapre', 'کپڑے', 'کپڑوں'] },
  { name: 'jackets', category: 'clothing-bedding', words: ['jacket', 'jackets', 'جیکٹ'] },
  { name: 'sweaters', category: 'clothing-bedding', words: ['sweater', 'sweaters', 'سویٹر'] },
  { name: 'shoes', category: 'clothing-bedding', words: ['shoes', 'jootay', 'joote', 'جوتے'] },
  { name: 'soap', category: 'hygiene-baby', words: ['soap', 'soaps', 'sabun', 'صابن'] },
  { name: 'sanitary pads', category: 'hygiene-baby', words: ['sanitary pads', 'sanitary napkins', 'sanitary pad'] },
  { name: 'diapers', category: 'hygiene-baby', words: ['diaper', 'diapers', 'nappies', 'pampers', 'ڈائپر'] },
  { name: 'baby formula', category: 'hygiene-baby', words: ['baby formula', 'formula milk', 'baby milk'] },
  { name: 'school bags', category: 'school-supplies', words: ['school bag', 'school bags', 'اسکول بیگ'] },
  { name: 'notebooks', category: 'school-supplies', words: ['notebook', 'notebooks', 'copies', 'کاپیاں'] },
  { name: 'books', category: 'school-supplies', words: ['book', 'books', 'kitabain', 'کتابیں'] },
  { name: 'stationery', category: 'school-supplies', words: ['stationery', 'pencils', 'pens', 'اسٹیشنری'] },
];

export const COOKED_CUES = ['cooked', 'freshly prepared', 'freshly made', 'prepared food', 'food boxes', 'lunch boxes', 'lunch box', 'dinner boxes', 'meal boxes', 'meals', 'leftover', 'leftovers', 'cooked food', 'pakaya', 'paka hua', 'pakka hua', 'khana', 'پکا ہوا', 'پکایا', 'کھانا', 'کھانے'];
export const RAW_CUES = ['uncooked', 'raw', 'dry', 'kacha', 'kachay', 'کچا', 'کچے', 'خشک'];

/* ------------------------------------------------------------------ Condition */

export const CONDITION_CUES: { condition: Condition; words: string[] }[] = [
  { condition: 'frozen', words: ['frozen', 'freezer', 'فریز', 'فروزن'] },
  { condition: 'refrigerated', words: ['refrigerated', 'in the fridge', 'in fridge', 'fridge', 'chilled', 'fridge mein', 'فریج', 'فریج میں'] },
  { condition: 'sealed', words: ['sealed', 'unopened', 'packaged', 'factory packed', 'seal band', 'سیل بند', 'سیلڈ'] },
  { condition: 'freshly_prepared', words: ['freshly prepared', 'freshly cooked', 'freshly made', 'freshly baked', 'fresh food', 'just cooked', 'just made', 'just prepared', 'fresh and hot', 'hot and fresh', 'fresh', 'taza', 'taaza', 'tazah', 'تازہ', 'گرم'] },
  { condition: 'new', words: ['brand new', 'unused', 'new', 'naye', 'naya', 'نئے', 'نیا', 'نئی'] },
  { condition: 'good_used', words: ['used', 'good condition', 'second hand', 'gently used', 'istemal shuda', 'استعمال شدہ', 'اچھی حالت'] },
];

/* ------------------------------------------------------------------ Cues that say what a time or place means */

export const PICKUP_CUES = ['pickup', 'pick up', 'pick it up', 'pick them up', 'picked up', 'collect', 'collection', 'collected', 'available', 'come', 'utha', 'uthain', 'utha lein', 'uthwa', 'le jayen', 'le jaen', 'lay jayen', 'le jain', 'ley jayen', 'pick kar', 'پک اپ', 'پک', 'اٹھا', 'اٹھائیں', 'لے جائیں', 'لے جا', 'وصول', 'دستیاب'];
export const PREPARED_CUES = ['prepared', 'cooked', 'made', 'baked', 'ready', 'banaya', 'bana', 'bani', 'bane', 'banay', 'pakaya', 'paka', 'paki', 'tayyar', 'tayar', 'بنایا', 'بنا', 'بنی', 'بنے', 'پکایا', 'پکائی', 'پکا', 'پکی', 'پکے', 'تیار'];
export const SAFE_CUES = ['expires', 'expire', 'expiry', 'expiring', 'good until', 'good till', 'good for', 'safe until', 'safe till', 'safe for', 'safe to eat', 'best before', 'best by', 'use by', 'consume', 'consumed', 'eat before', 'eat by', 'eaten', 'fresh until', 'fresh till', 'lasts', 'last until', 'valid', 'edible', 'kha lein', 'khana theek', 'theek rahega', 'theek hai', 'kharab', 'ایکسپائر', 'کھا لیں', 'کھا لیا', 'ٹھیک رہے گا', 'ٹھیک ہے', 'قابل استعمال', 'خراب'];
export const DEADLINE_WORDS = ['before', 'by', 'until', 'till', 'til', 'latest', 'no later than', 'se pehle', 'se pehlay', 'say pehle', 'tak', 'سے پہلے', 'تک'];

export const ROMAN_URDU_CUES = ['hai', 'hain', 'ka', 'ke', 'ki', 'se', 'ko', 'mein', 'mere', 'paas', 'baje', 'bajay', 'aur', 'khana', 'dabbe', 'dabbay', 'tak', 'pehle', 'kal', 'aaj', 'subah', 'shaam', 'raat', 'lein', 'jayen', 'hamare', 'yahan'];
