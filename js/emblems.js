// Little stamped drawings, so a recipe without a photo still looks like it belongs in a real book.
// Each is drawn in one line weight on a 48 by 48 square. The name of the recipe picks the drawing.
import { fold } from './util.js';

const STEAM = 'M18.5 12.5c0-2.2 2-2.4 2-4.5M24 11.5c0-2.5 2-2.7 2-5M29.5 12.5c0-2.2 2-2.4 2-4.5';
const ART = {
  pancakes: 'M9 30.2c0 2.4 6.7 4.3 15 4.3s15-1.9 15-4.3M9 25.4c0 2.4 6.7 4.3 15 4.3s15-1.9 15-4.3M9 20.6v9.6M39 20.6v9.6M24 16.3c8.3 0 15 1.9 15 4.3 0 1.6-3 3-7.4 3.7-.6 1.9.5 5.4-1.3 5.4-1.7 0-.9-3-1.7-4.9-1.4.1-3 .2-4.6.2-8.3 0-15-1.9-15-4.4s6.7-4.3 15-4.3ZM20.6 15.2l3.2-1.8 4.4 1.3v2.9l-3.3 1.8-4.3-1.3v-2.9ZM20.6 15.2l4.3 1.4 3.3-1.9M24.9 16.6v2.8M5 37.5c3 2 10 3.5 19 3.5s16-1.5 19-3.5',
  cookie: 'M39.6 21.4A16 16 0 1 1 26.6 8.4c-.5 2.6 1 4.6 3.4 4.9-.3 3 1.8 5.2 4.6 4.9.6 2.2 2.6 3.5 5 3.2ZM18.2 18.6a1.9 1.9 0 1 0 .01 0ZM28 24.6a1.9 1.9 0 1 0 .01 0ZM17 28a1.9 1.9 0 1 0 .01 0ZM25.5 33a1.6 1.6 0 1 0 .01 0ZM25 16.2h.01M33.5 30.5h.01M12.8 22.8h.01M36 9.5h.01M39.5 13.5h.01',
  pie: 'M6.5 25.5h35M10 25.5l3.6 10.8c.5 1.5 1.5 2.2 3 2.2h14.8c1.5 0 2.5-.7 3-2.2L38 25.5M9 25.5c0-2.8 2-3.6 3.6-3.3C13.5 16.5 18.2 13 24 13s10.5 3.5 11.4 9.2c1.6-.3 3.6.5 3.6 3.3M24 17v4.5M18.6 18.3l1.6 3.8M29.4 18.3l-1.6 3.8M17.5 30l1.3 4.5M24 30v4.5M30.5 30l-1.3 4.5M21 9.5c0-1.8 1.5-1.9 1.5-3.7M26 9.5c0-1.8 1.5-1.9 1.5-3.7',
  cake: 'M9.5 37V24.5c0-2 1.5-3.5 3.5-3.5h22c2 0 3.5 1.5 3.5 3.5V37M6 37h36M9.5 26.5c2.4 0 2.4 3 4.8 3s2.4-3 4.9-3 2.4 3 4.8 3 2.4-3 4.9-3 2.4 3 4.8 3 2.4-3 4.8-3M17 21v-6M24 21v-6M31 21v-6M17 11.8c-1.3-1.3-.6-2.6 0-3.8.6 1.2 1.3 2.5 0 3.8ZM24 11.8c-1.3-1.3-.6-2.6 0-3.8.6 1.2 1.3 2.5 0 3.8ZM31 11.8c-1.3-1.3-.6-2.6 0-3.8.6 1.2 1.3 2.5 0 3.8ZM12 41h24',
  muffin: 'M13 25.5l2.6 13c.3 1.5 1.2 2.3 2.7 2.3h11.4c1.5 0 2.4-.8 2.7-2.3l2.6-13M20 27l1.2 13.5M28 27l-1.2 13.5M11.5 25.5c-3-.6-4.3-3-3.4-5.3.7-1.9 2.4-2.8 4.2-2.6-.3-3.3 2-5.6 5.2-5.4C18.8 9.3 21.2 7.8 24 7.8s5.2 1.5 6.5 4.4c3.2-.2 5.5 2.1 5.2 5.4 1.8-.2 3.5.7 4.2 2.6.9 2.3-.4 4.7-3.4 5.3-4 .9-21 .9-25 0ZM19 17.5h.01M25.5 13.5h.01M29.5 19.5h.01M22.5 21.5h.01',
  bread: 'M8 25.5c-2.2-1-3.5-2.9-3.5-5.2 0-4.3 4.5-7.3 10-7.3h19c5.5 0 10 3 10 7.3 0 2.3-1.3 4.2-3.5 5.2v8c0 1.7-1 2.5-2.5 2.5h-27C9 36 8 35.2 8 33.5v-8ZM16 13c-1.5 2.5-1 5 .5 6.5M24 13c-1.5 2.5-1 5 .5 6.5M32 13c-1.5 2.5-1 5 .5 6.5M13.5 30.5h21',
  soup: `M5.5 22h37c0 7.5-4.2 13.3-10.5 16v2.5H16V38C9.7 35.3 5.5 29.5 5.5 22ZM11 26.5c1 3 2.8 5.3 5 6.8${STEAM}`,
  pot: 'M10 20.5h28v14c0 3-1.8 5-5 5H15c-3.2 0-5-2-5-5v-14ZM10 25H6.8c-1.5 0-2.3-.8-2.3-2.2 0-1.3.8-2.1 2.3-2.1M38 25h3.2c1.5 0 2.3-.8 2.3-2.2 0-1.3-.8-2.1-2.3-2.1M8.5 20.5c0-1.8 1-2.8 2.8-2.8h25.4c1.8 0 2.8 1 2.8 2.8M14 17.7c1.5-3 5.3-4.7 10-4.7s8.5 1.7 10 4.7M22 13c0-3 4-3 4 0M15.5 30v2.5c0 1.3.7 2 2 2',
  pasta: 'M6 24.5h36c-.5 6.3-3.6 10.8-9 13.5v2H15v-2c-5.4-2.7-8.5-7.2-9-13.5ZM10 24.5c-.5-4.5 3-7.5 6.5-6.5 1-3.5 6-4.5 8.5-1.5 3-2.5 7.5-1 8 2.5 3-.3 5.2 2.2 4.8 5.5M15.5 24.5c-.5-3 2.5-4.7 4.5-3 1.5 1.2 1.2 2.3.8 3M24.5 24.5c-1-3.2 2.3-5.5 5-4 1.8 1 2 2.7 1.5 4M20.5 17.5c1.8.3 3 1.5 3.5 3M31.5 15l7-9.5M34 16.5l7-9.5',
  salad: 'M5.5 24.5h37c0 7-4 12.5-10 15H15.5c-6-2.5-10-8-10-15ZM11.5 24.5c-3-4.5-1-9.5 4-10 .5-4.5 6-7 9.5-4 4-2 8.5.5 8.5 4.8 4 .8 5.7 5.2 3 9.2M15.5 14.5c1.5 3 2.5 6 2.5 10M25 10.5c-.8 4.5-.8 9.5 0 14M33.5 15.3c-2 2.5-3 5.5-3.2 9.2M20.5 17.5l4.2 2.3M29 15.5l-4 3',
  bird: 'M27.5 8.5c6.5-2 13 3 12.5 10.5-.6 9-8.5 13.5-16.5 12.5l-6.7 6.7c.8 1.8.4 3.6-1 4.5-1.5 1-3.3.5-4-1.2-1.7-.6-2.3-2.4-1.4-3.9.9-1.5 2.7-1.9 4.5-1.2l6.5-6.5C19.6 21.5 21 10.5 27.5 8.5ZM34.5 14.5c1.7 2 1.9 4.8.5 7.5M30.5 25.5c-1 .6-2.2 1-3.5 1.2',
  fish: 'M6 24c5-7.5 11.5-11 18.5-11 5.5 0 10 2.7 13.3 7.2L43 15.5c-.8 5.5-.8 11.5 0 17l-5.2-4.7C34.5 32.3 30 35 24.5 35 17.5 35 11 31.5 6 24ZM18 16c2.5 5 2.5 11 0 16M12.8 22.5h.01M24.5 20.5c1.2 0 1.8 1.4 3 1.4M24.5 27.5c1.2 0 1.8-1.4 3-1.4M31 24c1 0 1.5-1 2.5-1',
  meat: 'M14 11.5c8-4 19.5-3 24.5 4.5 4.5 7 1.5 16.5-6.5 20.5-6.5 3.2-11.5.2-15.5-3.5-3-2.8-7.5-3-9.5-7C4.5 21 8 14.5 14 11.5ZM16.5 16c6-3 13.7-2.3 17.2 2.7 3 4.5.8 10.6-4.2 13.3-3.7 2-6.8.4-9.5-2.2-2.4-2.3-6-2.3-7.3-5-1.3-3 .3-6.9 3.8-8.8ZM21.5 19a3.2 3.2 0 1 0 .01 0ZM28.5 22.5c1.2 1.5 1.1 3.5-.2 5',
  taco: 'M5.5 33c0-10.5 8-18.5 18.5-18.5S42.5 22.5 42.5 33c0 2-1 3-3 3h-31c-2 0-3-1-3-3ZM8.5 23.5c-2.2-1.8-1.5-5 1.2-5.5 0-3 3-4.7 5.5-3.5.5-3 4-4.5 6.3-2.7 2-2.3 5.5-2 6.8.6 2.7-1 5.3.6 5.5 3.4 2.8-.3 4.7 2.3 3.7 4.7 2 .6 2.7 2.2 2.2 3.7M14 29h.01M20.5 23h.01M23.5 30.5h.01M29.5 25h.01M34 31h.01',
  pizza: 'M24 42 7.5 14.5C17.5 7.5 30.5 7.5 40.5 14.5L24 42ZM10.2 19c8.5-5.5 19.1-5.5 27.6 0M20.5 21.5a2.5 2.5 0 1 0 .01 0ZM29 24.5a2.2 2.2 0 1 0 .01 0ZM23.5 32a2 2 0 1 0 .01 0Z',
  egg: 'M20 9c6-2 9 2.5 13 4 5 1.8 8.5 5.5 7.5 11-.8 4.8-5 5.5-7 9.5-2.2 4.5-7 7-12 5-4.6-1.8-4.5-6-8.5-9C8.5 26.2 5.5 23 7 18c1.5-4.8 7.5-7.2 13-9ZM24.5 18a6.5 6.5 0 1 0 .01 0ZM21.3 23.5c.4-1.3 1.3-2.2 2.7-2.6',
  casserole: 'M8.5 22.5h31v10.5c0 2.7-1.6 4.5-4.5 4.5H13c-2.9 0-4.5-1.8-4.5-4.5V22.5ZM8.5 26H6c-1.3 0-2-.7-2-1.7s.7-1.8 2-1.8M39.5 26H42c1.3 0 2-.7 2-1.7s-.7-1.8-2-1.8M6 22.5h36M11 22.5c.5-2.8 3-4 5-2.7 1-2.5 4.5-2.8 5.7-.6 1.5-2 4.7-1.9 5.8.4 1.7-1.7 4.8-1.2 5.5 1 1.9-.5 3.6.3 4 1.9M19 13.5c0-2 1.7-2.1 1.7-4M27 13.5c0-2 1.7-2.1 1.7-4M14 32h9',
  rice: 'M6 23.5h36c0 7-4 12.7-10 15.5v2H16v-2c-6-2.8-10-8.5-10-15.5ZM10.5 23.5C11 16.5 16.7 12 24 12s13 4.5 13.5 11.5M17.5 19.5h.01M22 16h.01M26 20h.01M30.5 17h.01M20.5 22h.01M32.5 21.5h.01M34 13.5 41 5M37 15l6.5-8',
  mug: `M10.5 18h23v15.5c0 3.7-2.3 6-6 6h-11c-3.7 0-6-2.3-6-6V18ZM33.5 21.5h3.3c3 0 4.7 1.8 4.7 4.7s-1.7 4.8-4.7 4.8h-3.3M15 23v9.5M17 13.5c0-2 1.8-2.2 1.8-4.2M22 13.5c0-2 1.8-2.2 1.8-4.2M27 13.5c0-2 1.8-2.2 1.8-4.2`,
  jar: 'M14 13.5h20M15.5 7.5h17c1 0 1.5.5 1.5 1.5v3c0 1-.5 1.5-1.5 1.5h-17c-1 0-1.5-.5-1.5-1.5V9c0-1 .5-1.5 1.5-1.5ZM15.5 13.5c-.5 2.5-3.5 3.5-3.5 7.5v16c0 2.5 1.5 4 4 4h16c2.5 0 4-1.5 4-4V21c0-4-3-5-3.5-7.5M12 22.5h24M12 34h24M24 31.5c-2.6-1.8-4-3.2-4-5 0-2.4 3-2.9 4-.8 1-2.1 4-1.6 4 .8 0 1.8-1.4 3.2-4 5Z',
  ice: 'M15.5 22.5 24 42.5l8.5-20M18 28.5l9.5 5.5M30 28.5l-9.5 5.5M13 22.5c-2.5 0-3.7-1.2-3.7-2.9 0-1.5 1-2.6 2.5-2.8-.3-6.8 4.7-11.3 12.2-11.3s12.5 4.5 12.2 11.3c1.5.2 2.5 1.3 2.5 2.8 0 1.7-1.2 2.9-3.7 2.9-1.7 0-2.7-1.3-4.2-1.3s-2.3 1.3-4 1.3-2.5-1.3-4-1.3-2.3 1.3-4 1.3-2.5-1.3-3.2-1.3-1.5 1.3-2.6 1.3ZM17.5 14c.6-2 2-3.3 4-3.8',
  burger: 'M7.5 20.5C8 13.5 14.5 9 24 9s16 4.5 16.5 11.5c0 .8-.4 1.2-1.2 1.2H8.7c-.8 0-1.2-.4-1.2-1.2ZM8 32.5h32v2c0 3-1.8 4.5-4.5 4.5h-23C9.8 39 8 37.5 8 34.5v-2ZM6 27c2.3 0 2.7 2 5 2s2.7-2 5-2 2.7 2 5 2 2.7-2 5-2 2.7 2 5 2 2.7-2 5-2 2.7 2 6 1.5M18.5 14.5h.01M24.5 13h.01M30 15.5h.01M22 17.5h.01',
  spoon: 'M24 5c6 0 9.5 5.2 9.5 10.8 0 5-2.9 8.5-6.8 9.6-.6.2-.8.6-.8 1.2L27 40c.1 2.1-1.2 3.5-3 3.5S20.9 42.1 21 40l1.1-13.4c0-.6-.2-1-.8-1.2-3.9-1.1-6.8-4.6-6.8-9.6C14.5 10.2 18 5 24 5ZM24 20.8c-3.2-2.2-4.9-4-4.9-6.5 0-3 3.7-3.7 4.9-1.1 1.2-2.6 4.9-1.9 4.9 1.1 0 2.5-1.7 4.3-4.9 6.5Z',
};

