'use client';
// Карта зоны — тропа-змейка: остановки идут в рекомендуемом порядке, ряд слева направо, разворот, ряд справа налево.
// Порядок, флажки полос и стоянки (побочные) — в content/zones/zone-N.json → map.trail; новый квест встаёт сам (lib/trail.ts).
// Сколько остановок в ряду — по ширине блока: на телефоне две, на ПК четыре-пять. Карта не масштабируется, а перестраивается.
// Наведение на метку подсвечивает квесты, которые нужны для неё, и те, что она откроет.
import { useEffect, useMemo, useRef, useState } from 'react';
import { doneCount, type Quest } from '@/engine/src/engine';
import { CHAIN_OF, QBY, QUESTS, RULES, ZONE, ZONE2 } from '@/lib/content';
import { layout, trailStops } from '@/lib/trail';
import { TYPE, deadlineText, tierOf } from '@/lib/ui';
import { Banners } from './Banners';
import { useGame } from './GameProvider';

const done = <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#F4DDC8" strokeWidth={3.2} aria-hidden="true"><path d="M5 12l5 5 9-10" /></svg>;

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.round(el.clientWidth)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

const OPENS: Record<string, string[]> = {};
for (const q of QUESTS) for (const d of q.deps) (OPENS[d] ??= []).push(q.id);
const KEYS = new Set(ZONE.boss.keys);
const TRAIL = trailStops(ZONE);

const peak = (x: number, y: number, s: number, k: number) => (
  <g key={k}><path d={`M${x - s * .8} ${y + s * .55} L${x} ${y - s * .55} L${x + s * .8} ${y + s * .55}Z`} fill="#CDB68A" stroke="#5A4128" strokeWidth={1.4} strokeLinejoin="round" /><path d={`M${x} ${y - s * .55} L${x + s * .25} ${y + s * .55} L${x + s * .8} ${y + s * .55}Z`} fill="#A88C60" opacity=".7" /><path d={`M${x - s * .22} ${y - s * .25} L${x} ${y - s * .55} L${x + s * .2} ${y - s * .28}`} fill="none" stroke="#F4EAD4" strokeWidth={1.6} /></g>
);
// Флажок полосы: у остановки в левой половине развевается вправо, в правой — влево, чтобы не уходить за край.
function Flag({ x, y, text, left }: { x: number; y: number; text: string; left: boolean }) {
  const w = text.length * 8.6 + 18, px = left ? x - 26 : x + 26, d = left ? -1 : 1;
  return (
    <g transform={`translate(${px} ${y - 10})`}>
      <path d="M0 0V-36" stroke="#5A4128" strokeWidth={2} />
      <path d={`M0 -36H${d * w}L${d * (w - 8)} -28L${d * w} -20H0Z`} fill="#7A3E1D" />
      <text x={left ? -w + 8 : 7} y={-24} className="tflag">{text.toUpperCase()}</text>
    </g>
  );
}

function Marker({ q, x, y, w, rel, onHover }: { q: Quest; x: number; y: number; w: number; rel: boolean; onHover: (id: string | null) => void }) {
  const { D, open } = useGame();
  const st = D.status[q.id], s = D.qs[q.id];
  const halo = st === 'open' || st === 'prog' || st === 'ready';
  const n = doneCount(s);
  const gap = st === 'done' ? 19 : st === 'locked' ? 20 : 27;
  const miss = D.reasons[q.id]?.missing ?? [], lvl = D.reasons[q.id]?.needLevel;
  const opens = (OPENS[q.id] ?? []).filter(id => D.status[id] === 'locked');
  const more = st === 'locked'
    ? [miss.length ? 'нужно: ' + miss.join(', ') : '', lvl ? 'ур. ' + lvl : ''].filter(Boolean).join(' · ')
    : st !== 'done' && opens.length ? 'откроет: ' + opens.join(', ') : '';
  const cls = 'mlabel' + (st === 'done' ? ' dn' : st === 'locked' ? ' lk' : '');
  return (
    <>
      <button type="button" className={`mk ${st}${halo ? ' halo' : ''}${rel ? ' rel' : ''}`} style={{ left: x, top: y }} aria-label={q.id + ' ' + q.title} onClick={() => open({ q: q.id })}
        onMouseEnter={() => onHover(q.id)} onMouseLeave={() => onHover(null)} onFocus={() => onHover(q.id)} onBlur={() => onHover(null)}>
        <span className="shield">{st === 'done' ? done : st === 'open' ? '!' : '?'}</span>
      </button>
      <span className={cls} style={{ left: x, top: y + gap, maxWidth: w }}>
        <i className="mid">{q.id}</i>
        {q.title}
        {(st === 'prog' || st === 'ready') && <small>{st === 'ready' ? 'можно сдать' : 'цель · ' + n + '/' + q.tasks.length}</small>}
        {KEYS.has(q.id) && st !== 'done' && <small className="key">ключ перевала</small>}
        {more && <small className="more">{more}</small>}
      </span>
    </>
  );
}

