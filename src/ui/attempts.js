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
