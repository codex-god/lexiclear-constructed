// Progress: what the decode rounds and timed reads on this device show. The main number is the calibration gap,
// because a right answer can hide a guess: it compares how often reads marked Sure were wrong with how often reads
// marked Not sure were wrong. Below it, per pair: the first cold read (the baseline), the latest, the trend in
// cold-read time, how often the sound map was opened before answering, and the evidence state. Every number is
// computed from rounds saved in this browser; there is no sample data.
import React, { useMemo } from 'react';
import { Gauge, Timer, Play, Map as MapIcon, Pointer, BookOpenCheck, Download, Trash2, History, ListChecks, Scale, TrendingDown } from 'lucide-react';
import { pairState, isRight, STATE_LABEL } from './attempts.js';
import { wpm, missedPct } from './reading.jsx';

// Below this many rounds in either group, the gap is shown as provisional and not read as a finding.
export const MIN_GROUP = 5;
const pct = (n, d) => (d ? Math.round(100 * n / d) : null);
const median = xs => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const secs = ms => (ms == null ? 'n/a' : `${(ms / 1000).toFixed(1)} s`);

export function calibration(attempts) {
  const sure = attempts.filter(a => a.confidence === 'sure'), unsure = attempts.filter(a => a.confidence === 'unsure');
  const sureWrong = sure.filter(a => !isRight(a)).length, unsureWrong = unsure.filter(a => !isRight(a)).length;
  const s = pct(sureWrong, sure.length), u = pct(unsureWrong, unsure.length);
  return { sure: sure.length, unsure: unsure.length, sureWrong, unsureWrong, s, u, gap: s != null && u != null ? u - s : null };
}

function Trend({ values }) {
  const W = 92, H = 28, P = 3;
  if (values.length < 2) return <span className="trend__none">one round</span>;
  const lo = Math.min(...values), hi = Math.max(...values), span = Math.max(1, hi - lo);
  const x = i => P + i * (W - 2 * P) / (values.length - 1), y = v => H - P - (v - lo) / span * (H - 2 * P);
  return <svg className="trend" viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={`Cold-read times in seconds: ${values.map(v => (v / 1000).toFixed(1)).join(', ')}`}>
    <path d={values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ')} className="trend__line" />
    {values.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r={i === values.length - 1 ? 3 : 2} className="trend__dot" />)}
  </svg>;
}

