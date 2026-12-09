// Every decode round is kept as process data on this device: how fast the cold read was, how sure the learner was
// before any help, whether the sound map was opened before answering, what they read, the meaning choice and the
// letters they pointed to. Nothing is sent anywhere.
export const ATTEMPT_KEY = 'lexiclear.attempts.v1';
// one id per page load, so "a later visit" can be told apart from "the same sitting"
export const VISIT = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export function loadAttempts() {
  try { const a = JSON.parse(localStorage.getItem(ATTEMPT_KEY) || '[]'); return Array.isArray(a) ? a.filter(x => x && x.pair) : []; } catch { return []; }
}
export function storeAttempts(list) {
  try { localStorage.setItem(ATTEMPT_KEY, JSON.stringify(list)); return true; } catch { return false; }
}
export const pairKeyOf = p => (p ? `${p.word} / ${p.neighbor}` : '');
export const isRight = a => a.said === 'word';

// A clean round: read right, marked Sure before any help, the letters found, and the meaning picked right when asked.
export const isClean = a => isRight(a) && a.confidence === 'sure' && a.letters === 'exact' && a.meaning !== 'wrong';
// Rounds on other pairs that must come between two clean rounds of one pair, within one visit.
export const SPACING = 2;

// New, Learning or Secure, from the evidence alone. Secure needs two clean rounds that are not back to back: at least
// SPACING rounds on other pairs between them, or a later visit. The latest round must be clean too, so a miss after
// Secure moves the pair back to Learning.
export function pairState(key, attempts) {
  const mine = [];
  attempts.forEach((a, i) => { if (a.pair === key) mine.push(i); });
  if (!mine.length) return { state: 'new', rounds: 0, note: 'Not tried yet' };
  const lastI = mine[mine.length - 1], last = attempts[lastI];
  const rounds = mine.length;
  if (!isClean(last)) return { state: 'learning', rounds, note: 'Last round was not clean yet' };
  for (const i of mine.slice(0, -1)) {
    if (!isClean(attempts[i])) continue;
    const between = attempts.slice(i + 1, lastI).filter(a => a.pair !== key).length;
    if (between >= SPACING || attempts[i].visit !== last.visit) return { state: 'secure', rounds, note: 'Two clean rounds, spaced apart' };
  }
  const since = attempts.slice(lastI + 1).filter(a => a.pair !== key).length;
  const wait = Math.max(0, SPACING - since);
  return { state: 'learning', rounds, note: wait ? `One clean round. Try ${wait} other ${wait === 1 ? 'word' : 'words'}, then come back` : 'One clean round. Ready to check again' };
}
export const STATE_LABEL = { new: 'New', learning: 'Learning', secure: 'Secure' };

// The next pair to decode: not the current one, preferably not one of the last SPACING tried, then New before
// Learning before Secure, then the engine's rank.
export function nextPair(pairs, current, attempts) {
  const recent = new Set(attempts.slice(-SPACING).map(a => a.pair));
  const order = { new: 0, learning: 1, secure: 2 };
  const pool = pairs.filter(p => pairKeyOf(p) !== pairKeyOf(current));
  if (!pool.length) return current;
  return pool.map((p, i) => ({ p, i, s: pairState(pairKeyOf(p), attempts).state, r: recent.has(pairKeyOf(p)) }))
    .sort((a, b) => (a.r - b.r) || (order[a.s] - order[b.s]) || (a.i - b.i))[0].p;
}
