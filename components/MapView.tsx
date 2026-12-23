'use client';
// Карта зоны: три дороги слева направо — «Что продаю», «Кому», «Чем делаю» — сходятся у сборки скелета и ведут к перевалу.
// Лагерь с пройденным до игры — слева за рекой. У каждой метки номер и название; пройденные — приглушённые.
// Дорога между лугами идёт «коленом»: сначала вдоль своей полосы, потом поворачивает к цели, поэтому не режет подписи.
// При наведении на метку её дороги подсвечиваются и появляется подпись «откроет / нужно».
import { useEffect, useRef, useState } from 'react';
import { doneCount, type Point, type Quest } from '@/engine/src/engine';
import { CHAIN_OF, QBY, QUESTS, RULES, ZONE, ZONE2 } from '@/lib/content';
import { TYPE, deadlineText, tierOf } from '@/lib/ui';
import { Banners } from './Banners';
import { useGame } from './GameProvider';

// Контрольная точка дороги: на одной полосе — лёгкий изгиб, между полосами — колено (сначала по вертикали, потом к цели).
const ctrl = (a: Point, b: Point): Point => {
  const dx = b.x - a.x, dy = b.y - a.y;
  if (Math.abs(dy) > 40 && Math.abs(dx) > 40) return { x: a.x, y: b.y };
  return { x: (a.x + b.x) / 2 - dy * 0.06, y: (a.y + b.y) / 2 + dx * 0.06 };
};
const curve = (a: Point, b: Point) => { const c = ctrl(a, b); return `M${a.x} ${a.y} Q${c.x} ${c.y} ${b.x} ${b.y}`; };
// Стрелка на дороге: показывает, куда она ведёт.
const arrow = (a: Point, b: Point, color: string) => {
  const c = ctrl(a, b), t = 0.55, u = 1 - t;
  const x = u * u * a.x + 2 * u * t * c.x + t * t * b.x, y = u * u * a.y + 2 * u * t * c.y + t * t * b.y;
  const ang = Math.atan2(2 * u * (c.y - a.y) + 2 * t * (b.y - c.y), 2 * u * (c.x - a.x) + 2 * t * (b.x - c.x)) * 180 / Math.PI;
  return <path d="M-5 -5 L4 0 L-5 5" transform={`translate(${x} ${y}) rotate(${ang})`} fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />;
};
const done = (n: number) => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#F4DDC8" strokeWidth={3.2} aria-hidden="true" key={n}><path d="M5 12l5 5 9-10" /></svg>;

// Карта нарисована в координатах контента. На ПК блок сжимает её под ширину колонки, а не обрезает;
// на широком растёт до 1.3; на узком экране (сжатие сильнее 0.6) карта остаётся в натуральную величину и прокручивается вбок.
function useFit(w: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(1);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => { const r = el.clientWidth / w; setK(r >= 0.6 ? Math.min(1.3, r) : 1); });
    ro.observe(el);
    return () => ro.disconnect();
  }, [w]);
  return [ref, k] as const;
}

