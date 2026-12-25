// Turn pasted text into a recipe: name, servings, times, ingredients, steps and notes.
// It guesses, so everything goes through the check screen before it is saved.
import { isUnit, plainFractions, spokenAmount, startsWithAmount, toNumber } from './amounts.js';

const VERB = new Set(('preheat heat mix stir combine add whisk beat cream fold pour place put bake cook roast boil simmer fry saute sauté melt chop dice slice cut peel grate blend knead roll spread sprinkle season serve let allow remove drain cover chill refrigerate freeze grease line in on once when while meanwhile after before using turn reduce bring transfer set top garnish layer brush toss marinate cool take make shape form divide drop scoop flip repeat return stuff brown sear grill broil toast steam soak rinse wash prepare enjoy store use spoon arrange press pat strain sift dissolve warm rub then next finally first start begin gently slowly carefully lightly to dump microwave crack separate stretch punch fill crumble mash process pulse puree purée deglaze baste carve tent rest keep continue butter flour do don\'t if with wrap thread skewer check test invert unmold ladle dust drizzle glaze frost decorate assemble work pop throw get leave cover stick lay').split(' '));
const NOT_VERB = /^(?:cream (?:cheese|of)|butter,|butter$|flour,|flour$|brown (?:sugar|rice|gravy)|top (?:round|sirloin)|toast(?:,|$)|whipping|dry |salt)/i;

