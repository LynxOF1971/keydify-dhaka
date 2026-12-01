// Name converter between English letters and Bangla, done on the phone (nothing is sent anywhere).
// English → Bangla follows how the name sounds, in the style of Avro phonetic typing.
// Bangla → English gives the usual Bangladeshi spelling. Names vary, so customers can still edit the result.

// ── English → Bangla ─────────────────────────────────────
const CONS = [
  ['shr', 'শ্র'], ['kh', 'খ'], ['gh', 'ঘ'], ['ch', 'চ'], ['jh', 'ঝ'], ['th', 'থ'], ['dh', 'ধ'], ['ph', 'ফ'], ['bh', 'ভ'],
  ['sh', 'শ'], ['rh', 'ঢ়'], ['ng', 'ং'],
  ['pr', 'প্র'], ['br', 'ব্র'], ['tr', 'ত্র'], ['kr', 'ক্র'], ['gr', 'গ্র'], ['dr', 'দ্র'], ['fr', 'ফ্র'],
  ['nd', 'ন্দ'], ['nt', 'ন্ত'], ['st', 'স্ত'], ['bd', 'ব্দ'],
  ['k', 'ক'], ['g', 'গ'], ['c', 'ক'], ['j', 'জ'], ['t', 'ত'], ['d', 'দ'], ['n', 'ন'], ['p', 'প'], ['f', 'ফ'], ['b', 'ব'],
  ['v', 'ভ'], ['m', 'ম'], ['z', 'জ'], ['r', 'র'], ['l', 'ল'], ['s', 'স'], ['h', 'হ'], ['x', 'ক্স'], ['q', 'ক'],
];
// [independent form, sign after a consonant]
const VOW = [['ee', 'ঈ', 'ী'], ['oo', 'উ', 'ু'], ['oi', 'ঐ', 'ৈ'], ['ou', 'ঔ', 'ৌ'], ['a', 'আ', 'া'], ['i', 'ই', 'ি'], ['u', 'উ', 'ু'], ['e', 'এ', 'ে'], ['o', 'ও', '']];
const isVowelAt = (w, i) => /[aeiou]/.test(w[i] || '');
const match = (w, i, list) => list.find(([k]) => w.startsWith(k, i));

function wordToBangla(word) {
  const w = word.toLowerCase();
  let out = '', i = 0, prev = 'start'; // prev: 'start' | 'cons' | 'vowel'
  while (i < w.length) {
    const ch = w[i];
    // "-ey" / "-y" at the end after a consonant sound like "i" (Honey → হানি, Rony → রনি)
    if ((w.startsWith('ey', i) && i + 2 === w.length && prev === 'cons') || (ch === 'y' && i + 1 === w.length && prev === 'cons')) {
      out += 'ি'; i += ch === 'y' ? 1 : 2; prev = 'vowel'; continue;
    }
    if (ch === 'y' || ch === 'w') {
      const vow = isVowelAt(w, i + 1);
      if (ch === 'w') out += prev === 'cons' && !vow ? '্ব' : vow ? 'ওয়' : 'ও';
      else if (prev === 'start') out += vow ? 'ইয়' : 'ই';
      else if (prev === 'vowel') out += 'য়';
      else out += '্য';
      i += 1; prev = vow || ch === 'y' && prev !== 'vowel' ? 'cons' : 'cons';
      continue;
    }
    const v = match(w, i, VOW);
    if (v) {
      const [k, ind, sign] = v;
      if (prev === 'cons') out += sign;
      else if (prev === 'vowel' && k === 'a') out += 'য়া'; // Tania → তানিয়া
      else if (prev === 'vowel' && k === 'o') out += 'ও';
      else out += ind;
      i += k.length; prev = 'vowel'; continue;
    }
    const c = match(w, i, CONS);
    if (c) {
      // a doubled consonant joins into one (Abdullah → আব্দুল্লাহ)
      if (prev === 'cons' && c[0].length === 1 && w[i - 1] === ch) out += '্' + c[1];
      else out += c[1];
      i += c[0].length; prev = 'cons'; continue;
    }
    out += ch; i += 1; prev = 'start'; // symbols and anything else stay as they are
  }
  return out;
}