// Береговая линия острова зоны I и рельеф — оформление, не данные. Берег нарисован под 940 по ширине и растянут под карту.
const LAND = 'M809 370C807 395 802 417 800 443C799 468 812 501 800 523C788 545 747 555 726 574C705 593 698 622 675 636C653 651 619 657 591 662C563 667 532 661 505 666C477 671 452 690 425 690C398 690 373 669 346 665C318 661 283 672 257 665C231 658 212 636 189 621C167 605 145 591 123 574C102 557 78 540 61 519C43 498 17 474 16 449C14 424 43 395 51 370C60 345 61 324 65 300C70 277 71 252 79 229C86 205 94 177 111 158C128 138 158 126 182 111C206 97 231 87 255 71C280 55 301 19 329 15C358 10 393 42 425 43C457 44 491 14 519 20C547 25 570 58 592 75C615 93 635 109 654 126C673 144 689 162 706 180C723 198 738 216 756 235C774 254 806 272 814 295C823 317 811 345 809 370Z';
// Горы стоят у перевала: выше и ниже прохода.
const PEAKS: [number, number, number][] = [[878, 262, 30], [918, 292, 22], [842, 286, 20], [856, 232, 18], [872, 456, 30], [846, 484, 20], [880, 500, 18]];
const TREES: [number, number][] = [[238, 610], [256, 624], [274, 610], [292, 626], [690, 560], [708, 574], [726, 560], [744, 576], [716, 600], [762, 560], [150, 600], [168, 612], [590, 92], [608, 104], [626, 92]];
const HILLS: [number, number][] = [[470, 262], [600, 450], [330, 470], [470, 450]];
// Лагерь — всё, что левее реки: история до игры, дороги между пройденными там не рисуем.
const CAMP_EDGE = 200;
const RIVER = 'M214 96 C204 160 222 220 204 280 C188 336 214 392 198 452 C186 504 204 560 190 622';

function Terrain({ W }: { W: number }) {
  const sx = `scale(${W / 940} 1)`;
  const land = (p: React.SVGProps<SVGPathElement>) => <path d={LAND} transform={sx} vectorEffect="non-scaling-stroke" {...p} />;
  return (
    <>
      <defs>
        <filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves={2} seed={3} /><feColorMatrix values="0 0 0 0 .35  0 0 0 0 .24  0 0 0 0 .12  0 0 0 .55 0" /></filter>
        <radialGradient id="landshade" cx="50%" cy="48%" r="60%"><stop offset="60%" stopColor="#E9D7AE" /><stop offset="100%" stopColor="#CDB284" /></radialGradient>
        <clipPath id="landclip"><path d={LAND} transform={sx} /></clipPath>
      </defs>
      {/* море: рябь вдоль берега */}
      <g fill="none" stroke="#6E5A3C">
        {land({ strokeWidth: 34, opacity: .08 })}
        {land({ strokeWidth: 20, opacity: .1 })}
        {land({ strokeWidth: 8, opacity: .18 })}
      </g>
      {land({ fill: 'url(#landshade)' })}
      <rect width="100%" height="100%" filter="url(#grain)" clipPath="url(#landclip)" opacity=".5" />
      {land({ fill: 'none', stroke: '#5A4128', strokeWidth: 2 })}
      <g clipPath="url(#landclip)">
        {/* река отделяет лагерь от дорог главы */}
        <path d={RIVER} fill="none" stroke="#7F9AA0" strokeWidth={4} strokeLinecap="round" opacity=".7" />
        <path d={RIVER} fill="none" stroke="#B9CBCB" strokeWidth={1.2} strokeLinecap="round" opacity=".6" />
        <g fill="none" stroke="#9A7E55" strokeWidth={1.4} opacity=".55">{HILLS.map(([x, y], n) => <path key={n} d={`M${x - 18} ${y} Q${x - 6} ${y - 12} ${x + 4} ${y}M${x - 2} ${y} Q${x + 8} ${y - 9} ${x + 18} ${y}`} />)}</g>
        <g>{TREES.map(([x, y], n) => <g key={n}><path d={`M${x} ${y + 9}V${y + 3}`} stroke="#6E5532" strokeWidth={1.2} /><circle cx={x} cy={y} r={6} fill="#8C9A62" stroke="#5E6B3C" strokeWidth={1} /></g>)}</g>
      </g>
      <g>{PEAKS.map(([x, y, s], n) => <g key={n}><path d={`M${x - s * .8} ${y + s * .55} L${x} ${y - s * .55} L${x + s * .8} ${y + s * .55}Z`} fill="#CDB68A" stroke="#5A4128" strokeWidth={1.4} strokeLinejoin="round" /><path d={`M${x} ${y - s * .55} L${x + s * .25} ${y + s * .55} L${x + s * .8} ${y + s * .55}Z`} fill="#A88C60" opacity=".7" /><path d={`M${x - s * .22} ${y - s * .25} L${x} ${y - s * .55} L${x + s * .2} ${y - s * .28}`} fill="none" stroke="#F4EAD4" strokeWidth={1.6} /></g>)}</g>
      <g transform={`translate(${W - 62} 630)`} opacity=".75"><circle r="34" fill="none" stroke="#6E5A3C" /><circle r="26" fill="none" stroke="#6E5A3C" strokeDasharray="2 4" /><polygon points="0,-40 6,-6 0,0 -6,-6" fill="#B4523E" /><polygon points="0,40 6,6 0,0 -6,6" fill="#8A6A3C" /><polygon points="-40,0 -6,-6 0,0 -6,6" fill="#8A6A3C" /><polygon points="40,0 6,-6 0,0 6,6" fill="#8A6A3C" /><text y="-46" textAnchor="middle" fontSize="12" fill="#B4523E" fontFamily="var(--f-display)">С</text></g>
    </>
  );
}