function csvCell(v) { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }
function download(name, rows) {
  const blob = new Blob([rows.map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n'], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function exportRounds(attempts) {
  download('lexiclear-decode-rounds.csv', [
    ['time', 'visit', 'passage', 'word', 'lookalike', 'cold_read_ms', 'confidence_before_help', 'sound_map_before_answer', 'read_as_reported_by', 'read_as', 'read_right', 'meaning_choice', 'letters_found', 'letters_tapped', 'state_after_round'],
    ...attempts.map((a, i) => [new Date(a.at).toISOString(), a.visit, a.source, a.word, a.neighbor, a.readMs, a.confidence, a.mapBeforeAnswer ? 'yes' : 'no', a.heardBy === 'partner' ? 'partner' : 'self',
      a.said === 'word' ? a.word : a.said === 'neighbor' ? a.neighbor : 'not sure', isRight(a) ? 'yes' : 'no', a.meaning ?? '', a.letters ?? '', a.tapped ?? '',
      pairState(a.pair, attempts.slice(0, i + 1)).state])
  ]);
}
export function exportReads(sessions) {
  download('lexiclear-timed-reads.csv', [['time', 'passage', 'words', 'seconds', 'words_per_minute', 'words_missed', 'percent_missed'],
    ...sessions.map(s => [new Date(s.at).toISOString(), s.source, s.words, s.seconds, wpm(s), s.count, missedPct(s).toFixed(1)])]);
}

const MEASURES = [
  [Scale, 'Calibration gap', 'How often reads marked Sure were wrong, next to reads marked Not sure. Sure should mean right.'],
  [Timer, 'Cold-read time', 'Seconds from the word appearing to “I’ve read it”, per pair, first round against the latest.'],
  [MapIcon, 'Help used', 'How often the sound map was opened before answering.'],
  [Pointer, 'Letters found', 'Whether the letters that change the word were pointed to, not only the right word picked.'],
  [BookOpenCheck, 'Meaning', 'Whether the real sentence was chosen after decoding, not before.'],
  [ListChecks, 'Secure pairs', 'Two clean rounds that were not back to back.']
];

export function Progress({ attempts, sessions, onClear }) {
  const cal = calibration(attempts);
  const enough = Math.min(cal.sure, cal.unsure) >= MIN_GROUP;
  const pairs = useMemo(() => {
    const by = new Map();
    attempts.forEach(a => { if (!by.has(a.pair)) by.set(a.pair, []); by.get(a.pair).push(a); });
    return [...by.entries()].map(([key, list]) => ({ key, list, st: pairState(key, attempts) })).reverse();
  }, [attempts]);
  const firsts = pairs.map(p => p.list[0].readMs), lasts = pairs.filter(p => p.list.length > 1).map(p => p.list.at(-1).readMs);
  const firstsOfRepeated = pairs.filter(p => p.list.length > 1).map(p => p.list[0].readMs);
  const mapUsed = attempts.filter(a => a.mapBeforeAnswer).length;
  const withLetters = attempts.filter(a => a.letters), exact = withLetters.filter(a => a.letters === 'exact').length;
  const withMeaning = attempts.filter(a => a.meaning), meaningRight = withMeaning.filter(a => a.meaning === 'right').length;
  const secure = pairs.filter(p => p.st.state === 'secure').length;
  const reads = sessions.slice(-8).reverse();
  const heard = attempts.filter(a => a.heardBy === 'partner').length;

  return <div className={`progress__grid${reads.length ? '' : ' progress__grid--stack'}`}>
    <section className="card progress__card progress__card--main" aria-labelledby="pg-title">
      <header className="card__head">
        <span className="tile tile--violet"><Gauge size={22} strokeWidth={2} aria-hidden="true" /></span>
        <div className="card__titles"><p className="kicker">Progress</p><h2 id="pg-title">How the reading was done, not only whether it was right</h2></div>
      </header>
      {attempts.length === 0 ? <>
        <p className="progress__lede">Nothing is recorded yet. Decode a coral word and every round is kept in this browser. Here is exactly what will be measured:</p>
        <ul className="measures">{MEASURES.map(([Icon, t, d]) => <li key={t}><span className="measures__icon"><Icon size={18} aria-hidden="true" /></span><b>{t}</b><span>{d}</span></li>)}</ul>
      </> : <>
        <div className="calib">
          <div className="calib__main">
            <span className="calib__label">Calibration gap</span>
            <span className={`calib__num${cal.gap != null && !enough ? ' is-provisional' : ''}`}>{cal.gap == null ? '–' : `${cal.gap > 0 ? '+' : ''}${cal.gap}`}<small>{cal.gap == null ? '' : ' points'}</small></span>
            <span className="calib__note">{cal.gap == null ? `Needs at least one Sure and one Not sure round. So far: ${cal.sure} Sure, ${cal.unsure} Not sure.` : !enough ? `Too few rounds to say yet: ${cal.sure} Sure and ${cal.unsure} Not sure. The gap starts to mean something at about ${MIN_GROUP} rounds in each group; until then one round can swing it by many points.` : cal.sureWrong + cal.unsureWrong === 0 ? 'No misreads yet in either group, so the gap has nothing to show yet.' : cal.gap > 0 ? 'Not sure reads go wrong more often than Sure reads: confidence is tracking accuracy.' : cal.gap < 0 ? 'Sure reads go wrong more often than Not sure reads: these are confident guesses, the ones a score would hide.' : 'Sure reads go wrong as often as Not sure reads: being sure is not yet a sign of being right.'}</span>
          </div>
          <div className="calib__bars">
            <div className="calib__bar"><span>Sure, but read wrong</span><i style={{ '--v': (cal.s ?? 0) / 100 }} className="is-sure" /><b>{cal.s == null ? 'n/a' : `${cal.s}%`}</b><em>{cal.sureWrong} of {cal.sure}</em></div>
            <div className="calib__bar"><span>Not sure, and read wrong</span><i style={{ '--v': (cal.u ?? 0) / 100 }} className="is-unsure" /><b>{cal.u == null ? 'n/a' : `${cal.u}%`}</b><em>{cal.unsureWrong} of {cal.unsure}</em></div>
          </div>
        </div>
        <ul className="pstats">
          <li><Timer size={18} aria-hidden="true" /><span>Cold read, first round</span><b>{secs(median(firsts))}</b><em>{lasts.length ? `${secs(median(firstsOfRepeated))} to ${secs(median(lasts))} on ${lasts.length} repeated ${lasts.length === 1 ? 'pair' : 'pairs'}` : 'median across pairs'}</em></li>
          <li><MapIcon size={18} aria-hidden="true" /><span>Sound map before answering</span><b>{pct(mapUsed, attempts.length)}%</b><em>{mapUsed} of {attempts.length} rounds</em></li>
          <li><Pointer size={18} aria-hidden="true" /><span>Letters found exactly</span><b>{withLetters.length ? `${pct(exact, withLetters.length)}%` : 'n/a'}</b><em>{exact} of {withLetters.length}</em></li>
          <li><BookOpenCheck size={18} aria-hidden="true" /><span>Meaning picked right</span><b>{withMeaning.length ? `${pct(meaningRight, withMeaning.length)}%` : 'n/a'}</b><em>{meaningRight} of {withMeaning.length}</em></li>
        </ul>
        <div className="ptable__wrap">
          <table className="log ptable">
            <thead><tr><th>Pair</th><th>State</th><th className="num">Rounds</th><th className="num">First read</th><th className="num">Latest</th><th>Cold-read time</th><th className="num">Map used</th></tr></thead>
            <tbody>{pairs.map(p => <tr key={p.key}>
              <td className="ptable__pair">{p.key}</td>
              <td><span className={`state state--${p.st.state}`}>{STATE_LABEL[p.st.state]}</span></td>
              <td className="num">{p.list.length}</td>
              <td className="num">{secs(p.list[0].readMs)}</td>
              <td className="num">{p.list.length > 1 ? secs(p.list.at(-1).readMs) : '–'}</td>
              <td><Trend values={p.list.map(a => a.readMs)} /></td>
              <td className="num">{p.list.filter(a => a.mapBeforeAnswer).length}</td>
            </tr>)}</tbody>
          </table>
        </div>
        <p className="progress__fine"><TrendingDown size={16} aria-hidden="true" />{secure} {secure === 1 ? 'pair is' : 'pairs are'} Secure. A falling cold-read time on a pair that stays right is the sign a word is becoming automatic. {heard === attempts.length ? 'Every round was marked by a listening partner.' : heard ? `${heard} of ${attempts.length} rounds were marked by a listening partner; the rest are self-reported.` : 'Every round so far is self-reported; turn on the partner switch in Decode it for stronger evidence.'} Treat these as a teacher's working notes, not a test score.</p>
      </>}
      <div className="progress__actions">
        <button type="button" className="btn btn--ghost" onClick={() => exportRounds(attempts)} disabled={!attempts.length}><Download size={18} aria-hidden="true" />Decode rounds, CSV</button>
        <button type="button" className="btn btn--ghost" onClick={() => exportReads(sessions)} disabled={!sessions.length}><Download size={18} aria-hidden="true" />Timed reads, CSV</button>
        <button type="button" className="linkbtn progress__clear" onClick={onClear} disabled={!attempts.length && !sessions.length}><Trash2 size={16} aria-hidden="true" />Clear this device's records</button>
      </div>
    </section>

    <section className="card progress__card" aria-labelledby="pg-log">
      <header className="card__head">
        <span className="tile tile--sounds"><History size={22} strokeWidth={2} aria-hidden="true" /></span>
        <div className="card__titles"><p className="kicker">Timed reads</p><h2 id="pg-log">Fluency on whole passages</h2></div>
      </header>
      {reads.length ? <table className="log">
        <thead><tr><th>Date</th><th>Passage</th><th className="num">wpm</th><th className="num">Missed</th></tr></thead>
        <tbody>{reads.map((s, i) => <tr key={`${s.at}-${i}`}><td>{new Date(s.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</td><td className="log__src">{s.source}</td>
          <td className="num">{wpm(s)}</td><td className="num">{s.count} ({missedPct(s).toFixed(1)}%)</td></tr>)}</tbody>
      </table> : <div className="progress__empty">
        <p className="progress__lede">No timed reads yet. A timed read gives words per minute and the share of words missed on a whole passage, saved in this browser after the timer is stopped and the missed words are counted.</p>
        <a className="btn btn--ghost" href="#timed"><Play size={18} aria-hidden="true" />Start a timed read</a>
      </div>}
    </section>
  </div>;
}