// The first line that fits wins, so "pancake" comes before "cake" and "meatloaf" before "loaf".
const WORDS = [
  ['pancakes', /pancake|waffle|crepe|flapjack|french toast|blintz/],
  ['ice', /ice cream|sorbet|gelato|sundae|popsicle|sherbet/],
  ['pizza', /pizza|calzone|flatbread|stromboli/],
  ['taco', /taco|burrito|quesadilla|enchilada|fajita|nacho|tostada|tamale/],
  ['burger', /burger|sandwich|slider|sloppy|hoagie|panini|\bsubs?\b|hot dog|\bblt\b|\bwraps?\b/],
  ['soup', /soup|chowder|bisque|broth|ramen|\bpho\b|minestrone/],
  ['salad', /salad|slaw/],
  ['jar', /\bjam\b|jelly|pickle|salsa|\bdips?\b|dressing|vinaigrette|preserve|chutney|hummus|guacamole|pesto|granola|seasoning|\brub\b|relish|syrup|applesauce/],
  ['pasta', /pasta|spaghetti|noodle|lasagn|macaroni|\bmac\b|ziti|alfredo|fettuccin|ravioli|carbonara|linguin|penne|gnocchi|stroganoff|meatball/],
  ['pot', /chili|stew|curry|gravy|gumbo|jambalaya|sauce|beans|lentil|pot roast|slow cooker|crock ?pot|instant pot|goulash/],
  ['bird', /chicken|turkey|duck|\bwings?\b|\bhen\b|drumstick/],
  ['fish', /fish|salmon|tuna|shrimp|\bcod\b|tilapia|crab|scallop|halibut|trout|lobster|clam/],
  ['cookie', /cookie|biscotti|shortbread|gingersnap|snickerdoodle|macaro+n|gingerbread|\bbars?\b/],
  ['muffin', /muffin|cupcake|scone|popover/],
  ['cake', /cake|brownie|torte|gateau|tiramisu|trifle|frosting|icing/],
  ['pie', /\bpies?\b|tart|quiche|galette|cobbler|crumble|crisp|strudel|turnover/],
  ['meat', /steak|beef|pork|\bham\b|ribs?\b|brisket|lamb|meatloaf|meat loaf|sausage|bacon|roast|kebab|venison/],
  ['egg', /\beggs?\b|omelet|frittata|deviled|breakfast|scramble|benedict/],
  ['bread', /bread|loaf|\brolls?\b|\bbuns?\b|toast|bagel|focaccia|biscuit|dough|pretzel|cornbread|croissant|donut|doughnut|cinnamon/],
  ['rice', /rice|risotto|stir.?fry|pilaf|sushi|quinoa|paella/],
  ['casserole', /casserole|bake\b|baked|gratin|scalloped|potato|stuffing|hash|au gratin|squash/],
  ['mug', /\btea\b|coffee|cocoa|hot chocolate|latte|smoothie|lemonade|punch|eggnog|cider|juice|margarita|cocktail|milkshake|oatmeal|porridge/],
  ['salad', /broccoli|kale|spinach|asparagus|green|vegetable|veggie|carrot|zucchini|brussels|cabbage/],
];
const guesses = new Map();
export function emblemName(name) {
  const n = fold(name || '');
  if (!guesses.has(n)) guesses.set(n, (WORDS.find(([, re]) => re.test(n)) || ['spoon'])[0]);
  return guesses.get(n);
}
export const EMBLEMS = Object.keys(ART);

