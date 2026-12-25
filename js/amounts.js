// Kitchen math: read an ingredient line, scale it, and say it the way a cook would.
// "1 1/2 cups", never "1.5 cups". "A pinch" and "to taste" are left alone.

const VULGAR = {
  '½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4', '⅕': '1/5', '⅖': '2/5', '⅗': '3/5',
  '⅘': '4/5', '⅙': '1/6', '⅚': '5/6', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8',
};
const V = Object.keys(VULGAR).join('');

/** Turn ½, 1½, 1-1/2 and "1 and 1/2" into plain "1/2" and "1 1/2". */
export function plainFractions(s) {
  return String(s)
    .replace(/[\u2044\u2215]/g, '/')
    .replace(new RegExp(`(\\d)\\s*([${V}])`, 'g'), (m, d, f) => `${d} ${VULGAR[f]}`)
    .replace(new RegExp(`[${V}]`, 'g'), (f) => VULGAR[f])
    .replace(/(^|[^\/\d.])(\d+)-(\d+)\/(\d+)/g, (m, pre, w, n, d) => (+n < +d ? `${pre}${w} ${n}/${d}` : m))
    .replace(/(\d+)\s+(?:and|&)\s+(\d+\/\d+)/g, '$1 $2');
}

const ONES = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
const TEENS = { thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const any = (o) => Object.keys(o).join('|');
const ONE_NINE = 'one|two|three|four|five|six|seven|eight|nine';
const PART_OF = { half: 2, halves: 2, third: 3, thirds: 3, quarter: 4, quarters: 4, fourth: 4, fourths: 4, eighth: 8, eighths: 8 };
const SAID_PART = `(an?|one|two|three)[\\s-]+(${any(PART_OF)})`;
const RE_HUNDRED = new RegExp(`^(an?|${ONE_NINE})\\s+hundred(?=\\s)(?:\\s+and(?=\\s+(?:${ONE_NINE}|ten|eleven|twelve|${any(TENS)}|${any(TEENS)})\\b))?`, 'i');
const RE_BIG = new RegExp(`^(?:(${any(TENS)})(?:[\\s-]+(${ONE_NINE}))?|(${any(TEENS)}|${any(ONES)}))(?=\\s)`, 'i');
const RE_AND_PART = new RegExp(`^(\\d+|${any(ONES)})\\s+(?:and|&)\\s+${SAID_PART}(?=\\s)(?!\\s+of\\s+(?:the|this|that)\\b)`, 'i');
const RE_PART = new RegExp(`^${SAID_PART}(?=\\s)`, 'i');
const RE_UNIT_AND_HALF = new RegExp(`^(an?|\\d+|${any(ONES)})\\s+([a-z]+)\\s+and\\s+a\\s+half(?=\\s)`, 'i');

/** The way people say it, at the front of a line: "one and a half cups" is "1 1/2 cups", "three quarters of a cup" is "3/4 cup". */
export function spokenAmount(line) {
  const lead = (line.match(LEAD_WORDS) || [''])[0];
  const s = line.slice(lead.length);
  const n = (w) => (/^an?$/i.test(w) ? 1 : ONES[w.toLowerCase()] || +w);
  const after = (len) => s.slice(len).replace(/^\s+(?:of\s+)?an?(?=\s)/i, '');
  let m = s.match(RE_AND_PART);
  if (m) return `${lead}${n(m[1])} ${n(m[2])}/${PART_OF[m[3].toLowerCase()]}${after(m[0].length)}`;
  m = s.match(RE_UNIT_AND_HALF);
  const unit = m && UNIT_WORDS[m[2].toLowerCase()];
  if (unit) return `${lead}${n(m[1])} 1/2 ${U[unit].long && U[unit].long.includes(m[2].toLowerCase()) ? U[unit].long[1] : m[2]}${s.slice(m[0].length)}`;
  m = s.match(RE_PART);
  if (m && n(m[1]) < PART_OF[m[2].toLowerCase()] && PART_OF[m[2].toLowerCase()] > 2 && !(n(m[1]) === 1 && /quarter/i.test(m[2]))) return `${lead}${n(m[1])}/${PART_OF[m[2].toLowerCase()]}${after(m[0].length)}`;
  const h = s.match(RE_HUNDRED);
  const left = h ? s.slice(h[0].length).trim() : s;
  m = left.match(RE_BIG);
  const small = m && m[3] ? m[3].toLowerCase() : '';
  if (h || (m && (m[1] || TEENS[small]))) {
    const total = (h ? n(h[1]) * 100 : 0) + (m ? (m[1] ? TENS[m[1].toLowerCase()] : 0) + (m[2] ? n(m[2]) : 0) + (TEENS[small] || ONES[small] || 0) : 0);
    return `${lead}${total} ${left.slice(m ? m[0].length : 0).trim()}`;
  }
  return line;
}
// "15 oz can beans" is one can. Two of them are "2 (15 oz) cans", not a 30 oz can.
const sized = (s) => s.replace(ONE_PACK, '1 ($1) $2');
const tidy = (line) => spokenAmount(plainFractions(String(line).trim()));

const NUM = '(?:\\d+\\s+\\d+\\/\\d+|\\d+\\/\\d+|\\d{1,3}(?:,\\d{3})+|\\d*\\.\\d+|\\d+)';

export function toNumber(s) {
  s = s.trim().replace(/,(?=\d{3})/g, '');
  let m = s.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (m) return +m[3] ? +m[1] + m[2] / m[3] : NaN;
  m = s.match(/^(\d+)\/(\d+)$/);
  if (m) return +m[2] ? m[1] / m[2] : NaN;
  return parseFloat(s);
}

// ---------- units ----------
const U = {
  tsp: { type: 'vol', v: 1, long: ['teaspoon', 'teaspoons'], short: ['tsp', 'tsp'] },
  tbsp: { type: 'vol', v: 3, long: ['tablespoon', 'tablespoons'], short: ['tbsp', 'tbsp'] },
  cup: { type: 'vol', v: 48, long: ['cup', 'cups'], short: ['cup', 'cups'] },
  floz: { type: 'floz', v: 6, long: ['fluid ounce', 'fluid ounces'], short: ['fl oz', 'fl oz'] },
  pint: { type: 'big', v: 96, long: ['pint', 'pints'], short: ['pint', 'pints'] },
  quart: { type: 'big', v: 192, long: ['quart', 'quarts'], short: ['quart', 'quarts'] },
  gallon: { type: 'big', v: 768, long: ['gallon', 'gallons'], short: ['gallon', 'gallons'] },
  oz: { type: 'mass', v: 1, long: ['ounce', 'ounces'], short: ['oz', 'oz'] },
  lb: { type: 'mass', v: 16, long: ['pound', 'pounds'], short: ['lb', 'lb'] },
  g: { type: 'metric', v: 1, base: 'g' }, kg: { type: 'metric', v: 1000, base: 'g' },
  ml: { type: 'metric', v: 1, base: 'ml' }, cl: { type: 'metric', v: 10, base: 'ml' },
  dl: { type: 'metric', v: 100, base: 'ml' }, l: { type: 'metric', v: 1000, base: 'ml' },
};
const UNIT_WORDS = {
  teaspoon: 'tsp', teaspoons: 'tsp', tsp: 'tsp', tsps: 'tsp', tspn: 'tsp',
  tablespoon: 'tbsp', tablespoons: 'tbsp', tbsp: 'tbsp', tbsps: 'tbsp', tbs: 'tbsp', tblsp: 'tbsp', tblsps: 'tbsp', tbl: 'tbsp', tb: 'tbsp',
  cup: 'cup', cups: 'cup', c: 'cup',
  pint: 'pint', pints: 'pint', pt: 'pint', pts: 'pint',
  quart: 'quart', quarts: 'quart', qt: 'quart', qts: 'quart',
  gallon: 'gallon', gallons: 'gallon', gal: 'gallon',
  ounce: 'oz', ounces: 'oz', oz: 'oz', pound: 'lb', pounds: 'lb', lb: 'lb', lbs: 'lb',
  g: 'g', gram: 'g', grams: 'g', gr: 'g', gm: 'g', gms: 'g', kg: 'kg', kgs: 'kg', kilo: 'kg', kilos: 'kg', kilogram: 'kg', kilograms: 'kg',
  ml: 'ml', mls: 'ml', milliliter: 'ml', milliliters: 'ml', millilitre: 'ml', millilitres: 'ml', cl: 'cl', dl: 'dl', deciliter: 'dl', deciliters: 'dl',
  l: 'l', liter: 'l', liters: 'l', litre: 'l', litres: 'l',
};

// Words you count: singular, plural.
const CONTAINERS = [['can', 'cans'], ['tin', 'tins'], ['jar', 'jars'], ['package', 'packages'], ['packet', 'packets'], ['pkg', 'pkgs'],
  ['pack', 'packs'], ['bag', 'bags'], ['box', 'boxes'], ['bottle', 'bottles'], ['carton', 'cartons'], ['envelope', 'envelopes'],
  ['container', 'containers'], ['tub', 'tubs'], ['tube', 'tubes'], ['block', 'blocks'], ['sleeve', 'sleeves'], ['bar', 'bars'], ['pouch', 'pouches'], ['log', 'logs']];
const COUNT_UNITS = [...CONTAINERS, ['clove', 'cloves'], ['stick', 'sticks'], ['slice', 'slices'], ['sprig', 'sprigs'], ['stalk', 'stalks'],
  ['rib', 'ribs'], ['head', 'heads'], ['bunch', 'bunches'], ['ear', 'ears'], ['piece', 'pieces'], ['strip', 'strips'], ['sheet', 'sheets'],
  ['cube', 'cubes'], ['wedge', 'wedges'], ['scoop', 'scoops'], ['drop', 'drops'], ['square', 'squares'], ['bulb', 'bulbs'], ['knob', 'knobs'],
  ['dozen', 'dozen'], ['loaf', 'loaves'], ['leaf', 'leaves'], ['fillet', 'fillets'], ['filet', 'filets'], ['ring', 'rings'], ['round', 'rounds'], ['batch', 'batches']];
const NOUNS = [...COUNT_UNITS, ['egg', 'eggs'], ['yolk', 'yolks'], ['white', 'whites'], ['onion', 'onions'], ['shallot', 'shallots'],
  ['scallion', 'scallions'], ['carrot', 'carrots'], ['potato', 'potatoes'], ['tomato', 'tomatoes'], ['lemon', 'lemons'], ['lime', 'limes'],
  ['orange', 'oranges'], ['apple', 'apples'], ['banana', 'bananas'], ['pear', 'pears'], ['peach', 'peaches'], ['plum', 'plums'],
  ['avocado', 'avocados'], ['pepper', 'peppers'], ['jalapeño', 'jalapeños'], ['jalapeno', 'jalapenos'], ['chile', 'chiles'], ['chili', 'chilies'],
  ['cucumber', 'cucumbers'], ['eggplant', 'eggplants'], ['squash', 'squashes'], ['mushroom', 'mushrooms'], ['radish', 'radishes'], ['beet', 'beets'],
  ['turnip', 'turnips'], ['parsnip', 'parsnips'], ['leek', 'leeks'], ['breast', 'breasts'], ['thigh', 'thighs'], ['drumstick', 'drumsticks'],
  ['wing', 'wings'], ['leg', 'legs'], ['chop', 'chops'], ['steak', 'steaks'], ['sausage', 'sausages'], ['link', 'links'], ['patty', 'patties'],
  ['tortilla', 'tortillas'], ['bun', 'buns'], ['roll', 'rolls'], ['bagel', 'bagels'], ['muffin', 'muffins'], ['biscuit', 'biscuits'],
  ['cracker', 'crackers'], ['cookie', 'cookies'], ['marshmallow', 'marshmallows'], ['date', 'dates'], ['fig', 'figs'], ['pickle', 'pickles'],
  ['anchovy', 'anchovies'], ['crust', 'crusts'], ['shell', 'shells'], ['pie', 'pies'], ['pod', 'pods'], ['chicken', 'chickens'], ['cake', 'cakes'],
  ['half', 'halves'], ['roast', 'roasts'], ['bean', 'beans'], ['berry', 'berries'], ['strawberry', 'strawberries'], ['cherry', 'cherries']];

const pairMap = (pairs) => { const m = new Map(); for (const p of pairs) { m.set(p[0], p); m.set(p[1], p); } return m; };
const COUNT_MAP = pairMap(COUNT_UNITS);
const NOUN_MAP = pairMap(NOUNS);
const CONTAINER_MAP = pairMap(CONTAINERS);
const AFTER_NOUN = /^(?:\s*$|\s*[,(;:.–—/+-]|\s+(?:chopped|diced|minced|sliced|peeled|beaten|finely|roughly|thinly|coarsely|lightly|grated|shredded|crushed|cut|halved|quartered|mashed|melted|softened|separated|divided|cooked|cubed|cored|seeded|trimmed|zested|juiced|torn|at|for|with|without|in|into|or|and|plus|of|to|from|on|per|about)\b)/i;

const ADJ = /^((?:(?:heaping|heaped|level|rounded|scant|generous|packed|big|extra-large|extra large|large|medium|small|full|whole|thick|thin|fat)(?:[ -]to[ -](?:large|medium))?,?\s+)+)/i;

/** Read a measuring unit at the start of s. */
function readUnit(s) {
  let m = s.match(/^(fluid ounces?|fl\.?\s?oz)\.?(?![A-Za-z])/i);
  if (m) return { key: 'floz', text: m[0], len: m[0].length, long: /fluid/i.test(m[0]) };
  m = s.match(/^([A-Za-zñ]+)(\.?)(?![A-Za-zñ])/);
  if (!m) return null;
  const w = m[1];
  const text = m[0];
  if (w === 'T' || w === 'Tb') return { key: 'tbsp', text, len: text.length };
  if (w === 't') return { key: 'tsp', text, len: text.length };
  const lw = w.toLowerCase();
  if (UNIT_WORDS[lw]) return { key: UNIT_WORDS[lw], text, len: text.length, long: lw.length > 5 || lw === 'ounce' || lw === 'pound' || lw === 'gram' };
  if (COUNT_MAP.has(lw)) return { count: COUNT_MAP.get(lw), text: w, len: w.length, container: CONTAINER_MAP.has(lw) };
  return null;
}

const WORD_NUMS = ONES;
const ONE_PACK = new RegExp(`^(${NUM}\\s*-?\\s*(?:ounces?|oz|pounds?|lbs?|grams?|g|kg|ml|liters?|litres?)\\.?)[\\s-]+((?:${CONTAINERS.map((c) => c[0]).join('|')})\\b)`, 'i');
const WN = Object.keys(WORD_NUMS).join('|');
const RE_NUM = new RegExp(`^(${NUM})`);
const RE_RANGE = new RegExp(`^(${NUM})(\\s*(?:-|–|—|\\bto\\b|\\bor\\b)\\s*)(${NUM})(?![\\d/])`, 'i');
const RE_PKG = new RegExp(`^(${NUM}\\s*(?:-|–)?\\s*(?:fluid ounces?|fl\\.?\\s?oz|ounces?|oz|pounds?|lbs?|grams?|g|kg|ml|liters?|litres?|l|inch(?:es)?|in|cm|")\\.?)(?=[\\s-])`, 'i');

function readQty(s) {
  let m = s.match(RE_RANGE);
  if (m) {
    const lo = toNumber(m[1]);
    const hi = toNumber(m[3]);
    // "1 - 14 oz can" means one can, not a range from 1 to 14.
    const pkg = s.slice(m[1].length + m[2].length).match(RE_PKG);
    if (pkg && /[-–—]/.test(m[2])) {
      const after = s.slice(m[1].length + m[2].length + pkg[0].length).replace(/^[\s-]+/, '');
      const u = readUnit(after);
      if (u && u.container) return { lo, hi: null, len: m[1].length + m[2].length, text: m[1], sep: ' ' };
    }
    if (hi > lo) return { lo, hi, len: m[0].length, text: m[0], sep: '' };
  }
  m = s.match(RE_NUM);
  if (m) {
    const lo = toNumber(m[1]);
    if (!(lo > 0)) return null;
    // "7up" is not seven of anything.
    const next = s.slice(m[0].length);
    if (/^[A-Za-z]/.test(next) && !readUnit(next) && !/^x\s*\d/i.test(next) && !/^(?:inch|in\b|cm)/i.test(next)) return null;
    if (/^\s*%/.test(next)) return null;
    return { lo, hi: null, len: m[0].length, text: m[0], sep: '' };
  }
  m = s.match(new RegExp(`^(${WN})\\s+(?:to|or)\\s+(${WN})(?=\\s)`, 'i'));
  if (m && WORD_NUMS[m[2].toLowerCase()] > WORD_NUMS[m[1].toLowerCase()]) {
    return { lo: WORD_NUMS[m[1].toLowerCase()], hi: WORD_NUMS[m[2].toLowerCase()], len: m[0].length, text: m[0], sep: '' };
  }
  m = s.match(/^(?:(?:a|one)\s+)?half(?!\s*-?\s*(?:and|&))(?:\s+(?:of\s+)?an?)?(?=\s)/i);
  if (m) return { lo: 0.5, hi: null, len: m[0].length, text: m[0], sep: '' };
  m = s.match(/^(?:(?:a|one)\s+)?quarter(?:\s+(?:of\s+)?an?)?(?=\s)/i);
  if (m) return { lo: 0.25, hi: null, len: m[0].length, text: m[0], sep: '' };
  m = s.match(new RegExp(`^(${WN})(?=\\s)`, 'i'));
  if (m) return { lo: WORD_NUMS[m[1].toLowerCase()], hi: null, len: m[0].length, text: m[0], sep: '' };
  m = s.match(/^an?(?=\s)/i);
  if (m) return { lo: 1, hi: null, len: m[0].length, text: m[0], sep: '', article: true };
  return null;
}

// ---------- saying a number the kitchen way ----------
const FR = [[0, ''], [1 / 8, '1/8'], [1 / 4, '1/4'], [1 / 3, '1/3'], [3 / 8, '3/8'], [1 / 2, '1/2'], [5 / 8, '5/8'], [2 / 3, '2/3'], [3 / 4, '3/4'], [7 / 8, '7/8'], [1, '']];
const F_CUP = [0, 1 / 4, 1 / 3, 1 / 2, 2 / 3, 3 / 4, 1];
const F_HALF = [0, 1 / 2, 1];
const F_TSP = [0, 1 / 8, 1 / 4, 1 / 3, 1 / 2, 2 / 3, 3 / 4, 1];

function nearest(q, allowed) {
  const whole = Math.floor(q + 1e-9);
  const f = q - whole;
  let best = allowed[0];
  for (const a of allowed) if (Math.abs(a - f) < Math.abs(best - f) - 1e-9) best = a;
  return whole + best;
}
function say(q) {
  let whole = Math.floor(q + 1e-6);
  const f = q - whole;
  let label = '';
  let d = 1;
  for (const [v, t] of FR) if (Math.abs(v - f) < d) { d = Math.abs(v - f); label = t; if (v === 1) whole += 1; }
  if (f < 0.94 && label === '' && f > 0.06) label = '';
  if (!label) return String(whole);
  return whole ? `${whole} ${label}` : label;
}
const relErr = (a, b) => Math.abs(a - b) / b;
const label = (key, q, long) => (long ? U[key].long : U[key].short)[q > 1 + 1e-6 ? 1 : 0];

/** Teaspoons in, the easiest set of real measuring cups and spoons out. */
function sayVolume(tsp, from, long, unitText) {
  if (tsp < 0.095) return { text: 'a pinch of', pinch: true, about: false };
  const cands = [];
  const add = (parts, cost) => {
    const total = parts.reduce((t, [k, q]) => t + q * U[k].v, 0);
    if (total > 0) cands.push({ parts, err: relErr(total, tsp), cost });
  };
  const cups = tsp / 48;
  const tbsp = tsp / 3;
  const c1 = nearest(cups, F_CUP);
  if (c1 >= 0.249) add([['cup', c1]], from === 'cup' ? 0 : 0.3);
  const t1 = nearest(tbsp, F_HALF);
  if (t1 >= 1 && t1 < 4) add([['tbsp', t1]], (from === 'tbsp' ? 0 : 0.3) + (t1 % 1 ? 0.2 : 0));
  if (from === 'tbsp' && t1 >= 4 && t1 <= 7 && t1 % 1 === 0) add([['tbsp', t1]], 0.5);
  const s1 = nearest(tsp, tsp < 1 ? F_TSP : F_CUP);
  if (s1 > 0 && s1 < 3) add([['tsp', s1]], (from === 'tsp' ? 0 : 0.3) + ([1 / 3, 2 / 3].some((x) => Math.abs((s1 % 1) - x) < 1e-6) ? 0.3 : 0));
  // The little 1/8 spoon makes up the difference for small amounts.
  if (tsp > 0.3 && tsp < 1.8) { const a = Math.floor(tsp * 4 + 1e-9) / 4; add([['tsp', a], ['tsp', 1 / 8]], 1); }
  // Two scoops: a cup measure and a few spoons.
  for (let w = Math.max(0, Math.floor(cups) - 1); w <= Math.floor(cups); w++) {
    for (const f of F_CUP.slice(0, -1)) {
      const c = w + f;
      if (c < 0.249 || c > cups) continue;
      const left = tsp - c * 48;
      const lt = Math.round(left / 3);
      if (lt >= 1 && lt <= 3) add([['cup', c], ['tbsp', lt]], 1);
      const ls = nearest(left, F_HALF);
      if (ls >= 0.5 && ls <= 2.5) add([['cup', c], ['tsp', ls]], 1.4);
    }
  }
  const wt = Math.floor(tbsp + 1e-9);
  if (wt >= 1 && wt <= 3) {
    const ls = nearest(tsp - wt * 3, [0, 1 / 4, 1 / 2, 3 / 4, 1]);
    if (ls > 0 && ls < 3) add([['tbsp', wt], ['tsp', ls]], ls % 1 ? 1.4 : 1);
  }
  let best = null;
  for (const c of cands) { c.total = c.cost + c.err * 60; if (!best || c.total < best.total - 1e-9) best = c; }
  if (!best) return { text: `${say(tsp)} ${label('tsp', tsp, long)}`, about: true };
  const single = best.parts.length === 1;
  const text = best.parts.map(([k, q]) => {
    if (single && k === from && unitText) return `${say(q)} ${fitPlural(unitText, k, q)}`;
    return `${say(q)} ${label(k, q, long)}`;
  }).join(' + ');
  return { text, about: best.err > 0.015, num: single ? say(best.parts[0][1]) : null, unit: single ? text.slice(say(best.parts[0][1]).length + 1) : null };
}

/** Keep the cook's own word for the unit ("Tbsp", "cups") and just fix the s. */
function fitPlural(text, key, q) {
  const many = q > 1 + 1e-6;
  const lw = text.toLowerCase();
  const pair = U[key] && U[key].long;
  if (pair && (lw === pair[0] || lw === pair[1])) return matchCase(text, pair[many ? 1 : 0]);
  return text;
}
function matchCase(sample, word) {
  return /^[A-Z]/.test(sample) ? word[0].toUpperCase() + word.slice(1) : word;
}

function sayMetric(q, base) {
  let unit = base;
  if (q >= 1000) { q = Math.round(q / 10) / 100; unit = base === 'g' ? 'kg' : 'l'; }
  else if (q >= 100) q = Math.round(q / 5) * 5;
  else if (q >= 10) q = Math.round(q);
  else q = Math.max(0.5, Math.round(q * 2) / 2);
  return { num: String(q), unit };
}

function sayOne(q, u, unitText) {
  if (u.key) {
    const def = U[u.key];
    if (def.type === 'vol') return sayVolume(q * def.v, u.key, u.long, unitText);
    if (def.type === 'big') {
      const n = nearest(q, F_CUP);
      if (q >= 0.99 && relErr(n, q) < 0.03) return { text: `${say(n)} ${fitPlural(unitText, u.key, n)}`, num: say(n), unit: fitPlural(unitText, u.key, n), about: relErr(n, q) > 0.015 };
      return sayVolume(q * def.v, 'cup', true);
    }
    if (def.type === 'floz') { const n = nearest(q, F_CUP); return pack(say(n), fitPlural(unitText, u.key, n), relErr(n, q)); }
    if (def.type === 'mass') {
      const oz = q * def.v;
      if (u.key === 'lb') {
        const n = nearest(q, F_CUP);
        if (n > 0 && relErr(n, q) < 0.015) return pack(say(n), fitPlural(unitText, 'lb', n), 0);
        if (oz >= 16) {
          let lb = Math.floor(oz / 16);
          let o = Math.round(oz - lb * 16);
          if (o === 16) { lb += 1; o = 0; }
          return { text: o ? `${lb} ${label('lb', lb, u.long)} ${o} ${label('oz', o, u.long)}` : `${lb} ${label('lb', lb, u.long)}`, about: relErr(lb * 16 + o, oz) > 0.02 };
        }
      }
      const n = Math.max(0.25, oz >= 10 ? nearest(oz, F_HALF) : nearest(oz, F_CUP));
      return pack(say(n), u.key === 'oz' ? fitPlural(unitText, 'oz', n) : label('oz', n, u.long), relErr(n, oz));
    }
    const m = sayMetric(q * def.v, def.base);
    const same = m.unit === u.key;
    return pack(m.num, same ? unitText : m.unit, 0);
  }
  let n = nearest(q, F_CUP);
  if (n < 0.125) n = 0.25;
  const word = u.count ? matchCase(unitText, u.count[n > 1 + 1e-6 ? 1 : 0]) : '';
  return pack(say(n), word, relErr(n, q));
}
const pack = (num, unit, err) => ({ text: unit ? `${num} ${unit}` : num, num, unit, about: err > 0.02 });

function sayAmount(lo, hi, u, unitText) {
  const a = sayOne(lo, u, unitText);
  if (hi == null) return a;
  const b = sayOne(hi, u, unitText);
  if (a.text === b.text) return a;
  if (a.num && b.num && (a.unit === b.unit || (u.key ? relabelSame(a.unit, b.unit) : true))) {
    return { text: `${a.num} to ${b.num}${b.unit ? ` ${b.unit}` : ''}`, about: a.about || b.about };
  }
  return { text: `${a.text} to ${b.text}`, about: a.about || b.about };
}
const relabelSame = (x, y) => String(x).replace(/s$/i, '').toLowerCase() === String(y).replace(/s$/i, '').toLowerCase();

/** "1 egg yolk" doubled is "2 egg yolks"; "1 onion soup mix" is left as written. */
function fixNoun(rest, many) {
  const re = /[A-Za-zñ]+/g;
  let m;
  while ((m = re.exec(rest))) {
    if (/[(,;]/.test(rest.slice(0, m.index))) break;
    const pair = NOUN_MAP.get(m[0].toLowerCase());
    if (!pair) continue;
    const tail = rest.slice(m.index + m[0].length);
    if (!AFTER_NOUN.test(tail)) continue;
    return { text: rest.slice(0, m.index) + matchCase(m[0], pair[many ? 1 : 0]) + tail, noun: pair[0] };
  }
  return { text: rest, noun: null };
}

/** Second amounts inside a line: "(240 ml)", "or 3/4 cup oil", "plus 2 tbsp for dusting". */
function scaleTail(rest, f, { container, counted }) {
  if (f === 1) return rest;
  const amountAt = (s) => {
    const q = readQty(s);
    if (!q || q.article) return null;
    const after = s.slice(q.len).replace(/^[\s-]*/, '');
    const u = readUnit(after);
    if (!u) return null;
    const gap = s.slice(q.len).length - after.length;
    const said = sayAmount(q.lo * f, q.hi == null ? null : q.hi * f, u, u.text);
    return { text: said.text, len: q.len + gap + u.len, u };
  };
  rest = rest.replace(/\(([^()]*)\)/g, (whole, inside, at) => {
    if (container || /\b(each|per|apiece|thick|long|wide)\b/i.test(inside)) return whole;
    const lead = inside.match(/^\s*(?:about|approx(?:\.|imately)?|roughly|or|~|=)?\s*/i)[0];
    const a = amountAt(inside.slice(lead.length));
    if (!a || a.u.container) return whole;
    if (counted && !lead.trim() && a.u.key && U[a.u.key].type !== 'vol') return whole;
    return `(${lead}${a.text}${inside.slice(lead.length + a.len)})`;
  });
  const re = /(\bplus\s+|\bor\s+|\+\s*|\/\s*|\band\s+)(?=\d)/gi;
  let out = '';
  let from = 0;
  let m;
  while ((m = re.exec(rest))) {
    if (/\([^)]*$/.test(rest.slice(0, m.index))) continue;
    if (m[1][0] === '/' && /\d$/.test(rest.slice(0, m.index))) continue;
    const start = m.index + m[0].length;
    const a = amountAt(rest.slice(start));
    if (!a) continue;
    out += rest.slice(from, start) + a.text;
    from = start + a.len;
    re.lastIndex = from;
  }
  return out + rest.slice(from);
}

const FIXED_NUMBERED = /^(?:(?:\d+|an?|one|two|three)\s+)?(?:(?:good|big|small|large|generous|tiny|healthy|heaping|scant|nice)\s+)*(?:pinch(?:es)?|dash(?:es)?|splash(?:es)?|drizzles?|smidgens?|smidges?|handfuls?|sprinkles?(?=\s+of\b)|sprinkling|glugs?|dollops?|knobs? of)\b/i;
const FIXED_ARTICLE = /^an?\s+(?:(?:good|big|small|tiny)\s+)?(?:few|little|bit|touch|couple|lot|taste|hint|grind(?:ing)?|grating|dusting)\b/i;
const LEAD_WORDS = /^((?:about|approx(?:\.|imately)?|around|roughly|scant|heaping|heaped|generous|at least|up to|just under|just over|~)\s*)+/i;
const OF_PARTS = /^((?:(?:the|fresh|freshly|finely|grated|squeezed)\s+)*(?:juice|zest|rind|peel|seeds)(?:\s+(?:and|&)\s+(?:juice|zest))?\s+(?:of|from)\s+)(\S.*)$/i;

/**
 * Scale one ingredient line.
 * @returns {{parts:{t:string,amt?:boolean}[], scaled:boolean, heading?:boolean, hint?:string}}
 */
export function scaleLine(line, factor = 1) {
  const src = tidy(line);
  if (isHeading(src)) return { parts: [{ t: src }], scaled: false, heading: true };
  const f = factor > 0 && isFinite(factor) ? factor : 1;
  return scaleInner(f === 1 ? src : sized(src), f, 0);
}
export const isHeading = (s) => /:\s*$/.test(s) && !/\d/.test(s) && s.length < 60;
export const lineText = (r) => r.parts.map((p) => p.t).join('');

function plain(s) { return { parts: [{ t: s }], scaled: false }; }

function scaleInner(s, f, depth) {
  if (!s || depth > 2) return plain(s);
  if (FIXED_NUMBERED.test(s) || FIXED_ARTICLE.test(s)) return plain(s);

  const lead = (s.match(LEAD_WORDS) || [''])[0];
  let q = readQty(s.slice(lead.length));

  if (!q) {
    let m = s.match(OF_PARTS);
    if (m) {
      const r = scaleInner(m[2], f, depth + 1);
      return { ...r, parts: [{ t: m[1] }, ...r.parts] };
    }
    // "Flour - 2 cups", "Eggs: 3", "Butter (1/2 cup)": the amount comes last.
    m = s.match(new RegExp(`^([^\\d]*[A-Za-zñ)][^\\d(]*?)(\\s*[:,–—-]\\s*|\\s+)(${NUM}.*)$`));
    if (m) {
      const q2 = readQty(m[3]);
      const after = q2 ? m[3].slice(q2.len).trim() : '';
      if (q2 && (after === '' || readUnit(after))) {
        const r = scaleInner(m[3], f, depth + 1);
        if (r.parts.some((p) => p.amt)) return { ...r, parts: [{ t: m[1] + m[2] }, ...r.parts] };
      }
    }
    m = s.match(/^([^(\d]+)(\([^()]*\).*)$/);
    if (m && f !== 1) {
      const t = scaleTail(m[2], f, { container: false, counted: false });
      if (t !== m[2]) return { parts: [{ t: m[1] + t }], scaled: true };
    }
    return plain(s);
  }

  let rest = s.slice(lead.length + q.len);
  const gap0 = (rest.match(/^\s*/) || [''])[0];
  let body = rest.slice(gap0.length);
  const scaledLo = q.lo * f;
  const scaledHi = q.hi == null ? null : q.hi * f;
  const same = f === 1;

  // Sizes are not amounts: "9-inch pie crust" doubled is two crusts, not one 18-inch crust.
  const dim = rest.match(/^(\s*-?\s*)(inch(?:es)?|in\.|cm|"|”)(?=[\s,)-]|$)/i);
  if (dim) {
    const after = rest.slice(dim[0].length);
    if (/^[\s-]*(?:piece|knob|length|nub|chunk)\b/i.test(after)) {
      const n = nearest(scaledLo, F_CUP) || 0.25;
      const unit = /^cm|^"|^”|^in\./i.test(dim[2]) ? dim[2] : 'inch';
      return { parts: [{ t: lead }, { t: same ? q.text + dim[0] : `${say(n)}-${unit}`, amt: true }, { t: after }].filter((p) => p.t), scaled: !same };
    }
    if (same) return { parts: [{ t: s }], scaled: false };
    if (Number.isInteger(f)) return { parts: [{ t: `${f} ×`, amt: true }, { t: ` ${s}` }], scaled: true };
    return plain(s);
  }

  // A package size sits between the count and the thing: "2 (14 oz) cans", "1 14-ounce can", "2 x 400g tins".
  let pkg = '';
  let m = body.match(/^\([^()]*\)\s*/) || (gap0 || q.sep ? body.match(RE_PKG) : null) || body.match(new RegExp(`^[x×]\\s*${NUM}\\s*[A-Za-z]+`));
  if (m) {
    pkg = m[0];
    body = body.slice(pkg.length);
    const g = (body.match(/^[\s-]*/) || [''])[0];
    pkg += g;
    body = body.slice(g.length);
  }
  const hyphen = !pkg && /^-/.test(body);
  if (hyphen) body = body.slice(1);

  const adj = (body.match(ADJ) || [''])[0];
  let u = readUnit(body.slice(adj.length));
  if (u && pkg && u.key) u = null;
  if (u && u.count && !u.container && !pkg) {
    // "2 leaf lettuces", "3 egg...": only a unit when something follows it as a unit would.
    const next = body.slice(adj.length + u.len);
    if (!/^(?:\s|,|$|\()/.test(next)) u = null;
  }

  if (u) {
    let after = body.slice(adj.length + u.len);
    let lo = scaledLo;
    let hi = scaledHi;
    let used = '';
    // "1 cup plus 2 tablespoons" is one amount.
    if (u.key && U[u.key].type === 'vol' && hi == null) {
      const p = after.match(new RegExp(`^\\s*(?:plus|\\+|and|&)\\s*(${NUM})\\s*`, 'i'));
      if (p) {
        const u2 = readUnit(after.slice(p[0].length));
        if (u2 && u2.key && U[u2.key].type === 'vol') {
          lo += (toNumber(p[1]) * f * U[u2.key].v) / U[u.key].v;
          used = after.slice(0, p[0].length + u2.len);
          after = after.slice(used.length);
        }
      }
    }
    const decimal = /\./.test(q.text) && !(u.key && U[u.key].type === 'metric');
    if (same && !decimal) {
      return { parts: [{ t: lead }, { t: `${q.text}${gap0}${hyphen ? '-' : ''}${pkg}${adj}${u.text}${used}`, amt: true }, { t: after }].filter((p) => p.t), scaled: false };
    }
    let said;
    if (pkg || u.count || adj) {
      // Keep words like "large" or "(14 oz)" between the number and the unit.
      const a = u.key ? plainUnitCount(lo, hi, u) : sayAmount(lo, hi, { count: u.count }, u.text);
      const word = u.key ? fitPlural(u.text, u.key, a.top) : matchCase(u.text, u.count[(hi == null ? lo : hi) > 1 + 1e-6 ? 1 : 0]);
      const num = u.key ? a.text : stripUnit(a.text, u);
      // "2 14 oz cans" is easy to misread, so the size goes in brackets.
      if (!same && /^\d[^-–()]*[a-z.]\s+$/i.test(pkg)) pkg = `(${pkg.trim()}) `;
      said = { text: `${num} ${pkg}${adj}${word}`, about: a.about };
    } else if (hyphen && u.key) {
      const a = plainUnitCount(lo, hi, u);
      said = { text: `${a.text}-${U[u.key].long ? U[u.key].long[0] : u.text}`, about: a.about };
    } else {
      said = sayAmount(lo, hi, u, u.text);
    }
    let tail = scaleTail(after, f, { container: u.container || !!pkg, counted: !!u.count });
    if (said.pinch) tail = tail.replace(/^\s*of\b/i, '');
    return {
      parts: [{ t: said.about && !/about|approx|roughly|around|~/i.test(lead) ? `about ${lead}` : lead }, { t: said.text, amt: true }, { t: tail }].filter((p) => p.t),
      scaled: !same,
    };
  }

  // No unit: something you count.
  const top = scaledHi == null ? scaledLo : scaledHi;
  const said = sayAmount(scaledLo, scaledHi, {}, '');
  const fixed = fixNoun(body, nearest(top, F_CUP) > 1 + 1e-6);
  if (q.article && !fixed.noun && !pkg) return plain(s);
  if (same) {
    const dec = /\./.test(q.text);
    return { parts: [{ t: lead }, { t: dec ? said.text : q.text, amt: true }, { t: body || pkg ? (gap0 || ' ') + pkg + (hyphen ? '-' : '') + body : '' }].filter((p) => p.t), scaled: false };
  }
  pkg = pkg.replace(/^(\d+)\s+(inch(?:es)?|cm)(?=\s)/i, '$1-$2');
  const out = {
    parts: [{ t: said.about && !lead ? 'about ' : lead }, { t: said.text, amt: true }, { t: body || pkg ? ` ${pkg}${scaleTail(fixed.text, f, { container: false, counted: true })}` : '' }].filter((p) => p.t),
    scaled: true,
  };
  if (/^(?:(?:extra-large|extra large|large|medium|small|whole|fresh|beaten)\s+)*eggs?\b(?!\s*(?:yolk|white|noodle|roll|wash))/i.test(body) && Math.abs(scaledLo - Math.round(scaledLo)) > 0.1) {
    out.hint = 'For part of an egg, beat it first, then measure. One large egg is about 3 tablespoons.';
  }
  return out;
}

function stripUnit(text, u) {
  return text.replace(new RegExp(`\\s*(?:${u.count.join('|')})\\b`, 'gi'), '').trim();
}
function plainUnitCount(lo, hi, u) {
  const def = U[u.key];
  if (def.type === 'metric') return { text: hi == null ? String(+lo.toFixed(1)) : `${+lo.toFixed(1)} to ${+hi.toFixed(1)}`, top: hi || lo, about: false };
  const a = nearest(lo, F_TSP) || 0.125;
  if (hi == null) return { text: say(a), top: a, about: relErr(a, lo) > 0.02 };
  const b = nearest(hi, F_TSP);
  return { text: `${say(a)} to ${say(b)}`, top: b, about: relErr(a, lo) > 0.02 };
}

/** One plain amount at the front of a line, in a form that can be added to another: { kind, n }. */
function amountOf(line) {
  const s = sized(tidy(line));
  const lead = (s.match(LEAD_WORDS) || [''])[0];
  if (FIXED_NUMBERED.test(s) || FIXED_ARTICLE.test(s)) return null;
  const q = readQty(s.slice(lead.length));
  if (!q || q.hi != null) return null;
  let body = s.slice(lead.length + q.len);
  if (/^\s*-?\s*(?:inch|in\.|cm|"|”)/i.test(body)) return null;
  body = body.replace(/^[\s-]+/, '');
  let pkg = '';
  const m = body.match(/^\([^()]*\)\s*/) || body.match(RE_PKG);
  if (m) { pkg = m[0].replace(/[()\s-]/g, '').toLowerCase(); body = body.slice(m[0].length).replace(/^[\s-]+/, ''); }
  const adj = (body.match(ADJ) || [''])[0];
  const u = readUnit(body.slice(adj.length));
  if (u && /^\s*(?:plus|\+|and|&)\s*\d/i.test(body.slice(adj.length + u.len))) return null;
  if (u && u.key && !pkg) {
    const d = U[u.key];
    return { kind: d.type === 'metric' ? d.base : d.type === 'mass' ? 'mass' : 'vol', n: q.lo * d.v };
  }
  return { kind: `${pkg}|${u && u.count ? u.count[0] : ''}`, n: q.lo };
}
/** Adds two amounts of the same thing: "1 cup milk" and "1/2 cup milk" make "1 1/2 cups milk". Null if they can't be added. */
export function addLines(a, b) {
  const x = amountOf(a);
  const y = amountOf(b);
  if (!x || !y || x.kind !== y.kind) return null;
  return lineText(scaleLine(a, (x.n + y.n) / x.n));
}
export const amountText = (line) => {
  const s = sized(tidy(line));
  const fixed = s.match(FIXED_NUMBERED) || s.match(FIXED_ARTICLE);
  return fixed ? fixed[0].trim().replace(/\s+of$/, '') : scaleLine(s, 1).parts.filter((p) => p.amt).map((p) => p.t).join(' ').trim();
};

/** The name of the thing, without its amount: "2 cups brown sugar, packed" gives "brown sugar". */
export function ingredientName(line) {
  const src = sized(tidy(line));
  const r = scaleInner(src, 1, 0);
  const i = r.parts.findIndex((p) => p.amt);
  let name = i < 0 ? src : r.parts.slice(i + 1).map((p) => p.t).join('');
  if (i > 0 && !name.replace(/[^A-Za-z]/g, '')) name = r.parts[0].t;
  if (i > 0 && OF_PARTS.test(src)) name = src.replace(/\d+/g, ' ');
  return name
    .replace(FIXED_NUMBERED, ' ').replace(FIXED_ARTICLE, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .split(/,|;|\s[-–—]\s|\s+for\s+|\s+to taste|\bplus\b/i)[0]
    .replace(/^\s*(?:of|x)\s+/i, '')
    .replace(/\s+/g, ' ').trim();
}

export const isUnit = (word) => !!readUnit(word);

/** Does this line begin with an amount? Used when sorting out a pasted recipe. */
export function startsWithAmount(line) {
  const s = tidy(line).replace(LEAD_WORDS, '');
  if (FIXED_NUMBERED.test(s) || FIXED_ARTICLE.test(s)) return true;
  const q = readQty(s);
  if (!q) return false;
  const after = s.slice(q.len).replace(/^[\s-]*/, '').replace(ADJ, '');
  if (/^(?:minutes?|mins?|hours?|hrs?|seconds?|secs?|days?|weeks?|°|degrees?)\b/i.test(after)) return false;
  if (q.article) return !!readUnit(after) || !!fixNoun(after, false).noun;
  return true;
}

/** Any cup, spoon or weight amounts written inside a step. */
export function mentionsAmount(text) {
  const s = plainFractions(text);
  const re = new RegExp(NUM, 'g');
  let m;
  while ((m = re.exec(s))) {
    const u = readUnit(s.slice(m.index + m[0].length).replace(/^[\s-]*/, ''));
    if (u && u.key) return true;
  }
  return false;
}

export const niceNumber = (n) => say(nearest(n, F_CUP));