const H_ING = /^(?:the\s+)?(?:recipe\s+)?(?:ingredients?(?:\s+list)?|what you(?:['’]ll)? need|you(?:['’]ll| will)? need|shopping list)\b\s*(?:\(.*?\))?\s*(for (?:the )?[^:]{2,40})?\s*[:\-–]?\s*(.*)$/i;
const H_STEP = /^(?:the\s+)?(?:recipe\s+)?(?:directions?|instructions?|method|steps|preparation|procedure|how to (?:make|cook)(?: it| this)?|what to do|(?:cooking|baking) (?:directions|instructions|method)|let['’]s cook)\b\s*[:\-–]?\s*(.*)$/i;
const H_NOTE = /^(?:(?:recipe|cook['’]?s|chef['’]?s|baker['’]?s)\s+)?(?:notes?|tips?(?: (?:and|&) tricks)?|variations?|storage|to store|make[- ]ahead|substitutions?|the story(?=\s*:?\s*$)|p\.?s\.?)\b\s*[:\-–.]?\s*(.*)$/i;
const H_SKIP = /^(?:nutrition(?:al)?(?: facts| information| info)?|equipment|you may also (?:like|enjoy)|comments?(?: \(\d+\))?|more recipes.*|related(?: recipes| posts)?|did you make this.*|leave a (?:comment|reply).*|share this.*)\s*:?\s*$/i;
const NOISE = /^(?:(?:(?:difficulty|skill level)\s*:?\s*)?(?:easy|medium|beginner|intermediate|advanced)|method\s*:\s*(?:[a-z-]+ing|stove[- ]?top|slow cooker|crock ?-?pot|instant pot|air fryer|oven|grill|no[- ]bake)\s*|\d(?:\.\d+)?\s*\/\s*5\s*(?:\(.*\)|stars?.*)?|[★☆⭐]+\s*\(?\d.*|(?:love (?:you|ya)|xo(?:xo)*x?|hugs)\b[^a-z0-9]*|print(?: recipe)?|pin(?: it| recipe)?|save(?: recipe)?|share|rate(?: this recipe)?|jump to (?:recipe|video)|advertisement|ad|reviews?|[★☆⭐\s]+|\d(?:\.\d+)? (?:from|stars?).*|\d+ (?:votes?|ratings?|reviews?|comments?|servings?\s*x)|(?:author|course|cuisine|category|keywords?|diet|calories|rating|published|updated|last updated)\s*:.*|calories\b.{0,20}|us customary(?:\s*[-–|/]?\s*metric)?|metric|[123]\s?x|(?:[123]x\s*)+|(?:prevent your screen|cook mode).*|video|email|facebook|instagram|pinterest|twitter|https?:\S+|www\.\S+|copyright.*|©.*|scale|units?|deselect all|add to (?:cart|shopping list).*)$/i;
// The hello and goodbye around a recipe in an email.
const LETTER = /^(?:(?:hi|hey|hello|dear|good (?:morning|afternoon|evening))\b[^.:0-9]{0,30}[,!]|(?:love|thanks|hugs|enjoy)[,!]?\s+(?!you\b)[a-z'’]{2,15}(?:\s[a-z'’]{2,15})?[.!]*|(?:love|thanks|enjoy|bon app[ée]tit)[,.!]*|sent (?:from|via) .{2,40}|get outlook for .{2,20})\s*$/i;
// "Crust" on a line of its own, right above an amount, is a heading.
const PART = /^(?:the\s+)?(?:crust|filling|topping|glaze|frosting|icing|dough|batter|streusel|crumble|crumb|marinade|dressing|sauce|gravy|garnish|meringue|ganache|rub|brine|base|cake|salad)$/i;
const LONG_PART = /^(?:[a-zà-ÿ'’-]+\s+){1,3}(?:crust|filling|topping|glaze|frosting|icing|dough|batter|streusel|marinade|dressing|sauce)$/i;
const FROM = /^(?:from|by|recipe (?:from|by)|courtesy of|source|adapted from)\b\s*:?\s*\S/i;
const BULLET = /^[\s]*(?:[•●▪◦‣∙·○■□☐☑✓✔▢➤►–—*-]+|\[[ x]?\])\s*(?=\S)/;
const NUMBERED = /^\s*(?:step\s*)?(\d{1,2})\s*(?:[.):]|[-–]\s)\s*(?!\d*\s*(?:\/|cups?\b|tbsp|tsp|oz\b|lbs?\b))(?=\D)/i;
const STEP_ALONE = /^\s*step\s*\d+\s*[:.]?\s*$/i;

/** "1 hr 10 min", "90 minutes", "1 1/2 hours" in minutes. */
export function parseDuration(text) {
  const s = plainFractions(text.toLowerCase()).replace(/\ban hour\b/g, '1 hour').replace(/\bhalf an hour\b/g, '30 min');
  const NUM = '(\\d+\\s+\\d+\\/\\d+|\\d+\\/\\d+|\\d*\\.\\d+|\\d+)';
  const hr = s.match(new RegExp(`${NUM}\\s*(?:-|to)?\\s*(?:\\d+\\s*)?(?:hours?|hrs?|h)\\b`));
  const mn = s.match(new RegExp(`${NUM}\\s*(?:(?:-|–|to)\\s*\\d+\\s*)?(?:minutes?|mins?|m)\\b`));
  const t = (hr ? toNumber(hr[1]) * 60 : 0) + (mn ? toNumber(mn[1]) : 0);
  if (t) return Math.round(t);
  const bare = s.match(/^\s*(\d{1,3})\s*$/);
  return bare ? +bare[1] : null;
}

const DUR = '((?:about\\s+|~\\s*)?(?:\\d[\\d\\s\\/.]*(?:\\s*(?:-|–|to)\\s*\\d+)?\\s*(?:hours?|hrs?|h|minutes?|mins?|m)\\b\\.?(?:\\s*(?:and|,)?\\s*\\d+\\s*(?:minutes?|mins?|m)\\b\\.?)?|an hour|half an hour))';
const META = [
  ['prep', new RegExp(`\\b(?:prep(?:aration)?|active|hands[- ]on)(?:\\s*time)?\\s*[:\\-–]?\\s*${DUR}`, 'i')],
  ['cook', new RegExp(`\\b(?:cook(?:ing)?|bak(?:e|ing)|roasting|oven)(?:\\s*time)?\\s*[:\\-–]?\\s*${DUR}`, 'i')],
  ['total', new RegExp(`\\b(?:total|ready in|chill|rest(?:ing)?|additional|cooling)(?:\\s*time)?\\s*[:\\-–]?\\s*${DUR}`, 'i')],
  ['serves', /\b(?:serves|servings?|serving size|portions?|feeds|yields?|makes)\s*[:\-–]?\s*(?:about\s+|approximately\s+|~\s*)?(\d+(?:\s*(?:dozen|doz))?)(?:\s*(?:-|–|to)\s*\d+)?\s*((?!serves|prep|cook|total|ready)[a-z][a-z -]{0,24})?/i],
  ['serves', /^\s*(\d+)(?:\s*(?:-|–|to)\s*\d+)?\s+(servings?|portions?|people)\b/i],
];
const LABEL_ONLY = /^(prep(?:aration)?|cook(?:ing)?|bak(?:e|ing)|total|servings?|serves|yields?)(?:\s*time)?\s*:?\s*$/i;

/** "Bake 30 minutes" under the ingredients is something to do. "Bake time: 30 minutes" is a fact about the recipe. */
const isFact = (m, line, late) => /\btime\b|^\S+\s*:|^(?:prep|active|hands|total|ready)/i.test(m[0])
  || (!late && /(?:^|[|•·,;/])\s*$/.test(line.slice(0, m.index)));

function takeMeta(line, meta, late = false) {
  let left = line;
  let hit = false;
  for (const [key, re] of META) {
    const m = left.match(re);
    if (!m || (key !== 'serves' && !isFact(m, left, late))) continue;
    hit = true;
    if (key === 'serves') {
      if (meta.servings == null) {
        const dozen = /do?z/i.test(m[1]);
        meta.servings = parseInt(m[1], 10) * (dozen ? 12 : 1);
        const unit = (m[2] || '').trim().replace(/\s+(?:serves|prep|cook|total).*$/i, '').toLowerCase();
        if (unit && !/(?:^|\s)(?:servings?|people|portions?|persons?|adults)$|^(?:with|as|for|to|or|and|if|when|over|on|in|generously|hungry)\b/.test(unit)) meta.yieldUnit = unit;
      }
    } else if (meta[key] == null) {
      meta[key] = parseDuration(m[1]);
    }
    left = left.replace(m[0], ' ');
  }
  if (!hit) return null;
  // What a title would be without it: "Chicken Soup (serves 4)".
  meta.rest = left.replace(/\(\s*\)/g, ' ').replace(/\s+/g, ' ').replace(/^[\s|•·,;:/–-]+|[\s|•·,;:/–-]+$/g, '');
  return left.replace(/[|•·,;:/()–-]+/g, ' ').replace(/\s+/g, ' ').trim();
}

const firstWord = (s) => (s.toLowerCase().match(/^[a-zà-ÿ'’]+/) || [''])[0].replace('’', "'");
const wordCount = (s) => (s.match(/\S+/g) || []).length;

function looksLikeStep(s) {
  if (NOT_VERB.test(s) && wordCount(s) < 8) return false;
  if (VERB.has(firstWord(s)) && (wordCount(s) >= 4 || /[.!]$/.test(s))) return true;
  return s.length > 90 || (/[.!]$/.test(s) && wordCount(s) >= 5);
}

/** "2 cups flour, 1 tsp salt, 3 eggs" on one line is three ingredients. */
export function splitAmountList(line) {
  const bits = line.split(/\s*[,;•|]\s+(?=\S)/).map((b) => spokenAmount(b.replace(/^and\s+(?=\S+\s+(?:and|hundred)\b)/i, '')));
  if (bits.length < 2) return [line];
  const out = [bits[0]];
  for (const b of bits.slice(1)) {
    const clean = b.replace(/^and\s+/i, '');
    if (startsWithAmount(clean)) out.push(clean); else out[out.length - 1] += `, ${b}`;
  }
  if (out.length < 2 || !startsWithAmount(out[0])) return [line];
  // The last one often hides behind "and": "3 eggs and 1 cup milk".
  const last = out[out.length - 1].match(/^(.*\S)\s+and\s+(\S.*)$/i);
  if (last && startsWithAmount(last[2])) out.splice(out.length - 1, 1, last[1], spokenAmount(last[2]));
  return out;
}

const ABBR = /(?:\b(?:tbsp|tsp|tbs|oz|lb|lbs|min|mins|hr|hrs|approx|deg|pkg|pt|qt|vs|etc|no|in|st|mr|mrs|dr|c|t|f)|\b[A-Z])\.$/i;
export function splitSentences(text) {
  const out = [];
  let from = 0;
  const re = /[.!?]["”’)]?\s+(?=["“(]?[A-Z0-9])/g;
  let m;
  while ((m = re.exec(text))) {
    const piece = text.slice(from, m.index + m[0].trimEnd().length);
    if (ABBR.test(piece) && !/\b(?:min|mins|hr|hrs|f)\.$/i.test(piece)) continue;
    out.push(piece.trim());
    from = m.index + m[0].length;
  }
  out.push(text.slice(from).trim());
  return out.filter(Boolean);
}

function breakUpLongStep(text) {
  const parts = splitSentences(text);
  if (parts.length < 2) return [text];
  const out = [];
  for (const p of parts) {
    const prev = out[out.length - 1];
    if (prev && (p.length < 16 || prev.length < 16) && prev.length + p.length < 200) out[out.length - 1] = `${prev} ${p}`;
    else out.push(p);
  }
  return out;
}

/** "Hey, here's my recipe for lemon bars" is called Lemon bars. */
function titleFrom(line) {
  const m = line.match(/^(?:(?:hey|hi|hello|ok|okay|so)\b.{0,24}?)?\b(?:here['’]?s|here (?:is|are)|this is)\s+(?:the\s+|my\s+|our\s+|your\s+|a\s+|that\s+)?(?:recipe\s+(?:for\s+)?)?(?:the\s+|my\s+)?(\S.{2,60})$/i);
  return m ? m[1][0].toUpperCase() + m[1].slice(1) : line;
}

const big = (s) => s && s[0].toUpperCase() + s.slice(1);
/** What the words before the ingredients call it: "So for the meatloaf" and "My meatloaf recipe" are both Meatloaf. */
function calledIt(lead) {
  lead = lead.trim().replace(/[\s.,:–-]+$/, '');
  const m = lead.match(/\b(?:for|make|making|recipe is|here['’]?s)\s+(?:the\s+|my\s+|our\s+|your\s+|a\s+|that\s+|some\s+)?(.{3,50})$/i);
  const name = m ? m[1] : wordCount(lead) <= 6 && !/^(?:ok|okay|so|hi|hey|well|and|all)\b/i.test(lead) ? lead.replace(/^(?:my|our|the|this is)\s+/i, '') : '';
  return big(name.replace(/\s+recipe$/i, ''));
}

const DOING = 'mix|stir|combine|beat|whisk|blend|bake|cook|boil|simmer|fry|pour|put|place|add|fold|spread|roll|knead|mash|melt|chop|heat|preheat|grease|sprinkle|season|cover|chill|refrigerate|cool|cut|slice|shape|form|drop|brown|saut[eé]|drain|layer|top|dump|toss|throw|crumble|shred|let|take|rub|brush|warm|serve|freeze|roast|broil|grill|peel|steam|microwave|turn|spoon|remove';
const DO_THIS = new RegExp(`^(?:(?:and|then|now|just|next|first|so|you)\\s+)*(?:(?:${DOING})\\s+(?:(?:in|up|out)\\s+)?(?:it|them|that|the|this|these|everything|all|together|your|both|until|up|well|in\\s+(?:the|a))|cream\\s+(?:the|it|together|your)|(?:bake|cook|boil|simmer|fry|chill|cool|refrigerate|preheat|roast|broil|grill)\\s+(?:at|for|on|about|to|\\d+)|(?:put|add|pour|dump|sprinkle|boil|bake|combine|stir|whisk|preheat|toss)\\s+(?!(?:and|or|of|fry|mix|in|on)\\b)[a-z]+)(?=\\s|$)`, 'i');
const MID_THOUGHT = /(?:\b(?:to|until|before|after|while|when|if|or|not|don['’]t|can|could|should|will|must|you)|\b(?:let|make|have|help)\s+(?:it|them|that))\s+$/i;
const IN_AMOUNT = /^(?:[\d\/.,-]+|an?|of|half|quarter|third|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|heaping|big|large|small|medium|whole)$/i;

/** A recipe said out loud, with no commas: "two cups of flour one cup of sugar three eggs mix it up and bake it at 350". */
function saidAloud(line, more) {
  if ((line.match(/[,;:]/g) || []).length > 1 || DO_THIS.test(line)) return null;
  const starts = [];
  let todo = -1;
  let noun = false;
  let s = line;
  for (let i = 0; i < s.length;) {
    if (/\s/.test(s[i])) { i++; continue; }
    const word = s.slice(i).match(/^\S+/)[0];
    if ((noun || !starts.length) && !/^\d+\s+(?:people|servings?|of us)\b/i.test(s.slice(i)) && (startsWithAmount(s.slice(i)) || (starts.length && /^(?:some|salt and pepper)\s/i.test(s.slice(i))))) {
      s = s.slice(0, i) + spokenAmount(s.slice(i));
      starts.push(i);
      noun = false;
      i += s.slice(i).match(/^\S+/)[0].length;
      continue;
    }
    if (starts.length && noun && DO_THIS.test(s.slice(i))) { todo = i; break; }
    if (starts.length && !IN_AMOUNT.test(word) && !isUnit(word)) noun = true;
    i += word.length;
  }
  if (starts.length < 3 || (todo < 0 && !more)) return null;
  const items = starts.map((at, n) => s.slice(at, n + 1 < starts.length ? starts[n + 1] : todo < 0 ? undefined : todo).trim().replace(/[\s.,]+$/, '').replace(/\s+(?:and|plus|then)$/i, ''));
  if (items.some((t) => t.length > 70)) return null;
  // The rest is what to do. Start a new step wherever a new job starts.
  const jobs = [];
  if (todo >= 0) {
    const rest = s.slice(todo);
    let from = 0;
    for (const m of rest.matchAll(/\S+\s*/g)) if (m.index && DO_THIS.test(rest.slice(m.index)) && !MID_THOUGHT.test(rest.slice(0, m.index)) && !/\b(?:and|then|now|just|next|first|so|you)\s+$/i.test(rest.slice(0, m.index))) { jobs.push(rest.slice(from, m.index)); from = m.index; }
    jobs.push(rest.slice(from));
  }
  const steps = [];
  for (const j of jobs) {
    const t = big(j.trim().replace(/^(?:(?:and|then|now|next|so)\s+)+/i, '').replace(/[\s,]+(?:and|then)?\s*$/i, ''));
    if (!t) continue;
    const said = /[.!?]$/.test(t) ? t : `${t}.`;
    const prev = steps[steps.length - 1];
    if (prev && !parseDuration(prev) && !parseDuration(said) && prev.length + said.length < 60) steps[steps.length - 1] = `${prev} ${said}`; else steps.push(said);
  }
  const lead = s.slice(0, starts[0]).replace(/\s*\b(?:(?:and\s+)?(?:you(?:['’]ll| will)?|i|we)\s+(?:just\s+|only\s+)?(?:need|take|want|use|get|start with)|(?:it|this)\s+(?:takes|needs|calls for|has))\s*$/i, '');
  if (lead.length > 90) return null;
  return { name: calledIt(lead), items, steps };
}

/** "ok so for the casserole you need 2 cans beans, 1 can soup and some onions. mix it and bake 25 min" */
function talkedThrough(line, more) {
  const m = line.match(/^(.{0,90}?)\b(?:you(?:['’]ll| will)?\s+(?:just\s+|only\s+)?(?:need|want|take)|(?:it|this)(?:['’]s| is)? (?:takes|needs|calls for|just)|i use)\b\s*:?\s+(.+)$/i)
    || line.match(/^([^:.,\d]{3,50}?)\s*(?::|\s[-–])\s+(\d.+)$/);
  if (!m) return null;
  const parts = [];
  let from = 0;
  for (const e of m[2].matchAll(/[.!?;]+\s+(?=\S)/g)) {
    const piece = m[2].slice(from, e.index + 1);
    if (ABBR.test(piece) && !/\b(?:min|mins|hr|hrs)\.$/i.test(piece)) continue;
    parts.push(piece.trim());
    from = e.index + e[0].length;
  }
  parts.push(m[2].slice(from).trim());
  const items = [];
  const steps = [];
  const bits = parts[0].replace(/[.!?;]+$/, '').split(/\s*,\s+/);
  for (let i = 0; i < bits.length; i++) {
    const b = spokenAmount(bits[i].replace(/^(?:and|plus)\s+/i, '').trim());
    const todo = b.replace(/^(?:then|and then|just)\s+/i, '');
    if (items.length && !startsWithAmount(todo) && VERB.has(firstWord(todo)) && !NOT_VERB.test(todo)) { steps.push(bits.slice(i).join(', ').replace(/^(?:and\s+)?then\s+/i, '')); break; }
    if (items.length && !startsWithAmount(b) && /^(?:[a-z]+ly\s+)?[a-z]+ed\b|^(?:to taste|or|optional|cut|at room|about)\b/i.test(b)) { items[items.length - 1] += `, ${b}`; continue; }
    const two = b.match(/^(.*\S)\s+(?:and|plus)\s+(\S.*)$/i);
    if (two && (startsWithAmount(two[2]) || /^(?:a|an|some)\s/i.test(two[2]))) items.push(two[1], two[2]); else if (b) items.push(b);
  }
  steps.push(...parts.slice(1));
  if (items.length < 3 || items.filter(startsWithAmount).length * 2 <= items.length || !(steps.length || more)) return null;
  return { name: calledIt(m[1]), items, steps: steps.map(big) };
}

/** An ingredient list said into the phone arrives as one long line. Null when every line is already fine. */
export function splitSaid(lines, leave = new Set()) {
  const items = [];
  const steps = [];
  let name = '';
  let hit = false;
  for (const line of lines) {
    const flat = plainFractions(line.trim());
    const list = leave.has(line.trim()) ? [] : splitAmountList(flat.replace(/\.$/, ''));
    const talk = list.length >= 3 || leave.has(line.trim()) || flat.length < 30 ? null : talkedThrough(flat, true) || saidAloud(flat, true);
    if (list.length >= 3) { items.push(...list); hit = true; }
    else if (talk) { items.push(...talk.items); steps.push(...talk.steps); name = name || talk.name; hit = true; }
    else if (line.trim()) items.push(line.trim());
  }
  return hit ? { items, steps, name } : null;
}

export function parseRecipe(input) {
  const meta = { servings: null, yieldUnit: '', prep: null, cook: null, total: null };
  let name = '';
  const rows = [];
  const put = (type, text, extra) => {
    text = text.replace(/\s+/g, ' ').trim();
    if (text) rows.push({ type, text, ...extra });
  };

  let text = plainFractions(String(input || ''))
    .replace(/\r\n?/g, '\n').replace(/[\u00a0\u2007\u202f\t]/g, ' ').replace(/[\u200b-\u200d\ufeff\u00ad]/g, '').replace(/\u2028|\u2029/g, '\n');

  // Everything on one or two lines: put breaks where the headings and numbers are.
  const solid = text.split('\n').filter((l) => l.trim());
  if (solid.length <= 3 && text.length > 120) {
    text = text
      .replace(/\s*\b(ingredients|directions|instructions|method|notes?)\s*:\s*/gi, '\n$1:\n')
      .replace(/([.;:!)]|\D)\s+(?=(?:step\s*)?([1-9])[.)]\s+[A-Z])/g, '$1\n');
  }

  let section = null;
  let seenIng = false;
  let seenStep = false;
  let pending = null;
  let prevBlank = true;

  const addIngredient = (s) => { for (const p of splitAmountList(s)) put('ingredient', p); seenIng = true; };
  const addStep = (s, numbered) => { put('step', s, { numbered }); seenStep = true; };

  const lines = text.split('\n');
  const amountNext = (i) => { const n = lines.slice(i + 1).find((l) => l.trim()); return !!n && startsWithAmount(n.trim().replace(BULLET, '')); };
  for (const [at, raw] of lines.entries()) {
    let line = raw.trim();
    if (!line) { prevBlank = true; continue; }
    const afterBlank = prevBlank;
    prevBlank = false;
    line = line.replace(/^#{1,4}\s+/, '').replace(/\*\*(.+?)\*\*/g, '$1').replace(/^__(.+)__$/, '$1');
    const bulleted = BULLET.test(line) && !/^-\d/.test(line);
    let body = bulleted ? line.replace(BULLET, '') : line;
    if (!body.trim()) continue;

    if (pending) {
      const p = pending;
      pending = null;
      if (/^serv|^yield/i.test(p)) { const n = body.match(/^\s*(\d+)\s*([a-z ]{0,24})?$/i); if (n) { takeMeta(`serves ${body}`, meta); continue; } }
      else if (parseDuration(body) != null && body.length < 30) { takeMeta(`${p} time ${/^\d+$/.test(body) ? `${body} min` : body}`, meta); continue; }
    }
    if (LABEL_ONLY.test(body) && body.length < 24) { pending = body.replace(/\s*time.*$/i, '').replace(/:.*$/, ''); continue; }
    if (NOISE.test(body) || (/[|•·]/.test(body) && body.split(/\s*[|•·]\s*/).filter(Boolean).every((x) => NOISE.test(x)))) { put('skip', body); continue; }
    const said = rows[rows.length - 1];
    if (LETTER.test(body) || (said && said.type === 'skip' && /^(?:love|thanks|hugs)[,.!]*$/i.test(said.text) && wordCount(body) <= 3)) { put('skip', body); continue; }
    if (!bulleted && section !== 'step' && !seenStep && (name || seenIng || section) && amountNext(at)
      && (PART.test(body) || (afterBlank && seenIng && LONG_PART.test(body)))) { put('ingredient', `${body}:`); continue; }
    if (!section && !seenIng && !seenStep && body.length > 60) {
      const more = lines.slice(at + 1).some((l) => l.trim());
      const talk = talkedThrough(body, more) || saidAloud(body, more);
      if (talk) {
        takeMeta(body, meta, true);
        name = name || talk.name;
        talk.items.forEach((t) => put('ingredient', t));
        talk.steps.forEach((t) => addStep(t));
        seenIng = true;
        continue;
      }
    }
    if (H_SKIP.test(body)) { section = 'skip'; put('skip', body); continue; }

    let m = body.match(H_STEP);
    if (m && (!m[1] || /:/.test(body.slice(0, body.length - m[1].length)))) {
      section = 'step';
      if (m[1]) addStep(m[1]);
      continue;
    }
    m = body.match(H_ING);
    if (m && (!m[2] || /[:–-]/.test(body.slice(0, body.length - m[2].length)))) {
      section = 'ingredient';
      if (m[1]) put('ingredient', `${m[1][0].toUpperCase()}${m[1].slice(1).trim()}:`);
      if (m[2]) addIngredient(m[2]);
      continue;
    }
    m = body.match(H_NOTE);
    if (m && (!m[1] || /[:.–-]\s*$/.test(body.slice(0, body.length - m[1].length)))) {
      section = 'note';
      if (m[1]) put('note', m[1]);
      continue;
    }
    if (section === 'skip') { put('skip', body); continue; }

    if (body.length < 140 && !(NUMBERED.test(body) && section === 'step')) {
      const left = takeMeta(body, meta, seenIng || seenStep || section === 'step');
      if (left !== null) {
        if (!left || !/[a-z]{3}/i.test(left)) continue;
        if (!name && !section && !seenIng && !seenStep && !startsWithAmount(left)) body = meta.rest;
        else if (wordCount(left) <= 2 && !startsWithAmount(left)) continue;
        // A whole sentence that merely mentions a time is still a step or an ingredient.
        body = body.trim();
      }
    }

    if (STEP_ALONE.test(body)) { section = 'step'; continue; }
    const numbered = NUMBERED.test(body);
    const bare = numbered ? body.replace(NUMBERED, '') : body;

    if (section === 'note') { put('note', bare); continue; }

    if (section === 'ingredient') {
      if (/:\s*$/.test(bare) && bare.length < 60) { put('ingredient', bare); continue; }
      if ((numbered || !startsWithAmount(bare)) && looksLikeStep(bare) && seenIng) { section = 'step'; addStep(bare, numbered); continue; }
      const prev = rows[rows.length - 1];
      if (prev && prev.type === 'ingredient' && !bulleted && !startsWithAmount(bare) && /^[a-z(]/.test(bare)
        && (/,$|\b(?:and|or|of)$/.test(prev.text) || (prev.text.match(/\(/g) || []).length > (prev.text.match(/\)/g) || []).length)) {
        prev.text += ` ${bare}`;
        continue;
      }
      addIngredient(bare);
      continue;
    }
    if (section === 'step') {
      if (!numbered && !afterBlank && !bulleted) {
        const prev = rows[rows.length - 1];
        if (prev && prev.type === 'step' && /^[a-z(]/.test(bare) && !/[.!?:]$/.test(prev.text)) { prev.text += ` ${bare}`; continue; }
      }
      if (!numbered && bare.length < 70 && !/\.$/.test(bare) && startsWithAmount(bare) && !looksLikeStep(bare)) { addIngredient(bare); continue; }
      addStep(bare, numbered);
      continue;
    }

    // No headings yet: judge each line on its own.
    if (numbered && (wordCount(bare) > 3 || VERB.has(firstWord(bare)))) { if (startsWithAmount(bare) && !looksLikeStep(bare)) addIngredient(bare); else addStep(bare, true); continue; }
    if (/^for the .{2,40}:?$/i.test(bare) || (/:\s*$/.test(bare) && bare.length < 50 && (seenIng || name))) { put(seenStep ? 'step' : 'ingredient', bare.replace(/:?\s*$/, ':')); continue; }
    if (startsWithAmount(bare)) {
      const sentences = splitSentences(bare);
      addIngredient(sentences[0].replace(/\.$/, ''));
      for (const s of sentences.slice(1)) { if (startsWithAmount(s) && !looksLikeStep(s)) addIngredient(s.replace(/\.$/, '')); else addStep(s); }
      continue;
    }
    if (!name && !seenIng && !seenStep && bare.length <= 80 && !(looksLikeStep(bare) && /[.!]$/.test(bare))) {
      name = titleFrom(bare.replace(/^(?:recipe|title|name)\s*:\s*/i, '').replace(/[.:]$/, ''));
      continue;
    }
    if (FROM.test(bare) && bare.length < 80) { put('note', bare); continue; }
    if (looksLikeStep(bare)) {
      const sentences = splitSentences(bare);
      const list = sentences.length > 1 && splitAmountList(sentences[0]).length > 1;
      if (list) { addIngredient(sentences[0].replace(/\.$/, '')); for (const s of sentences.slice(1)) addStep(s); }
      else if (!seenIng && !seenStep && !VERB.has(firstWord(bare))) put('note', bare);
      else addStep(bare);
      continue;
    }
    const prev = rows[rows.length - 1];
    if (seenStep) { if (prev && prev.type === 'step' && !afterBlank && /^[a-z(]/.test(bare)) prev.text += ` ${bare}`; else addStep(bare); continue; }
    if (seenIng || bulleted) { addIngredient(bare); continue; }
    put(bare.length < 40 && wordCount(bare) <= 4 ? 'ingredient' : 'note', bare);
  }

  // One long paragraph is hard to follow at the stove, so break it into sentences.
  const out = [];
  for (const r of rows) {
    if (r.type === 'step' && !r.numbered && r.text.length > 110) for (const t of breakUpLongStep(r.text)) out.push({ type: 'step', text: t });
    else out.push({ type: r.type, text: r.text });
  }
  if (meta.cook == null && meta.total != null) meta.cook = Math.max(0, meta.total - (meta.prep || 0)) || null;
  return {
    name,
    servings: meta.servings && meta.servings > 0 && meta.servings < 1000 ? meta.servings : null,
    yieldUnit: meta.yieldUnit,
    prepMin: meta.prep, cookMin: meta.cook, rows: out,
  };
}