const NS = 'http://www.w3.org/2000/svg';
export function emblem(kind, cls = '') {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 48 48');
  s.setAttribute('class', `emblem ${cls}`.trim());
  s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', ART[kind] || ART.spoon);
  p.setAttribute('pathLength', '100');
  s.append(p);
  return s;
}
export const emblemFor = (name, cls) => emblem(emblemName(name), cls);

/** The mark on the cover: a wooden spoon with a heart cut out of it. */
export const MARK = {
  spoon: 'M48 4C74 4 88 30 88 56c0 26-14 42-31 47-2 .7-2.8 2.5-2.7 6L58 172c.5 10-4 16-10 16s-10.5-6-10-16l3.7-63c.1-3.5-.7-5.3-2.7-6C22 98 8 82 8 56 8 30 22 4 48 4Z',
  heart: 'M48 79C34 69 25.5 60 25.5 47.5c0-8 6-13.5 12.7-13.5 4.3 0 7.7 2.3 9.8 6 2.1-3.7 5.5-6 9.8-6 6.7 0 12.7 5.5 12.7 13.5C70.5 60 62 69 48 79Z',
};
/** Foil that takes its color from wherever it's put, so a blue book gets silver and a red one gets gold. */
let count = 0;
export function foilFill(svg) {
  const id = `foil-${++count}`;
  const g = document.createElementNS(NS, 'linearGradient');
  for (const [k, v] of Object.entries({ id, x1: 0, y1: 0, x2: 1, y2: 1 })) g.setAttribute(k, v);
  for (const [cls, at] of [['f2', 0], ['f1', 0.32], ['f2', 0.55], ['f3', 0.82], ['f2', 1]]) {
    const stop = document.createElementNS(NS, 'stop');
    stop.setAttribute('class', cls);
    stop.setAttribute('offset', at);
    g.append(stop);
  }
  svg.prepend(g);
  svg.style.setProperty('fill', `url(#${id})`);
  return svg;
}
export function mark(cls = '') {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 96 192');
  s.setAttribute('class', `mark ${cls}`.trim());
  s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', `${MARK.spoon}${MARK.heart}`);
  p.setAttribute('fill-rule', 'evenodd');
  p.setAttribute('pathLength', '100');
  s.append(p);
  return foilFill(s);
}
