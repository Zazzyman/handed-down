// Reads a step out loud, for when both hands are busy.
import { plainFractions } from './amounts.js';

export const canSpeak = () => 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;

const FRACTIONS = { '1/2': 'a half', '1/3': 'a third', '2/3': 'two thirds', '1/4': 'a quarter', '3/4': 'three quarters', '1/8': 'an eighth', '3/8': 'three eighths', '5/8': 'five eighths', '7/8': 'seven eighths' };
const UNITS = [[/\btsps?\b\.?/gi, 'teaspoon'], [/\btbsps?\b\.?/gi, 'tablespoon'], [/\bfl\.? ?oz\b\.?/gi, 'fluid ounces'], [/\boz\b\.?/gi, 'ounces'], [/\blbs?\b\.?/gi, 'pounds'], [/\bmins?\b\.?/gi, 'minutes'], [/\bhrs?\b\.?/gi, 'hours'], [/\bsecs?\b\.?/gi, 'seconds'], [/\bpkgs?\b\.?/gi, 'package']];

/** Writes a step the way a person would say it. */
export function sayable(text) {
  let s = plainFractions(String(text));
  s = s.replace(/°\s*([FC])?\b/g, (_, u) => ` degrees${u === 'C' ? ' Celsius' : ''}`).replace(/(\d)\s*(?:-|–|—)\s*(\d)/g, '$1 to $2');
  s = s.replace(/(\d+)\s+(\d\/\d)\b/g, (m, n, f) => (FRACTIONS[f] ? `${n} and ${FRACTIONS[f]}` : m)).replace(/\b\d\/\d\b/g, (f) => FRACTIONS[f] || f);
  for (const [re, word] of UNITS) s = s.replace(re, word);
  s = s.replace(/\b((?:[2-9]|\d{2,})(?: and [a-z ]+?)?|1 and [a-z]+(?: [a-z]+)?) (teaspoon|tablespoon)\b/g, '$1 $2s');
  return s.replace(/×/g, ' by ').replace(/\s+/g, ' ').trim();
}

export function hushVoice() { if (canSpeak()) speechSynthesis.cancel(); }
export function speak(text) {
  if (!canSpeak()) return;
  hushVoice();
  const u = new SpeechSynthesisUtterance(sayable(text));
  u.lang = document.documentElement.lang === 'en' && /^en/i.test(navigator.language) ? navigator.language : 'en-US';
  u.rate = 0.95;
  speechSynthesis.speak(u);
}
