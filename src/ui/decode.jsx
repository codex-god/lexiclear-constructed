// Decode it: one round for the chosen coral word, in an order that keeps a guess from passing as knowing.
//   1. Cold read. The word alone, no sentence. The learner reads it aloud and taps "I've read it" (the time is kept,
//      as a sign of how automatic the read was), then says how sure they are, before any help.
//   2. What did you read? The learner says what came out: the word, the lookalike, or something else. The sound map
//      can be opened first, and that is recorded as help used.
//   3. Sound map. Which letters spell which sound, with the letters that change the sound marked against the lookalike.
//   4. Meaning check, only once the decoding is settled: the real passage sentence and the same sentence with the
//      lookalike swapped in. The learner picks the one that makes sense, then taps the letters that made the difference.
// Everything runs in the browser. Every step is saved as process data.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScanText, Eye, Timer, Ear, ThumbsUp, CircleHelp, Map as MapIcon, Volume2, BookOpenCheck, Pointer, ArrowRight, Check, X, RotateCcw } from 'lucide-react';
import { soundMap, differences, sentencePair, LABEL, short } from './soundmap.js';
import { bare } from './align.js';

const speak = text => {
  try { const u = new SpeechSynthesisUtterance(text); u.rate = 0.8; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch { /* no speech here */ }
};
const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;
// With a partner listening, a second person taps the word they heard, so the round does not rest on the reader's own
// report. The setting is kept on this device.
const LISTENER_KEY = 'lexiclear.listener.v1';
const loadListener = () => { try { return localStorage.getItem(LISTENER_KEY) === '1'; } catch { return false; } };

function MapRow({ who, chunks, tone }) {
  return <div className="smap__row">
    <span className={`smap__who${tone ? ` smap__who--${tone}` : ''}`}>{who}</span>
    <span className="smap__chunks">
      {chunks.map((c, i) => <span key={i} className={`smap__chunk${c.letterChanged ? ' is-letter' : ''}${c.soundChanged ? ' is-sound' : ''}${c.phones.length ? '' : ' is-silent'}`} style={{ '--i': i }}
        title={c.phones.length ? c.phones.map(p => LABEL[bare(p)] || bare(p)).join(' + ') : 'silent'}>
        <b>{c.letters}</b>
        <small>{c.phones.length ? c.phones.map(short).join(' ') : 'silent'}</small>
      </span>)}
    </span>
  </div>;
}

export function SoundMap({ pair, diff }) {
  const a = useMemo(() => soundMap(pair.word, pair.phones[0], diff.letters, diff.sounds), [pair, diff]);
  const b = useMemo(() => soundMap(pair.neighbor, pair.phones[1], diff.otherLetters, diff.otherSounds), [pair, diff]);
  return <div className="smap" aria-label={`Letter to sound map for ${pair.word} and ${pair.neighbor}`}>
    <MapRow who={pair.word} chunks={a} />
    <MapRow who={pair.neighbor} chunks={b} tone="nb" />
    <p className="smap__key"><span className="smap__sw is-letter" />letters that change<span className="smap__sw is-sound" />sound that changes</p>
  </div>;
}

export function Decode({ pair, text, onSave, onNext, nextLabel, status }) {
  const diff = useMemo(() => (pair ? differences(pair) : null), [pair]);
  const sentences = useMemo(() => (pair ? sentencePair(text, pair.word, pair.neighbor) : null), [pair, text]);
  const flip = useMemo(() => Math.random() < 0.5, [pair]);
  const [step, setStep] = useState('ready');
  const [rec, setRec] = useState({});
  const [mapOpen, setMapOpen] = useState(false);
  const [tapped, setTapped] = useState(() => new Set());
  const [saved, setSaved] = useState(null);
  const [listener, setListener] = useState(loadListener);
  const [order, setOrder] = useState(() => Math.random() < 0.5);
  function toggleListener() {
    setListener(on => { try { localStorage.setItem(LISTENER_KEY, on ? '0' : '1'); } catch { /* kept for this visit */ } return !on; });
  }
  const shownAt = useRef(0);
  // While the read is cold, the rest of the page stops showing the answer and the context: the passage itself, the
  // Compare card, the ranked list and the small lookalike labels are blurred until the learner has said what they read,
  // so the word cannot be guessed from the sentence around it.
  const cold = step === 'reading' || step === 'confidence' || step === 'report';
  useEffect(() => { document.body.classList.toggle('is-cold', cold); return () => document.body.classList.remove('is-cold'); }, [cold]);
  // During the meaning check the passage itself is hidden too, so the sentence has to be judged on sense, not found by
  // matching it against the text on the left.
  const hidePassage = step === 'meaning';
  useEffect(() => { document.body.classList.toggle('is-meaning', hidePassage); return () => document.body.classList.remove('is-meaning'); }, [hidePassage]);

  const head = <header className="card__head">
    <span className="tile tile--ok"><ScanText size={22} strokeWidth={2} aria-hidden="true" /></span>
    <div className="card__titles">
      <h2 id="decode-title" className="card__title">Decode it</h2>
      <p className="card__sub">{pair ? (status || 'Read the word before any help') : 'Choose a passage with a coral word'}</p>
    </div>
  </header>;
  if (!pair) return <section className="card decode" id="decode" aria-labelledby="decode-title">{head}
    <p className="empty-note">Decoding opens when the passage has a coral word. Choose another passage from the library or paste one.</p></section>;

  const tapOther = diff.letters.size === 0;
  const tapWord = tapOther ? pair.neighbor : pair.word;
  const target = tapOther ? diff.otherLetters : diff.letters;
  const options = sentences ? (flip ? [['swapped', sentences.swapped], ['real', sentences.real]] : [['real', sentences.real], ['swapped', sentences.swapped]]) : [];

  function start() { shownAt.current = performance.now(); setOrder(Math.random() < 0.5); setRec({ heardBy: listener ? 'partner' : 'self' }); setTapped(new Set()); setMapOpen(false); setSaved(null); setStep('reading'); }
  function readDone() { setRec(r => ({ ...r, readMs: Math.round(performance.now() - shownAt.current) })); setStep('confidence'); }
  function sure(v) { setRec(r => ({ ...r, confidence: v })); setStep('report'); }
  function report(said) {
    setRec(r => ({ ...r, said, mapBeforeAnswer: mapOpen }));
    setMapOpen(true);
    setStep('feedback');
  }
  function meaning(choice) { setRec(r => ({ ...r, meaning: choice === 'real' ? 'right' : 'wrong' })); setStep('letters'); }
  function toggle(i) { setTapped(s => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n; }); }
  function finish() {
    const hit = [...tapped].filter(i => target.has(i)).length;
    const letters = hit === target.size && tapped.size === target.size ? 'exact' : hit > 0 ? 'partial' : 'missed';
    const attempt = { at: Date.now(), word: pair.word, neighbor: pair.neighbor, pair: `${pair.word} / ${pair.neighbor}`, ...rec,
      meaning: rec.meaning ?? null, letters, tapped: [...tapped].sort((x, y) => x - y).join(' ') };
    setSaved({ ...attempt, stored: onSave(attempt) });
    setStep('done');
  }

  const said = rec.said;
  const right = said === 'word';
  return <section className={`card decode decode--${step}`} id="decode" aria-labelledby="decode-title">
    {head}
    <div className="decode__body" aria-live="polite">
      {step === 'ready' && <div className="decode__intro">
        <p className="practice__say"><Eye size={20} strokeWidth={2.2} aria-hidden="true" /><span>The word will show on its own, with no sentence around it. Read it aloud, then tap <b>I've read it</b>. Say how sure you are before you get any help.</span></p>
        <button type="button" className="toggle decode__listener" aria-pressed={listener} onClick={toggleListener}><Ear size={18} strokeWidth={2} aria-hidden="true" />{listener ? 'A partner is listening' : 'Reading alone'}</button>
        <p className="decode__fine">{listener ? 'After the read, the partner taps the word they heard. The reader does not choose.' : 'Turn on the partner switch when a teacher, parent or classmate can listen. Their answer is stronger evidence than the reader’s own.'}</p>
        <button type="button" className="btn btn--primary decode__go" onClick={start}><Timer size={18} strokeWidth={2.2} aria-hidden="true" />Show the word</button>
      </div>}

      {(step === 'reading' || step === 'confidence') && <div className="cold">
        <p className="cold__word" lang="en">{pair.word}</p>
        {step === 'reading' ? <button type="button" className="btn btn--rec decode__go" onClick={readDone}><Check size={18} strokeWidth={2.4} aria-hidden="true" />I've read it aloud</button>
          : <div className="decode__q">
            <p className="decode__ask">How sure are you that you read it right?</p>
            <div className="decode__choices">
              <button type="button" className="choice choice--ok" onClick={() => sure('sure')}><ThumbsUp size={18} aria-hidden="true" />Sure</button>
              <button type="button" className="choice" onClick={() => sure('unsure')}><CircleHelp size={18} aria-hidden="true" />Not sure</button>
            </div>
          </div>}
      </div>}

      {step === 'report' && <div className="decode__q">
        <p className="decode__ask">{rec.heardBy === 'partner' ? <><Ear size={19} aria-hidden="true" /><span>Partner: which word did you hear?</span></> : 'Which word did you say out loud?'}</p>
        <div className="decode__choices decode__choices--col">
          {(order ? ['word', 'neighbor'] : ['neighbor', 'word']).map(id => <button key={id} type="button" className="choice" onClick={() => report(id)}>
            {rec.heardBy === 'partner' ? 'I heard' : 'I said'} “{id === 'word' ? pair.word : pair.neighbor}”</button>)}
          <button type="button" className="choice" onClick={() => report('unsure')}>{rec.heardBy === 'partner' ? "Something else, or I couldn't tell" : "Something else, or I'm not sure"}</button>
        </div>
        {rec.heardBy !== 'partner' && <button type="button" className="linkbtn decode__help" aria-expanded={mapOpen} onClick={() => setMapOpen(o => !o)}><MapIcon size={16} aria-hidden="true" />{mapOpen ? 'Hide the sound map' : 'Check with the sound map first'}</button>}
        {mapOpen && <SoundMap pair={pair} diff={diff} />}
      </div>}

      {step === 'feedback' && <div className="decode__q">
        <p className={`verdict ${right ? 'verdict--ok' : 'verdict--fix'}`}>{right ? <Check size={18} aria-hidden="true" /> : <RotateCcw size={18} aria-hidden="true" />}
          <span className="verdict__msg">{right ? <>The word is <b>{pair.word}</b>. {rec.confidence === 'sure' ? 'You were sure, and you were right.' : 'You were right, even though you were not sure.'}</>
            : <>The word is <b>{pair.word}</b>{said === 'neighbor' ? <>, not <b>{pair.neighbor}</b></> : null}. Look at the letters that change the sound.</>}</span></p>
        <SoundMap pair={pair} diff={diff} />
        <div className="decode__row">
          {canSpeak && <button type="button" className="btn btn--ghost" onClick={() => { speak(pair.word); setTimeout(() => speak(pair.neighbor), 1100); }}><Volume2 size={18} aria-hidden="true" />Hear both</button>}
          <button type="button" className="btn btn--primary" onClick={() => setStep(sentences ? 'meaning' : 'letters')}>{sentences ? 'Meaning check' : 'Point to the letters'}<ArrowRight size={18} aria-hidden="true" /></button>
        </div>
      </div>}

      {step === 'meaning' && <div className="decode__q">
        <p className="decode__ask"><BookOpenCheck size={19} aria-hidden="true" /><span>Which sentence makes sense?</span></p>
        <p className="decode__fine">The passage is hidden until you choose, so read both and decide by meaning.</p>
        <div className="decode__choices decode__choices--col">
          {options.map(([id, s]) => <button key={id} type="button" className="choice choice--sentence" onClick={() => meaning(id)}>{s}</button>)}
        </div>
      </div>}

      {step === 'letters' && <div className="decode__q">
        {rec.meaning && <p className={`verdict ${rec.meaning === 'right' ? 'verdict--ok' : 'verdict--fix'}`}>{rec.meaning === 'right' ? <Check size={18} aria-hidden="true" /> : <X size={18} aria-hidden="true" />}
          <span className="verdict__msg">{rec.meaning === 'right' ? 'Yes, that is the sentence from the passage.' : <>The passage says “{sentences.real}”</>}</span></p>}
        <p className="decode__ask"><Pointer size={19} aria-hidden="true" /><span>Tap the letters in <b>{tapWord}</b> that make it a different word from <b>{tapOther ? pair.word : pair.neighbor}</b>.</span></p>
        <div className="taps" role="group" aria-label={`Letters of ${tapWord}`}>
          {[...tapWord].map((ch, i) => <button key={i} type="button" className="tap" aria-pressed={tapped.has(i)} onClick={() => toggle(i)}>{ch}</button>)}
        </div>
        <div className="decode__row"><button type="button" className="btn btn--primary" onClick={() => finish()} disabled={!tapped.size}><Check size={18} aria-hidden="true" />Check my letters</button></div>
      </div>}

      {step === 'done' && saved && <div className="decode__q">
        <ul className="recap">
          <li><span>Cold read</span><b>{(saved.readMs / 1000).toFixed(1)} s</b></li>
          <li><span>Before help</span><b>{saved.confidence === 'sure' ? 'Sure' : 'Not sure'}</b></li>
          <li><span>Checked by</span><b>{saved.heardBy === 'partner' ? 'a listening partner' : 'the reader'}</b></li>
          <li><span>Read as</span><b className={right ? 't-ok' : 't-letters'}>{said === 'word' ? pair.word : said === 'neighbor' ? pair.neighbor : 'not sure'}</b></li>
          <li><span>Sound map</span><b>{saved.mapBeforeAnswer ? 'used before answering' : 'not needed'}</b></li>
          {saved.meaning && <li><span>Meaning</span><b className={saved.meaning === 'right' ? 't-ok' : 't-letters'}>{saved.meaning}</b></li>}
          {saved.letters && <li><span>Letters</span><b className={saved.letters === 'exact' ? 't-ok' : 't-letters'}>{saved.letters === 'exact' ? 'found them all' : saved.letters === 'partial' ? 'some of them' : 'missed'}</b></li>}
        </ul>
        {saved.letters && saved.letters !== 'exact' && <div className="taps taps--answer" aria-label="The letters that change">
          {[...tapWord].map((ch, i) => <span key={i} className={`tap${target.has(i) ? ' is-target' : ''}`}>{ch}</span>)}
        </div>}
        <p className="decode__fine">{saved.stored ? 'Saved on this device.' : 'Kept for this visit only.'} This round shows up under Progress.</p>
        <div className="decode__row">
          <button type="button" className="btn btn--ghost" onClick={start}><RotateCcw size={18} aria-hidden="true" />Again</button>
          <button type="button" className="btn btn--primary" onClick={onNext}>{nextLabel || 'Next word'}<ArrowRight size={18} aria-hidden="true" /></button>
        </div>
      </div>}
    </div>
  </section>;
}
