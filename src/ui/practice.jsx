// Practice before reading, for the pair on the Compare card: a read-and-point exercise and a practiced mark kept on
// this device. Everything runs in the browser; nothing is sent anywhere.
import React from 'react';
import { Target, Volume2 } from 'lucide-react';
import { PracticeCheck } from '../contrast_tools.jsx';

export function Practice({ pair, practiceKey, done, onCommit }) {
  const head = <header className="card__head">
    <span className="tile tile--ok"><Target size={22} strokeWidth={2} aria-hidden="true" /></span>
    <div className="card__titles">
      <h2 id="practice-title" className="card__title">Practice before reading</h2>
      <p className="card__sub">{pair ? <>For <b className="t-ink">{pair.word}</b> and <b className="t-letters">{pair.neighbor}</b></> : 'Choose a passage with a lookalike'}</p>
    </div>
  </header>;
  if (!pair) return <section className="card practice" id="practice" aria-labelledby="practice-title">{head}
    <p className="empty-note">Practice opens when the passage has a lookalike. Choose another passage from the library or paste one.</p></section>;
  return <section className="card practice" id="practice" aria-labelledby="practice-title">
    {head}
    <div className="practice__body">
      <p className="practice__say"><Volume2 size={20} strokeWidth={2.2} aria-hidden="true" /><span>Read <b>{pair.word}</b>, then <b className="t-letters">{pair.neighbor}</b>. Point to the letters that change and say which word fits the passage.</span></p>
      <div className="practice__pair"><PracticeCheck pairKey={practiceKey} done={done} onCommit={onCommit} /></div>
    </div>
  </section>;
}
