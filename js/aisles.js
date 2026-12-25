// Turns ingredient lines into a shopping list: what to buy, how much, and where in the store.
import { addLines, amountText, ingredientName } from './amounts.js';
import { stem } from './steps.js';
import { fold, uid } from './util.js';

// Words about what to do at home. In the store, "softened butter" is just butter.
const PREP = /\b(?:softened|melted|chopped|diced|minced|sliced|grated|shredded|peeled|crushed|beaten|sifted|packed|cubed|halved|quartered|mashed|toasted|cooked|uncooked|divided|optional|finely|coarsely|roughly|thinly|lightly|firmly|freshly|room temperature|cold(?! cuts)|warm|hot(?! (?:dogs?|sauce|peppers?|fudge|cocoa|chocolate|links?|sausage)\b)|large|medium|small|extra-large|good quality|heaping|leftover|ripe)\b/gi;

/** "1 can tomatoes" and "2 tomatoes" are in different parts of the store. */
const CANNED = /\b(?:cans?|canned|tins?|tinned|jars?|jarred)\b/i;
const canned = (lines) => lines.some((l) => CANNED.test(l));

export function shopName(line) {
  // Crushed, diced or sliced is what the can says, so it stays.
  const name = ingredientName(line).replace(canned([line]) ? /\b(?:optional|divided|room temperature)\b/gi : PREP, ' ').replace(/^\s*(?:of|and)\s+/i, '').replace(/\s+/g, ' ').replace(/^[\s,-]+|[\s,-]+$/g, '');
  return name || String(line).trim();
}
export const shopKey = (name) => fold(name).split(/[^a-z0-9à-ÿ]+/).filter(Boolean).map(stem).join(' ');

/** Things nearly every kitchen has, so they start out unticked. */
export const usuallyHome = (line) => /^(?:(?:ice |tap |boiling )?water|ice(?: cubes?)?|(?:kosher |sea |table |fine )?salt|(?:ground )?(?:black )?pepper|salt (?:and|&) (?:ground )?(?:black )?pepper|(?:cooking|nonstick|non-stick) spray)$/i.test(shopName(line));

/** Adds one line to a list. The same thing from two recipes becomes one entry, with the amounts added when they can be. */
export function mergeLine(items, line, recipe = '') {
  const name = shopName(line);
  const key = shopKey(name) + (canned([line]) ? ' can' : '');
  const hit = items.find((i) => !i.done && i.key === key);
  if (!hit) {
    const it = { id: uid(), key, name, lines: [String(line).trim()], recipes: recipe ? [recipe] : [], done: false };
    items.push(it);
    return it;
  }
  let sum = null;
  const at = hit.lines.findIndex((l) => { sum = addLines(l, line); return sum; });
  if (at >= 0) { hit.lines[at] = sum; hit.name = shopName(sum); } else if (amountText(line) && !hit.lines.includes(line)) hit.lines.push(String(line).trim());
  if (recipe && !hit.recipes.includes(recipe)) hit.recipes.push(recipe);
  return hit;
}
export const howMuch = (it) => it.lines.map(amountText).filter(Boolean).join(' + ');

