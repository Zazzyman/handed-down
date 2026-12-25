// Cook mode helpers: which ingredients a step uses, and which times it mentions.
import { ingredientName, isHeading, plainFractions, toNumber } from './amounts.js';

const DESCRIBE = new Set(('large small medium extra fresh freshly chopped minced diced sliced grated shredded ground unsalted salted melted softened cold warm hot room temperature all purpose all-purpose plain virgin extra-virgin kosher sea fine finely coarse coarsely packed lightly firmly light dark whole boneless skinless bone-in ripe dried dry frozen canned organic good quality low sodium low-sodium reduced fat peeled crushed toasted cooked uncooked raw divided optional heaping beaten sifted cubed halved thinly thickly roughly pure real your favorite favourite plus more a an the of and or into about yellow white red green black sweet english instant active quick old-fashioned self-rising self-raising granulated table cooking thick thin big medium-sized day-old leftover store-bought homemade').split(' '));
// When the last word says little on its own, the first word is the useful one.
const VAGUE_TAIL = new Set('extract powder mix sauce juice zest seed flake leaf clove breast thigh wing drumstick fillet stalk sprig stick slice piece paste cube head bunch chop crumb'.split(' '));
const NEVER_ALONE = new Set('cream baking half cooking ice hot stick mix whipping condensed evaporated bread'.split(' '));

