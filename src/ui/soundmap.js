// The letter-to-sound map for one word: which letters spell which sound. A small dynamic program lines the word's
// letters up with its ARPABET sounds, preferring common English spellings of each sound (igh for the "eye" sound,
// ea for "ee", and so on) and letting a few letters be silent (the e in "fixed" is not, the e in "store" is).
// It is a teaching aid, not a phonics authority: an unusual spelling falls back to one letter per sound.
import { align, bare } from './align.js';

const SPELL = {
  AA: 'a o ah al au aw ea', AE: 'a ai au', AH: 'a e i o u ou oo io ia ai ea', AO: 'o a au aw ou oa al augh ough',
  AW: 'ou ow ough', AY: 'i y ie igh ei ai uy eye ye', EH: 'e ea a ai ie ay', ER: 'er ir ur or ear our ar yr re r',
  EY: 'a ai ay ei eigh ey ea aigh', IH: 'i y e ui ie ee', IY: 'e ee ea ie ei y i ey ae', OW: 'o oa ow oe ou ough eau',
  OY: 'oi oy', UH: 'oo u ou o', UW: 'oo u ew ue ui ou o ough oe',
  B: 'b bb', CH: 'ch tch t', D: 'd dd ed', DH: 'th', F: 'f ff ph gh', G: 'g gg gh gu', HH: 'h wh', JH: 'j g dg dge ge gi',
  K: 'k c ck ch q cc', L: 'l ll le', M: 'm mm mb mn', N: 'n nn kn gn', NG: 'ng n', P: 'p pp', R: 'r rr wr rh',
  S: 's ss c ce sc se', SH: 'sh ti ci s ss ch si', T: 't tt ed pt', TH: 'th', V: 'v ve f', W: 'w wh u o',
  Y: 'y i j', Z: 'z s zz se ze es x', ZH: 's si g z'
};
const TABLE = Object.fromEntries(Object.entries(SPELL).map(([k, v]) => [k, new Set(v.split(' '))]));
// one spelling for two sounds
const PAIRS = { 'K S': ['x'], 'G Z': ['x'], 'K W': ['qu'], 'Y UW': ['u', 'eu', 'ew'] };
const SILENT = { e: 1, h: 2, k: 2, w: 2, b: 2, g: 2, t: 2, u: 2, l: 3 };

export const LABEL = {
  AA: 'ah', AE: 'a as in cat', AH: 'uh', AO: 'aw', AW: 'ow as in cow', AY: 'eye', EH: 'e as in bed', ER: 'er',
  EY: 'ay', IH: 'i as in sit', IY: 'ee', OW: 'oh', OY: 'oy', UH: 'oo as in book', UW: 'oo as in moon',
  B: 'b', CH: 'ch', D: 'd', DH: 'th as in this', F: 'f', G: 'g', HH: 'h', JH: 'j', K: 'k', L: 'l', M: 'm', N: 'n',
  NG: 'ng', P: 'p', R: 'r', S: 's', SH: 'sh', T: 't', TH: 'th as in thin', V: 'v', W: 'w', Y: 'y', Z: 'z', ZH: 'zh'
};
export const short = phone => (LABEL[bare(phone)] || bare(phone).toLowerCase()).split(' as in ')[0];

// Chunks of the word, in order: {start, letters, phones}. phones is [] for a silent letter.
export function graphemes(word, phones) {
  const w = word.toLowerCase(), ph = phones.map(bare);
  const n = w.length, m = ph.length, INF = 1e9;
  const cost = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(INF));
  const from = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(null));
  cost[0][0] = 0;
  const relax = (i, j, ni, nj, c) => {
    if (ni > n || nj > m || cost[i][j] + c >= cost[ni][nj]) return;
    cost[ni][nj] = cost[i][j] + c;
    from[ni][nj] = [i, j];
  };
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
    if (cost[i][j] >= INF) continue;
    if (j < m) {
      for (const g of TABLE[ph[j]] || []) if (w.startsWith(g, i)) relax(i, j, i + g.length, j + 1, 0);
      if (i < n) relax(i, j, i + 1, j + 1, 3);
      relax(i, j, i, j + 1, 5);
      if (j + 1 < m) for (const g of PAIRS[`${ph[j]} ${ph[j + 1]}`] || []) if (w.startsWith(g, i)) relax(i, j, i + g.length, j + 2, 0);
    }
    if (i < n) relax(i, j, i + 1, j, SILENT[w[i]] ?? 4);
  }
  const chunks = [];
  let i = n, j = m;
  while (i > 0 || j > 0) {
    const [pi, pj] = from[i][j];
    chunks.push({ start: pi, letters: word.slice(pi, i), phones: phones.slice(pj, j) });
    i = pi; j = pj;
  }
  return chunks.reverse();
}

// For both sides of a pair, the positions that differ: letters (by spelling alignment) and sounds (by sound alignment).
function changedSides(cols) {
  const a = new Set(), b = new Set();
  let ia = 0, ib = 0;
  for (const c of cols) {
    if (!c.same && c.a != null) a.add(ia);
    if (!c.same && c.b != null) b.add(ib);
    if (c.a != null) ia++;
    if (c.b != null) ib++;
  }
  return [a, b];
}
export function differences(pair) {
  const [letters, otherLetters] = changedSides(align([...pair.word], [...pair.neighbor]));
  const [sounds, otherSounds] = changedSides(align(pair.phones[0], pair.phones[1], bare));
  return { letters, sounds, otherLetters, otherSounds };
}

// The map for one side of a pair: chunks with flags for changed letters and changed sounds.
export function soundMap(word, phones, changedLetters, changedSounds) {
  let p = 0;
  return graphemes(word, phones).map(ch => {
    const idx = Array.from({ length: ch.letters.length }, (_, k) => ch.start + k);
    const soundIdx = ch.phones.map(() => p++);
    return { ...ch, letterChanged: idx.some(x => changedLetters.has(x)), soundChanged: soundIdx.some(x => changedSounds.has(x)) };
  });
}

// The passage sentence that holds the word, and the same sentence with the lookalike swapped in.
export function sentencePair(text, word, neighbor) {
  const sentences = text.replace(/\s+/g, ' ').split(/(?<=[.!?;])\s+/);
  const re = new RegExp(`\\b${word}\\b`, 'i');
  const s = sentences.find(x => re.test(x));
  if (!s) return null;
  const m = re.exec(s);
  const swap = m[0][0] === m[0][0].toUpperCase() ? neighbor[0].toUpperCase() + neighbor.slice(1) : neighbor;
  const trimmed = s.length > 240 ? clip(s, m.index) : s;
  const m2 = re.exec(trimmed);
  return { real: trimmed, swapped: trimmed.slice(0, m2.index) + swap + trimmed.slice(m2.index + m2[0].length) };
}
function clip(s, at) {
  const start = Math.max(0, s.lastIndexOf(' ', Math.max(0, at - 110)));
  const end = s.indexOf(' ', Math.min(s.length, at + 110));
  return (start > 0 ? '… ' : '') + s.slice(start, end < 0 ? s.length : end).trim() + (end < 0 ? '' : ' …');
}
