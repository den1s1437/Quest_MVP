// Тропа на карте: порядок остановок и раскладка змейкой под ширину экрана. Только оформление, без игровой логики.
// Порядок задаёт content/zones/zone-N.json → map.trail. Квест, которого там нет, не пропадает:
// побочный уходит на стоянки, остальные встают на тропу сразу после своих зависимостей (и до тех, кого открывают).
import type { Zone } from '@/engine/src/engine';

export type Stop = { kind: 'quest' | 'chest' | 'boss'; id: string; flag?: string };

export function trailStops(zone: Zone): { stops: Stop[]; side: string[] } {
  const t = zone.map?.trail ?? { stops: [...zone.quests.map(q => q.id), ...zone.chains.filter(ch => ch.chest).map(ch => 'chest:' + ch.id), 'boss'] };
  const ids = new Set(zone.quests.map(q => q.id));
  const order = t.stops.filter(id => id === 'boss' || id.startsWith('chest:') || ids.has(id));
  const side = (t.side ?? []).filter(id => ids.has(id));
  const placed = new Set([...order, ...side]);
  // недостающие — в порядке зависимостей, чтобы зависимость успела встать раньше
  const rest = zone.quests.filter(q => !placed.has(q.id));
  for (let guard = 0; rest.length && guard < 1000; guard++) {
    const k = rest.findIndex(q => q.deps.every(d => placed.has(d) || !ids.has(d)));
    const q = rest.splice(k < 0 ? 0 : k, 1)[0];
    placed.add(q.id);
    if (q.type === 'side') { side.push(q.id); continue; }
    const after = Math.max(-1, ...q.deps.map(d => order.indexOf(d)));
    const kids = zone.quests.filter(x => x.deps.includes(q.id)).map(x => order.indexOf(x.id)).filter(i => i >= 0);
    const bossAt = order.indexOf('boss');
    let at = after >= 0 ? after + 1 : bossAt >= 0 ? bossAt : order.length;
    if (kids.length) at = Math.min(at, Math.min(...kids));
    order.splice(at, 0, q.id);
  }
  const flags = t.flags ?? {};
  return {
    stops: order.map(id => ({ kind: id === 'boss' ? 'boss' : id.startsWith('chest:') ? 'chest' : 'quest', id: id.startsWith('chest:') ? id.slice(6) : id, flag: flags[id] })),
    side,
  };
}

export type Layout = {
  W: number; H: number; trailW: number; perRow: number; step: number;
  at: { x: number; y: number }[];          // координаты остановок тропы
  seg: string[];                            // дорога от остановки i к i+1
  side: { x: number; y: number }[];         // стоянки
  sideBox: { x: number; y: number; w: number; h: number } | null;
};

const PADX = 96, ROW = 168, TOP = 92, BOTTOM = 112, MINSTEP = 180, SIDEW = 170;

// Змейка: ряд слева направо, разворот, ряд справа налево. Сколько остановок в ряду — по ширине (от 2 до 5).
export function layout(width: number, nStops: number, nSide: number): Layout {
  const wide = width >= 760 && nSide > 0;
  const trailW = wide ? width - SIDEW : width;
  const perRow = Math.max(2, Math.min(5, Math.floor((trailW - 2 * PADX) / MINSTEP) + 1));
  const step = (trailW - 2 * PADX) / (perRow - 1);
  const rows = Math.max(1, Math.ceil(nStops / perRow));
  const at = Array.from({ length: nStops }, (_, i) => {
    const r = Math.floor(i / perRow), c = i % perRow;
    return { x: PADX + (r % 2 ? perRow - 1 - c : c) * step, y: TOP + r * ROW };
  });
  const seg = at.slice(0, -1).map((a, i) => {
    const b = at[i + 1];
    if (a.y === b.y) return `M${a.x} ${a.y}L${b.x} ${b.y}`;
    const k = a.x > trailW / 2 ? 1 : -1, o = PADX * 1.15;
    return `M${a.x} ${a.y}C${a.x + k * o} ${a.y} ${b.x + k * o} ${b.y} ${b.x} ${b.y}`;
  });
  let H = TOP + (rows - 1) * ROW + BOTTOM;
  let side: Layout['side'] = [], sideBox: Layout['sideBox'] = null;
  if (nSide) {
    if (wide) {
      const gap = Math.min(150, Math.max(120, (H - 70) / nSide));
      side = Array.from({ length: nSide }, (_, i) => ({ x: trailW + SIDEW / 2 - 8, y: 86 + i * gap }));
      H = Math.max(H, 86 + (nSide - 1) * gap + BOTTOM);
      sideBox = { x: trailW - 4, y: 24, w: SIDEW - 20, h: H - 48 };
    } else {
      const per = Math.max(2, Math.floor((width - 40) / 150)), sw = (width - 40) / per, top = H + 40;
      side = Array.from({ length: nSide }, (_, i) => ({ x: 20 + sw * (i % per) + sw / 2, y: top + 30 + Math.floor(i / per) * 130 }));
      sideBox = { x: 12, y: H, w: width - 24, h: Math.ceil(nSide / per) * 130 + 30 };
      H = top + Math.ceil(nSide / per) * 130 + 10;
    }
  }
  return { W: width, H, trailW, perRow, step, at, seg, side, sideBox };
}