export function MapView() {
  const { D, open } = useGame();
  const [box, width] = useWidth();
  const [hover, setHover] = useState<string | null>(null);
  const L = useMemo(() => (width ? layout(width, TRAIL.stops.length, TRAIL.side.length) : null), [width]);
  const rel = new Set(hover ? [...(QBY[hover]?.deps ?? []), ...(OPENS[hover] ?? [])] : []);
  const isDone = (i: number) => { const s = TRAIL.stops[i]; return s.kind === 'quest' ? D.qs[s.id].done : s.kind === 'chest' ? D.chains[s.id].chest !== 'locked' : D.bossOpen; };
  // кусок тропы к сундуку: квесты одной цепочки подряд и последний из них — к своему сундуку
  const chainSeg = (i: number) => {
    const a = TRAIL.stops[i], b = TRAIL.stops[i + 1];
    if (a.kind !== 'quest') return false;
    const ch = CHAIN_OF[a.id];
    return !!ch && ((b.kind === 'quest' && CHAIN_OF[b.id] === ch) || (b.kind === 'chest' && b.id === ch.id));
  };
  const got = D.bossKeys.filter(k => k.ok).length;
  const prog = QUESTS.filter(q => D.status[q.id] === 'prog' || D.status[q.id] === 'ready');
  const avail = QUESTS.filter(q => D.status[q.id] === 'open');
  const row = (q: Quest, cls: string, meta: string) => (
    <button key={q.id} type="button" className={'zrow ' + cls} onClick={() => open({ q: q.id })}><span className="sh" /><span className="t">{q.title}</span><span className="m">{meta}</span></button>
  );
  const ch0 = ZONE.chains[0];
  const lw = L ? Math.min(160, L.step - 26) : 140;
  return (
    <section className="view" role="tabpanel" id="view-map">
      <Banners />
      <div className="main">
        <h2 style={{ fontSize: 26, marginBottom: 12 }}>Зона I · {ZONE.title}</h2>
        <div className="trail-box" ref={box}>{L && <div className="trail" style={{ height: L.H }}>
          <svg width={L.W} height={L.H} viewBox={`0 0 ${L.W} ${L.H}`} aria-hidden="true">
            <defs><filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves={2} seed={3} /><feColorMatrix values="0 0 0 0 .35  0 0 0 0 .24  0 0 0 0 .12  0 0 0 .55 0" /></filter></defs>
            <rect width="100%" height="100%" filter="url(#grain)" opacity=".45" />
            {L.sideBox && <g><rect {...L.sideBox} rx={10} className="tside" /><text x={L.sideBox.x + L.sideBox.w / 2} y={L.sideBox.y + 26} textAnchor="middle" className="region">СТОЯНКИ</text></g>}
            <path d={L.seg.join('')} className="troad" />
            {L.seg.map((d, i) => isDone(i + 1) ? <path key={'d' + i} d={d} className="troad-done" /> : chainSeg(i) ? <path key={'c' + i} d={d} className="troad-chain" /> : <path key={'p' + i} d={d} className="troad-dots" />)}
            {(() => { const n = L.at.length - 1, b = L.at[n], out = b.x > L.trailW / 2 ? 1 : -1, k = n % L.perRow === 0 && n > 0 ? -out : out; return [peak(b.x + k * 46, b.y - 44, 24, 1), peak(b.x + k * 70, b.y - 32, 16, 2)]; })()}
            {TRAIL.stops.map((s, i) => s.flag && <Flag key={'f' + i} x={L.at[i].x} y={L.at[i].y} text={s.flag} left={L.at[i].x > L.trailW / 2} />)}
          </svg>
          {TRAIL.stops.map((s, i) => {
            const { x, y } = L.at[i];
            if (s.kind === 'quest') return <Marker key={s.id} q={QBY[s.id]} x={x} y={y} w={lw} rel={rel.has(s.id)} onHover={setHover} />;
            if (s.kind === 'chest') {
              const ch = ZONE.chains.find(c => c.id === s.id)!, cs = D.chains[s.id];
              const lbl = { locked: '', ready: 'готов — открыть!', empty_pool: 'пул пуст', opened: 'вещь выпала', received: 'получен', swapped: 'обменян' }[cs.chest];
              return <span key={'c' + s.id}>
                <button type="button" className={'chestmk' + (cs.chest === 'ready' ? ' ready' : '')} style={{ left: x, top: y }} aria-label={`Сундук цепочки ${ch.title}`} onClick={() => open({ chest: ch.id })}><span className="box" style={{ display: 'block' }} /></button>
                <span className="mlabel" style={{ left: x, top: y + 26, maxWidth: lw }}><i className="mid">за «{ch.title}»</i>{tierOf(ch).title} сундук{lbl && <small>{lbl}</small>}</span>
              </span>;
            }
            return <span key="boss">
              <button type="button" className={'bossmk' + (D.bossOpen ? ' open' : '')} style={{ left: x, top: y }} aria-label="Страж перевала" onClick={() => open({ boss: '1' })}>
                <svg width="46" height="46" viewBox="0 0 24 24" fill="none" stroke={D.bossOpen ? '#B9D6A4' : '#E9A08E'} strokeWidth={2} aria-hidden="true"><path d={D.bossOpen ? 'M6 12l4 4 8-9' : 'M7 7l10 10M17 7L7 17'} /></svg>
              </button>
              <span className="mlabel tboss" style={{ left: x, top: y + 34, maxWidth: lw }}>
                <small className="key">Перевал · ключи {got} из {D.bossKeys.length}</small>
                <span className="bkeys">{D.bossKeys.map(k => <span key={k.id} className={'bkey' + (k.ok ? ' ok' : '')} title={QBY[k.id].title}>{k.ok ? '✓ ' : ''}{k.id}</span>)}</span>
                дальше — {ZONE2.title}<i className="mid">глава 2 · с ур. {ZONE2.min_level}{D.hero.level >= ZONE2.min_level ? ' ✓' : ''}</i>
              </span>
            </span>;
          })}
          {TRAIL.side.map((id, i) => <Marker key={id} q={QBY[id]} x={L.side[i].x} y={L.side[i].y} w={Math.min(140, lw)} rel={rel.has(id)} onHover={setHover} />)}
        </div>}</div>
        <div className="legend map-legend"><span><i className="lg open" />можно взять</span><span><i className="lg prog" />цель, в работе</span><span><i className="lg locked" />под печатью</span><span><i className="lg done" />пройдено</span><span><i className="lg route" />путь к сундуку</span><em>Наведи на метку — подсветятся квесты, которые нужны для неё и которые она откроет</em></div>
      </div>
      <aside className="side">
        <div className="side-card"><h3>Журнал зоны</h3>
          <div className="zlist"><span className="eyebrow">В работе · {prog.length} / {RULES.slots}</span>{prog.length ? prog.map(q => row(q, 'prog', `${doneCount(D.qs[q.id])}/${q.tasks.length}`)) : <p className="hint">Пусто — сними заказ с доски.</p>}</div>
          <div className="zlist"><span className="eyebrow">Доступно · {avail.length}</span>{avail.map(q => row(q, 'open', q.deadline ? deadlineText(q) : TYPE[q.type][0].toLowerCase()))}</div>
          <div style={{ borderTop: '1px solid var(--line2)', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div className="kv"><span>Пройдено</span><span style={{ color: 'var(--moss-ink)' }}>{D.seq.length}</span></div>
            <div className="kv" style={{ color: 'var(--muted)' }}><span>Под печатью</span><span>{QUESTS.filter(q => D.status[q.id] === 'locked').length}</span></div>
          </div>
        </div>
        <div className="side-card" style={{ background: '#241A12', borderColor: '#7A4A2A', flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <span className="chestmk" style={{ position: 'static', transform: 'none' }}><span className="box" style={{ display: 'block' }} /></span>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}><b style={{ fontFamily: 'var(--f-display)', fontSize: 15 }}>{tierOf(ch0).title} сундук · {tierOf(ch0).range}</b><span style={{ fontSize: 12.5, color: '#D9C293' }}>В конце цепочки «{ch0.title}»: {ch0.quests.map(id => QBY[id].title).join(' → ')}. Что внутри — узнаешь, когда откроешь.</span></div>
        </div>
      </aside>
    </section>
  );
}