// Туман войны: открыт круг вокруг каждого квеста, который уже не под печатью.
function Fog({ W, H, open }: { W: number; H: number; open: Point[] }) {
  return (
    <>
      <defs>
        <filter id="fogSoft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="38" /></filter>
        <filter id="fogNoise"><feTurbulence type="fractalNoise" baseFrequency=".012" numOctaves={3} seed={9} /><feColorMatrix values="0 0 0 0 .45  0 0 0 0 .38  0 0 0 0 .28  0 0 0 1.4 -.3" /></filter>
        <mask id="fogMask"><rect width={W} height={H} fill="#fff" /><g filter="url(#fogSoft)">{open.map((p, n) => <circle key={n} cx={p.x} cy={p.y} r={95} fill="#000" />)}</g></mask>
      </defs>
      <g mask="url(#fogMask)" clipPath="url(#landclip)">
        <rect width={W} height={H} fill="#8E7E62" opacity=".38" />
        <rect width={W} height={H} filter="url(#fogNoise)" opacity=".55" />
      </g>
    </>
  );
}

const OPENS: Record<string, string[]> = {};
for (const q of QUESTS) for (const d of q.deps) (OPENS[d] ??= []).push(q.id);
const KEYS = new Set(ZONE.boss.keys);

function Marker({ q, onHover }: { q: Quest; onHover: (id: string | null) => void }) {
  const { D, open } = useGame();
  const p = q.map!, st = D.status[q.id], s = D.qs[q.id];
  const halo = st === 'open' || st === 'prog' || st === 'ready';
  const n = doneCount(s);
  const gap = st === 'done' ? 19 : st === 'locked' ? 20 : 27;
  const top = p.label === 'top';
  const miss = D.reasons[q.id]?.missing ?? [], lvl = D.reasons[q.id]?.needLevel;
  const opens = (OPENS[q.id] ?? []).filter(id => D.status[id] === 'locked');
  const more = st === 'locked'
    ? [miss.length ? 'нужно: ' + miss.join(', ') : '', lvl ? 'ур. ' + lvl : ''].filter(Boolean).join(' · ')
    : st !== 'done' && opens.length ? 'откроет: ' + opens.join(', ') : '';
  const cls = 'mlabel' + (top ? ' up' : '') + (st === 'done' ? ' dn' : st === 'locked' ? ' lk' : '');
  return (
    <>
      <button type="button" className={`mk ${st}${halo ? ' halo' : ''}`} style={{ left: p.x, top: p.y }} aria-label={q.id + ' ' + q.title} onClick={() => open({ q: q.id })}
        onMouseEnter={() => onHover(q.id)} onMouseLeave={() => onHover(null)} onFocus={() => onHover(q.id)} onBlur={() => onHover(null)}>
        <span className="shield">{st === 'done' ? done(0) : st === 'open' ? '!' : '?'}</span>
      </button>
      <span className={cls} style={{ left: p.x, top: top ? p.y - gap : p.y + gap }}>
        {top && more && <small className="more">{more}</small>}
        <i className="mid">{q.id}</i>
        {q.title}
        {(st === 'prog' || st === 'ready') && <small>{st === 'ready' ? 'можно сдать' : 'цель · ' + n + '/' + q.tasks.length}</small>}
        {KEYS.has(q.id) && st !== 'done' && <small className="key">ключ перевала</small>}
        {!top && more && <small className="more">{more}</small>}
      </span>
    </>
  );
}