// First match wins, so "chicken broth" is a pantry thing and "chicken thighs" are not.
export const AISLES = ['Fruit and vegetables', 'Bread', 'Meat and fish', 'Dairy and eggs', 'Baking and spices', 'Pantry', 'Frozen', 'Everything else'];
const RULES = [
  [5, /cones?\b|soup mix|gravy|\bsoups?\b|cream(?:ed|[- ]style) (?:corn|spinach)|coconut (?:milk|cream|water)|(?:black|kidney|pinto|navy|white|lima|chili|baked|refried|garbanzo|cannellini|northern|butter|pork and) beans/],
  [6, /\bfrozen\b|ice cream|puff pastry|sorbet|sherbet|cool whip|whipped topping|tater tot|hash ?brown|phyllo|filo\b|popsicle/],
  [3, /crescent|refrigerated|cinnamon rolls?|(?:pizza|cookie|biscuit) dough|orange juice|velveeta|colby|monterey|\bjack\b|egg ?nog|creamer/],
  [4, /baking soda|(?:cake|brownie|pancake|muffin|biscuit|cornbread|cookie|waffle) mix|gingerbread|pudding|jell-?o\b|pie filling|\bcrusts?\b|bisquick|jiffy|crisco|corn ?starch|corn ?meal|lemon pepper|(?:poppy|sesame|celery|fennel|caraway|mustard|cumin|anise|chia|flax) ?seed|dill weed|(?:dry|ground) (?:mustard|sage)|^(?:whole )?cloves?$|peppermint|cand(?:y|ies)|caramel|butterscotch|m ?& ?m|hershey/],
  [1, /tortillas?(?!s? chips?)|\bbuns?\b|stuffing cube/],
  [5, /\bsauce\b|\bsalsa\b|vinegar|\bjelly\b|\bjam\b|preserves|syrup|relish|worcestershire|\bro-?tel\b|pimi?ento|(?:french )?fried onion|chestnut|corn ?flake|krispie|chex|cheerio|cereal|popcorn|pretzel|(?:tortilla|potato|corn|pita) chip|\bcookies?\b|gingersnap|wafer|oreo|nutella|lemonade|\bcoke\b|\bcola\b|sprite|ginger ale|root beer|\bbeer\b|(?:club |cream )?soda\b|(?:apple|cranberry|grape|pineapple|tomato|v8|fruit) juice|dried (?:cranberr|cherr|fruit|apricot|fig|mango|apple|blueberr)|craisin|pumpkin pur|noodle|ranch dressing|cooking spray|instant (?:mashed )?potato/],
  [2, /hot dogs?|hot links?|cold cuts|brisket|kielbasa|salami|bologna|meatball|andouille|bratwurst|\bbrats?\b|pancetta|sirloin|\bchuck\b|tenderloin|hamburger|wiener|lunch ?meat/],
  [5, /broth|stock\b|bouillon|\b(?:tomato|fish|soy|hot|worcestershire|bbq|barbecue|teriyaki|oyster|pasta|pizza|enchilada|chili|cranberry|apple) ?sauce|applesauce|tomato paste|(?:crushed|canned|sun-dried|stewed) tomato|passata|peanut butter|almond butter|coconut milk|cream of (?!tartar)|breadcrumb|bread crumb|panko|cracker|crouton|taco shell/],
  [4, /powder|flour|sugar|baking soda|yeast|vanilla|cocoa|chocolate|cinnamon|nutmeg|allspice|cardamom|ground (?:ginger|clove|mustard|coriander|cumin)|cumin|paprika|cayenne|turmeric|curry|oregano|dried|seasoning|bay lea|pepper flake|peppercorn|black pepper|white pepper|\bsalt\b|\bspice|extract|sprinkle|cornstarch|cream of tartar|molasses|condensed milk|evaporated milk|marshmallow|shortening|gelatin|food colou?ring|frosting|icing|cornmeal/],
  [0, /eggplant|butternut|squash|buttercup/],
  [2, /chicken|beef|pork|turkey|bacon|sausage|\bham\b|lamb|veal|steak|mince\b|prosciutto|pepperoni|chorizo|salmon|tuna|shrimp|prawn|\bcod\b|tilapia|halibut|\bfish\b|crab|lobster|scallop|clam|mussel|\broast\b|\bribs?\b/],
  [3, /milk|cream|cheese|butter|\beggs?\b|\byolks?\b|egg white|yogh?urt|half[- ]and[- ]half|parmesan|mozzarella|cheddar|feta|ricotta|gruyere|swiss|provolone|gouda|\bbrie\b|queso|margarine|ghee/],
  [1, /\bbread\b|\bbuns?\b|tortilla|\brolls?\b|pita|naan|bagel|baguette|brioche|english muffin|croissant|ciabatta|sourdough/],
  [0, /apple|banana|berr(?:y|ie)|lemon|lime|orange|peach|pear\b|pears\b|plum|grape|cherr|melon|mango|pineapple|avocado|tomato|onion|shallot|scallion|leek|garlic|ginger|potato|yam\b|carrot|celery|pepper|lettuce|spinach|kale|chard|cabbage|broccoli|cauliflower|cucumber|zucchini|mushroom|green bean|\bpeas?\b|corn\b|asparagus|beet|radish|turnip|parsnip|pumpkin|parsley|cilantro|basil|thyme|rosemary|sage|dill|mint|chive|herb|salad|arugula|jalape|chil[ei]|sprout|fennel|okra|rhubarb|\bgreens\b|poblano|serrano|habanero|slaw|bok choy|endive|radicchio|watercress|artichoke|kiwi|pomegranate|nectarine|apricot|persimmon|papaya|cantaloupe|honeydew|clementine|tangerine|mandarin|rutabaga|jicama|tomatillo|\bfigs?\b/],
  [5, /pasta|spaghetti|macaroni|noodle|penne|lasagn|\brice\b|quinoa|couscous|barley|\boats?\b|oatmeal|granola|cereal|bean|lentil|chickpea|\boil\b|vinegar|honey|syrup|\bjam\b|jelly|mustard|ketchup|mayo|mayonnaise|salsa|olive|pickle|caper|\bnuts?\b|almond|walnut|pecan|cashew|peanut|pistachio|raisin|cranberr|\bdates?\b|coconut|seed|tea\b|coffee|wine|tahini|stuffing|soup/],
];
export function aisleOf(name, lines = []) {
  const n = fold(name);
  const hit = RULES.find(([, re]) => re.test(n));
  const at = hit ? hit[0] : 7;
  if (!canned(lines)) return at;
  // Biscuits and whipped cream in a can are kept cold. Most other cans and jars are not.
  if (/biscuit|\brolls?\b/.test(n)) return 3;
  return [0, 2, 7].includes(at) ? 5 : at;
}

export function listText(items) {
  const open = items.filter((i) => !i.done);
  return AISLES.map((a, n) => {
    const here = open.filter((i) => aisleOf(i.name, i.lines) === n);
    return here.length ? `${a}\n${here.map((i) => `- ${i.name}${howMuch(i) ? `, ${howMuch(i)}` : ''}`).join('\n')}` : '';
  }).filter(Boolean).join('\n\n');
}