// ── Bangla → English ─────────────────────────────────────
const BC = {
  'ক': 'k', 'খ': 'kh', 'গ': 'g', 'ঘ': 'gh', 'ঙ': 'ng', 'চ': 'ch', 'ছ': 'ch', 'জ': 'j', 'ঝ': 'jh', 'ঞ': 'n',
  'ট': 't', 'ঠ': 'th', 'ড': 'd', 'ঢ': 'dh', 'ণ': 'n', 'ত': 't', 'থ': 'th', 'দ': 'd', 'ধ': 'dh', 'ন': 'n',
  'প': 'p', 'ফ': 'f', 'ব': 'b', 'ভ': 'bh', 'ম': 'm', 'য': 'j', 'র': 'r', 'ল': 'l', 'শ': 'sh', 'ষ': 'sh',
  'স': 's', 'হ': 'h', '\u09DC': 'r', '\u09DD': 'rh', '\u09DF': 'y', 'ৎ': 't',
};
const BV = { 'অ': 'o', 'আ': 'a', 'ই': 'i', 'ঈ': 'i', 'উ': 'u', 'ঊ': 'u', 'ঋ': 'ri', 'এ': 'e', 'ঐ': 'oi', 'ও': 'o', 'ঔ': 'ou' };
const BS = { 'া': 'a', 'ি': 'i', 'ী': 'i', 'ু': 'u', 'ূ': 'u', 'ৃ': 'ri', 'ে': 'e', 'ৈ': 'oi', 'ো': 'o', 'ৌ': 'ou' };
const BX = { 'ং': 'ng', 'ঃ': 'h', 'ঁ': '' };

function wordToEnglish(word) {
  // য়, ড় and ঢ় are often stored as two characters (letter + dot); fold them into one first.
  const w = word.normalize('NFC').replace(/\u09AF\u09BC/g, '\u09DF').replace(/\u09A1\u09BC/g, '\u09DC').replace(/\u09A2\u09BC/g, '\u09DD');
  const chars = [...w];
  let out = '';
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (BC[ch]) {
      const next = chars[i + 1];
      // য after ্ is the "ya-phala": just a y
      out += ch === 'য' && chars[i - 1] === '্' ? 'y' : BC[ch];
      if (BS[next] !== undefined || next === '্') continue; // a vowel sign or a joined consonant follows
      const nextIsCons = BC[next] !== undefined, afterNext = chars[i + 2];
      const wordEnd = next === undefined || !(BC[next] || BV[next] || BS[next] !== undefined || BX[next] !== undefined);
      if (wordEnd) continue; // no vowel at the end of a word (হাসান → Hasan)
      // add the hidden vowel at the start of the word, or before a bare final consonant (কমল → Kamal)
      const bareNext = nextIsCons && BS[afterNext] === undefined && afterNext !== '্';
      if (i === 0 || bareNext) out += next === '\u09DF' && afterNext === undefined ? 'o' : 'a';
      continue;
    }
    if (BV[ch] !== undefined) { out += BV[ch]; continue; }
    if (BS[ch] !== undefined) { out += BS[ch]; continue; }
    if (BX[ch] !== undefined) { out += BX[ch]; continue; }
    if (ch === '্') continue;
    out += ch;
  }
  out = out.replace(/^iy(?=[aeiou])/, 'y').replace(/^oy(?=[aeiou])/, 'w'); // ইয়াসিন → Yasin, ওয়াসিম → Wasim
  return out.charAt(0).toUpperCase() + out.slice(1);
}

const byWord = (fn) => (text) => text.split(/(\s+)/).map((p) => (/\s/.test(p) || !p ? p : fn(p))).join('');
export const toBangla = byWord(wordToBangla);
export const toEnglish = byWord(wordToEnglish);
export const hasBangla = (t) => /[ঀ-৿]/.test(t);
export const hasEnglish = (t) => /[A-Za-z]/.test(t);