export function MapView() {
  const { D, open } = useGame();
  const M = ZONE.map!, W = M.size.w, H = M.size.h;
  const [box, k] = useFit(W);
  const [hover, setHover] = useState<string | null>(null);
  const ch = ZONE.chains[0], cs = D.chains[ch.id], CP = M.chest[ch.id], B = M.boss;
  const pos = (id: string) => QBY[id]?.map;
  // Дороги по зависимостям: пройденная — сплошная; непройденная видна только у метки под курсором; цепочка к сундуку — красная.
  const roads: React.ReactNode[] = [], route: React.ReactNode[] = [];
  for (const q of QUESTS) for (const d of q.deps) {
    const a = pos(d), b = q.map;
    if (!a || !b) continue;
    const key = d + '>' + q.id, ok = D.qs[d].done;
    if (ok && D.qs[q.id].done && a.x < CAMP_EDGE && b.x < CAMP_EDGE) continue;
    const lit = hover === d || hover === q.id;
    if (CHAIN_OF[q.id] && CHAIN_OF[q.id] === CHAIN_OF[d]) route.push(<g key={'r' + key}><path d={curve(a, b)} fill="none" stroke="var(--route)" strokeWidth={3.2} strokeLinecap="round" />{arrow(a, b, 'var(--route)')}</g>);
    const from = D.status[d], next = from === 'open' || from === 'prog' || from === 'ready';
    const col = lit ? '#B4523E' : ok ? '#6E5232' : next ? '#7A5A2E' : '#8E7450';
    roads.push(ok && !lit
      ? <g key={key}><path d={curve(a, b)} fill="none" stroke="#F1E2C0" strokeWidth={6} strokeLinecap="round" opacity=".6" /><path d={curve(a, b)} fill="none" stroke={col} strokeWidth={2.4} strokeLinecap="round" />{arrow(a, b, col)}</g>
      : <g key={key} opacity={lit || next ? 1 : 0.9}><path d={curve(a, b)} fill="none" stroke={col} strokeWidth={lit ? 3 : next ? 2.4 : 1.8} strokeDasharray={next || lit ? '6 6' : '3 6'} strokeLinecap="round" />{arrow(a, b, col)}</g>);
  }
  const keyRoad = pos(ZONE.boss.keys.at(-1)!);
  const revealed = QUESTS.filter(q => D.status[q.id] !== 'locked' && q.map).map(q => q.map!);
  const chestLbl = { locked: `осталось ${cs.total - cs.done} из ${cs.total} квестов`, ready: 'готов — открыть!', empty_pool: 'пул пуст', opened: 'вещь выпала', received: 'получен', swapped: 'обменян' }[cs.chest];
  const got = D.bossKeys.filter(k => k.ok).length;
  const prog = QUESTS.filter(q => !q.retro && (D.status[q.id] === 'prog' || D.status[q.id] === 'ready'));
  const avail = QUESTS.filter(q => D.status[q.id] === 'open');
  const row = (q: Quest, cls: string, meta: string) => (
    <button key={q.id} type="button" className={'zrow ' + cls} onClick={() => open({ q: q.id })}><span className="sh" /><span className="t">{q.title}</span><span className="m">{meta}</span></button>
  );
  return (
    <section className="view" role="tabpanel" id="view-map">
      <Banners />
      <div className="main">
        <h2 style={{ fontSize: 26, marginBottom: 12 }}>Зона I · {ZONE.title}</h2>
        <div className="map-box" ref={box} style={{ height: H * k }}><div className="map map-fit" style={{ width: W, height: H, transform: k < 1 ? `scale(${k})` : undefined }}>
          <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
            <Terrain W={W} />
            <Fog W={W} H={H} open={revealed} />
            {roads}
            {keyRoad && <g><path d={curve(keyRoad, B)} fill="none" stroke="#5A4128" strokeWidth={2} strokeDasharray="7 5" strokeLinecap="round" />{arrow(keyRoad, B, '#5A4128')}</g>}
            {route}
            <path d={curve(pos(ch.quests.at(-1)!)!, CP)} fill="none" stroke="var(--route)" strokeWidth={2.6} strokeDasharray="7 6" strokeLinecap="round" />
            {(M.regions ?? []).map(r => <text key={r.name} x={r.x} y={r.y} textAnchor="middle" className="region">{r.name.toUpperCase()}</text>)}
          </svg>
          <div className="legend cartouche"><span><i className="lg open" />можно взять</span><span><i className="lg prog" />цель, в работе</span><span><i className="lg locked" />под печатью</span><span><i className="lg done" />пройдено</span><span><i className="lg route" />путь к сундуку</span><em>Наведи на метку — подсветятся её дороги</em></div>
          {QUESTS.filter(q => q.map).map(q => <Marker key={q.id} q={q} onHover={setHover} />)}
          <button type="button" className={'chestmk' + (cs.chest === 'ready' ? ' ready' : '')} style={{ left: CP.x, top: CP.y }} aria-label={`Сундук цепочки ${ch.title}`} onClick={() => open({ chest: ch.id })}><span className="box" style={{ display: 'block' }} /></button>
          <span className="mlabel" style={{ left: CP.x, top: CP.y + 26 }}>{tierOf(ch).title} сундук{cs.chest !== 'locked' && <small>{chestLbl}</small>}</span>
          <button type="button" className={'bossmk' + (D.bossOpen ? ' open' : '')} style={{ left: B.x, top: B.y }} aria-label="Страж перевала" onClick={() => open({ boss: '1' })}>
            <svg width="46" height="46" viewBox="0 0 24 24" fill="none" stroke={D.bossOpen ? '#B9D6A4' : '#E9A08E'} strokeWidth={2} aria-hidden="true"><path d={D.bossOpen ? 'M6 12l4 4 8-9' : 'M7 7l10 10M17 7L7 17'} /></svg>
          </button>
          <div className="bosstext" style={{ left: B.x + 32, top: B.y - 34 }}>
            <span className="eyebrow" style={{ color: '#F0A28C' }}>Перевал</span>
            <span style={{ fontSize: 12.5, color: '#F1E2C0' }}>ключи {got} из {D.bossKeys.length}</span>
            <span className="bkeys">{D.bossKeys.map(k => <span key={k.id} className={'bkey' + (k.ok ? ' ok' : '')} title={QBY[k.id].title}>{k.ok ? '✓ ' : ''}{k.id}</span>)}</span>
            <span className="fogzone"><span className="arrow">→</span> <b>{ZONE2.title}</b> глава 2 · с ур. {ZONE2.min_level}{D.hero.level >= ZONE2.min_level ? ' ✓' : ''}</span>
          </div>
        </div></div>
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
          <div style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}><b style={{ fontFamily: 'var(--f-display)', fontSize: 15 }}>{tierOf(ch).title} сундук · {tierOf(ch).range}</b><span style={{ fontSize: 12.5, color: '#D9C293' }}>В конце цепочки «{ch.title}»: {ch.quests.map(id => QBY[id].title).join(' → ')}. Что внутри — узнаешь, когда откроешь.</span></div>
        </div>
      </aside>
    </section>
  );
}