export function stem(w) {
  w = w.toLowerCase().replace(/['’]s$/, '');
  if (w.length < 4) return w;
  if (/ies$/.test(w)) return w.slice(0, -3) + 'y';
  if (/leaves$/.test(w)) return 'leaf';
  if (/halves$/.test(w)) return 'half';
  if (/(?:o|ch|sh|x|ss)es$/.test(w)) return w.slice(0, -2);
  if (/s$/.test(w) && !/ss$|us$/.test(w)) return w.slice(0, -1);
  return w;
}
const words = (s) => (s.toLowerCase().match(/[a-zà-ÿñ]+(?:[-'’][a-zà-ÿñ]+)*/g) || []);

function keysFor(line) {
  const all = words(ingredientName(line).split(/\s+or\s+/i)[0]);
  let core = all.filter((w) => !DESCRIBE.has(w)).map(stem);
  if (!core.length) core = all.slice(-1).map(stem);
  // "white onion", "red pepper": keep the colour for telling two apart.
  const full = all.map(stem);
  return { full, core };
}

const DRY = /\b(?:flour|sugar|salt|baking|soda|cocoa|cornstarch|cinnamon|nutmeg|ginger|clove|allspice|spice|powder|yeast|oat|cornmeal)/i;
const WET = /\b(?:egg|milk|buttermilk|oil|butter|vanilla|water|yogurt|sour cream|honey|syrup|molasses|juice|cream)/i;

function findSeq(tokens, seq, taken) {
  const hits = [];
  for (let i = 0; i + seq.length <= tokens.length; i++) {
    let ok = true;
    for (let j = 0; j < seq.length; j++) if (tokens[i + j] !== seq[j] || taken[i + j]) { ok = false; break; }
    if (ok) hits.push(i);
  }
  return hits;
}

/** For every step, the indexes of the ingredients it mentions. */
export function matchSteps(steps, ingredients, overrides = {}) {
  const items = ingredients.map((line, i) => (isHeading(line) ? null : { i, line, ...keysFor(line) })).filter(Boolean);
  const usedSoFar = new Set();
  return steps.map((step) => {
    const own = overrides[step];
    let found;
    if (Array.isArray(own)) {
      found = new Set(items.filter((it) => own.includes(it.line)).map((it) => it.i));
    } else {
      found = matchOne(step, items, usedSoFar);
    }
    for (const i of found) usedSoFar.add(i);
    return [...found].sort((a, b) => a - b);
  });
}

function matchOne(step, items, usedSoFar) {
  const found = new Set();
  const lower = step.toLowerCase();
  const tokens = words(step).map(stem);
  const taken = new Array(tokens.length).fill(false);

  if (/\b(?:all|everything)\b[^.]{0,20}\bingredients\b|\bcombine everything\b|\bmix everything\b|\beverything (?:in|into|together)\b/.test(lower)) {
    for (const it of items) found.add(it.i);
    return found;
  }
  if (/\bdry ingredients\b/.test(lower)) for (const it of items) if (DRY.test(it.line) && !/brown butter|sour/i.test(it.line)) found.add(it.i);
  if (/\bwet ingredients\b/.test(lower)) for (const it of items) if (WET.test(it.line) && !/buttermilk powder/i.test(it.line)) found.add(it.i);
  if (/\b(?:remaining|rest of the|other) ingredients\b/.test(lower)) for (const it of items) if (!usedSoFar.has(it.i)) found.add(it.i);

  const claim = (hits, len) => { for (const h of hits) for (let j = 0; j < len; j++) taken[h + j] = true; };

  // Longest names first, so "brown sugar" is not mistaken for "sugar".
  const phrases = [];
  for (const it of items) {
    const seen = new Set();
    for (const seq of [it.full, it.core, it.full.slice(-2), it.core.slice(-2)]) {
      const k = seq.join(' ');
      if (seq.length >= 2 && !seen.has(k)) { seen.add(k); phrases.push({ it, seq }); }
    }
  }
  phrases.sort((a, b) => b.seq.length - a.seq.length);
  const claimed = [];
  for (const { it, seq } of phrases) {
    const key = seq.join(' ');
    const again = claimed.find((c) => c.key === key);
    const hits = findSeq(tokens, seq, taken);
    if (hits.length) { found.add(it.i); claim(hits, seq.length); claimed.push({ key }); } else if (again) found.add(it.i);
  }
  const single = (pick) => {
    const byWord = new Map();
    for (const it of items) {
      if (found.has(it.i)) continue;
      const w = pick(it);
      if (w) { if (!byWord.has(w)) byWord.set(w, []); byWord.get(w).push(it); }
    }
    for (const [w, its] of byWord) {
      const hits = findSeq(tokens, [w], taken);
      if (!hits.length) continue;
      for (const it of its) found.add(it.i);
      claim(hits, 1);
    }
  };
  single((it) => { const t = it.core[it.core.length - 1]; return VAGUE_TAIL.has(t) && it.core.length > 1 ? null : t; });
  single((it) => (it.core.length > 1 && !NEVER_ALONE.has(it.core[0]) && !/^(?:broth|stock|soup|gravy|bouillon)$/.test(it.core[it.core.length - 1]) ? it.core[0] : null));

  if (/\bseason\b|\bseasoning\b/.test(lower)) {
    for (const it of items) if (/^(?:salt|pepper)$/.test(it.core[it.core.length - 1]) || /\bsalt\b|\bblack pepper\b/i.test(it.line)) found.add(it.i);
  }
  return found;
}

// ---------- times ----------
const N = '(?:\\d+\\s+\\d+\\/\\d+|\\d+\\/\\d+|\\d*\\.\\d+|\\d+)';
const UNIT = '(hours?|hrs?|hr|h|minutes?|mins?|min|seconds?|secs?|sec)';
const VERBS = [
  [/\bbak(?:e|ing)\b/, 'Bake'], [/\broast(?:ing)?\b/, 'Roast'], [/\bbroil(?:ing)?\b/, 'Broil'], [/\bsimmer(?:ing)?\b/, 'Simmer'],
  [/\bboil(?:ing)?\b/, 'Boil'], [/\bfry(?:ing)?\b/, 'Fry'], [/\bsaut[eé](?:ing)?\b/, 'Sauté'], [/\bsear(?:ing)?\b/, 'Sear'], [/\bgrill(?:ing)?\b/, 'Grill'],
  [/\bsteam(?:ing)?\b/, 'Steam'], [/\b(?:chill|refrigerat\w+|fridge)\b/, 'Chill'], [/\bfreez(?:e|er|ing)\b/, 'Freeze'],
  [/\b(?:rest|stand|sit)(?:ing)?\b/, 'Rest'], [/\b(?:rise|rising|proof)\b/, 'Rise'], [/\bcool(?:ing)?\b/, 'Cool'], [/\bmarinat\w+\b/, 'Marinate'],
  [/\bsoak(?:ing)?\b/, 'Soak'], [/\bknead(?:ing)?\b/, 'Knead'], [/\b(?:beat|whisk|mix)(?:ing)?\b/, 'Mix'], [/\bstir(?:ring)?\b/, 'Stir'],
  [/\btoast(?:ing)?\b/, 'Toast'], [/\bmicrowav\w+\b/, 'Microwave'], [/\breduc\w+\b/, 'Reduce'], [/\bsteep(?:ing)?\b/, 'Steep'],
  [/\bbrown(?:ing|ed)?\b/, 'Brown'], [/\bcook(?:ing)?\b/, 'Cook'],
];
const SAID = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, eighteen: 18, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, ninety: 90 };
const WORDS = `(?:twenty|thirty|forty|fifty)[\\s-]+five|${Object.keys(SAID).join('|')}`;
const num = (w) => (/^an?$/i.test(w) ? 1 : /[\s-]/.test(w) ? w.toLowerCase().split(/[\s-]+/).reduce((a, x) => a + SAID[x], 0) : SAID[w.toLowerCase()] || +w);
const toSec = (n, u) => n * (/^h/i.test(u) ? 3600 : /^m/i.test(u) ? 60 : 1);

/** Times in a step: [{seconds, max, text, name}] */
export function findTimes(step, fallbackName = 'Timer') {
  const s = plainFractions(step)
    .replace(/\bthree[\s-]+quarters? of an hour\b/gi, '45 minutes').replace(/\b(?:a )?quarter (?:of an )?hour\b/gi, '15 minutes')
    .replace(new RegExp(`\\b(\\d+|an?|${WORDS})\\s+(hour|minute)s?\\s+and\\s+(?:a|one)\\s+(half|quarter)\\b`, 'gi'), (m, n, u, p) => `${num(n)} 1/${/half/i.test(p) ? 2 : 4} ${u}s`)
    .replace(new RegExp(`\\b(\\d+|${WORDS})\\s+and\\s+(?:a|one)\\s+(half|quarter)\\s+(?=(?:hour|minute)s?\\b)`, 'gi'), (m, n, p) => `${num(n)} 1/${/half/i.test(p) ? 2 : 4} `)
    .replace(new RegExp(`\\b(${WORDS})(?=[\\s-]+(?:(?:to|or)\\s+(?:\\d+|${WORDS})[\\s-]+)?(?:hours?|minutes?|mins?|seconds?)\\b)`, 'gi'), (w) => num(w))
    .replace(/\bhalf an? hour\b/gi, '30 minutes').replace(/\ban hour and a half\b/gi, '1 1/2 hours').replace(/\b(?:an|one) hour\b/gi, '1 hour')
    .replace(/\b(?:a|one) minute\b/gi, '1 minute')
    .replace(/\b(two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty|forty|forty-five|sixty)(?=[\s-]+(?:to\s+\w+\s+)?(?:hours?|minutes?|seconds?)\b)/gi,
      (w) => ({ two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, fifteen: 15, twenty: 20, thirty: 30, forty: 40, 'forty-five': 45, sixty: 60 })[w.toLowerCase()]);
  const re = new RegExp(`(${N})(?:\\s*(?:-|–|—|to|or)\\s*(${N}))?[\\s-]*${UNIT}\\b\\.?(?:\\s*(?:and|,)?\\s*(${N})[\\s-]*(minutes?|mins?|min|seconds?|secs?|sec)\\b)?`, 'gi');
  const out = [];
  let m;
  while ((m = re.exec(s))) {
    const before = s.slice(0, m.index);
    const after = s.slice(m.index + m[0].length);
    if (/\b(?:every|each)\s*$/i.test(before) || /^\s*(?:per|a)\s+(?:pound|lb|side)?\b(?:pound|lb)/i.test(after) || /^\s*(?:per|before serving|ahead)\b/i.test(after)) continue;
    let seconds = toSec(toNumber(m[1]), m[3]);
    let max = m[2] ? toSec(toNumber(m[2]), m[3]) : seconds;
    if (m[4]) { const extra = toSec(toNumber(m[4]), m[5]); seconds += extra; max += extra; }
    if (!(seconds >= 5) || seconds > 48 * 3600) continue;
    if (max < seconds) max = seconds;
    const sentence = before.slice(Math.max(before.lastIndexOf('. '), before.lastIndexOf('; ')) + 1).toLowerCase();
    let name = null;
    let at = -1;
    for (const [r, label] of VERBS) {
      const g = new RegExp(r.source, 'g');
      let v;
      while ((v = g.exec(sentence))) if (v.index > at) { at = v.index; name = label; }
    }
    if (!name) for (const [r, label] of VERBS) if (r.test(after.split(/[.;]/)[0].toLowerCase())) { name = label; break; }
    out.push({ seconds: Math.round(seconds), max: Math.round(max), text: m[0].trim(), name: name || fallbackName });
  }
  return out;
}

export function sayDuration(sec) {
  sec = Math.round(sec);
  const hr = Math.floor(sec / 3600);
  const min = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const out = [];
  if (hr) out.push(`${hr} hr`);
  if (min) out.push(`${min} min`);
  if (s && !hr) out.push(`${s} sec`);
  return out.join(' ') || '0 min';
}
