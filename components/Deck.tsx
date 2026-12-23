'use client';
// Колода «Нет сил»: на день без мотивации игра сама даёт маленький шаг по текущему фронту.
// Полоса над доской → окно с тремя карточками (?deck) → карточка (?card=id) с заметкой и кнопкой «Сделал».
import { useMemo, useState } from 'react';
import { localDay } from '@/engine/src/engine';
import { CARD_BY, RULES } from '@/lib/content';
import { minutesText } from '@/lib/ui';
import { useGame } from './GameProvider';
import { useActions } from './useActions';

// Серия на сегодня: сколько дней подряд, сделан ли шаг сегодня, когда снова сможет выпасть сундук.
function useSeries() {
  const { D } = useGame();
  const dr = RULES.deck!, today = localDay(new Date().toISOString(), RULES), d = D.deck;
  const alive = d.lastDay !== null && today - d.lastDay <= 1;
  const run = alive ? d.run : 0, doneToday = d.lastDay === today;
  const wait = d.cooldownUntil !== null && today < d.cooldownUntil ? d.cooldownUntil - today : 0;
  return { dr, run, doneToday, wait };
}

function SeriesLine() {
  const { dr, run, doneToday, wait } = useSeries();
  const dots = Array.from({ length: dr.streak_days }, (_, n) => <i key={n} className={n < run ? 'on' : ''} />);
  return (
    <span className="series"><span className="dots" aria-hidden="true">{dots}</span>
      {wait ? `Сундук серии снова через ${wait} дн.` : doneToday ? `Сегодня шаг есть · серия ${run} из ${dr.streak_days}` : run ? `Серия ${run} из ${dr.streak_days}: сделай шаг сегодня` : `${dr.streak_days} дня подряд — малый сундук`}
    </span>
  );
}

export function DeckBar() {
  const { D, open } = useGame();
  if (!RULES.deck || !D.deck.available.length) return null;
  return (
    <div className="deckbar">
      <div><b>Нет сил?</b><span>Возьми один маленький шаг на 10–30 минут. Он засчитается сразу.</span><SeriesLine /></div>
      <button className="btn small" type="button" onClick={() => open({ deck: '1' })}>Нет сил</button>
    </div>
  );
}

// Три случайные карточки; «Другие» перетягивает.
export function DeckBody() {
  const { D, open } = useGame();
  const dr = RULES.deck!, avail = D.deck.available;
  const [seed, setSeed] = useState(() => Math.random());
  const hand = useMemo(() => {
    const a = [...avail];
    let x = seed;
    for (let n = a.length - 1; n > 0; n--) { x = (x * 9301 + 49297) % 233280 / 233280; const k = Math.floor(x * (n + 1)); [a[n], a[k]] = [a[k], a[n]]; }
    return a.slice(0, dr.draw);
  }, [avail, seed, dr.draw]);
  return (
    <>
      <span className="kicker">Колода «Нет сил» · {avail.length} карточек</span>
      <h2 id="sheet-title">Один шаг — и на сегодня хватит</h2>
      <p className="brief">Выбери то, что получится прямо сейчас. Каждая карточка: +{dr.xp} XP и +{dr.gold} зол.</p>
      <div className="cardpick">
        {hand.map(id => { const k = CARD_BY[id]; return (
          <button key={id} type="button" className="pcard" onClick={() => open({ card: id })}>
            <span className="t">{k.text}</span><span className="m">{minutesText(k.minutes)} · +{dr.xp} XP</span>
          </button>
        ); })}
      </div>
      <SeriesLine />
      <div className="acts">{avail.length > dr.draw && <button className="btn ghost small" type="button" onClick={() => setSeed(Math.random())}>Другие три</button>}</div>
    </>
  );
}

export function CardBody({ id }: { id: string }) {
  const { D, open } = useGame();
  const { cardDone } = useActions();
  const [note, setNote] = useState('');
  const k = CARD_BY[id], dr = RULES.deck!, done = D.deck.done[id];
  return (
    <>
      <span className="kicker">Карточка «Нет сил» · {minutesText(k.minutes)}</span>
      <h2 id="sheet-title">{k.text}</h2>
      {done
        ? <p className="brief">Сделано{done.note ? `: ${done.note}` : ''}.</p>
        : <form style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }} onSubmit={e => { e.preventDefault(); cardDone(id, note.trim()); }}>
            <label className="f" htmlFor="card-note">Что вышло (по желанию)</label>
            <textarea id="card-note" value={note} onChange={e => setNote(e.target.value)} />
            <div className="acts"><button className="btn rust" type="submit">Сделал: +{dr.xp} XP, +{dr.gold} зол.</button><button className="btn ghost small" type="button" onClick={() => open({ deck: '1' })}>Назад к колоде</button></div>
          </form>}
    </>
  );
}
