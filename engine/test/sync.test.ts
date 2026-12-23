// Синхронизация игры с работой: трофеи (сделанное задним числом), ориентиры недели с бонусом и колода «Нет сил».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { derive, canApply, resolveIntent, parseIntent, validate, localDay, dayOf, CARD } from '../src/engine.ts';
import type { GameEvent, Content } from '../src/engine.ts';
import { loadContent } from '../node/load.ts';

const c = loadContent();
const D = (ev: GameEvent[], content: Content = c) => derive(ev, content);
const card = (id: string, at: string): GameEvent => ({ t: 'quest_submitted', q: CARD + id, note: '', at });
// 18:00 по поясу игрока (UTC+5) в нужный день декабря 2026
const day = (d: number) => `2026-12-${String(d).padStart(2, '0')}T13:00:00Z`;
const dr = c.rules.deck!;

test('трофей: задачи отмечены, сдаётся сразу, слот не занимает', () => {
  const s = D([]);
  assert.equal(s.status['Р.4'], 'ready');
  assert.deepEqual(s.prog, []);
  assert.equal(s.tasksDone, 0, 'несданный трофей не считается сделанными задачами');
  assert.equal(canApply({ t: 'quest_taken', q: 'Р.4' }, s, c), 'Трофей сдаётся сразу, без журнала');
  assert.equal(canApply({ t: 'task_set', q: 'Р.4', task: 'Р.4-a', v: false }, s, c), 'Трофей сдаётся сразу, без журнала');
  assert.equal(canApply({ t: 'quest_dropped', q: 'Р.4' }, s, c), 'Трофей сдаётся сразу, без журнала');
  assert.equal(canApply({ t: 'quest_submitted', q: 'Р.4', note: '' }, s, c), 'Нужна заметка о том, что сделано');
  const s2 = D([{ t: 'quest_submitted', q: 'Р.4', note: 'ключи пришли 18.12' }]);
  assert.deepEqual([s2.status['Р.4'], s2.hero.xp, s2.gold, s2.prog.length, s2.tasksDone], ['done', 60, 15, 0, 2]);
});

test('трофей сдаётся при занятых слотах и возвращается без слота', () => {
  const ev: GameEvent[] = [{ t: 'quest_taken', q: 'П.3' }, { t: 'quest_taken', q: '1.9' }, { t: 'quest_submitted', q: 'Р.3', note: 'x' }];
  const s = D(ev);
  assert.equal(s.qs['Р.3'].done, true);
  assert.equal(canApply({ t: 'quest_reopened', q: 'Р.3' }, s, c), null);
  const s2 = D([...ev, { t: 'quest_reopened', q: 'Р.3' }]);
  assert.deepEqual([s2.status['Р.3'], s2.prog.length, s2.hero.xp], ['ready', 2, 0]);
});

test('ориентир недели: бонус, только если сдан до конца срока по поясу игрока', () => {
  const go = (at: string) => D([
    { t: 'quest_taken', q: 'О.2' },
    { t: 'task_set', q: 'О.2', task: 'О.2-a', v: true },
    { t: 'task_set', q: 'О.2', task: 'О.2-b', v: true },
    { t: 'quest_submitted', q: 'О.2', note: 'x', at },
  ]);
  const bonus = c.rules.week_bonus_gold!;
  assert.equal(go('2026-12-29T18:30:00Z').bonusGold, bonus, '23:30 29.12 по Кызылорде — в срок');
  assert.equal(go('2026-12-29T19:30:00Z').bonusGold, 0, '00:30 30.12 по Кызылорде — опоздал');
  assert.equal(go('2026-12-29T18:30:00Z').gold, go('2026-12-29T19:30:00Z').gold + bonus);
  assert.equal(localDay('2026-12-29T19:30:00Z', c.rules), dayOf('2026-12-30'));
});

test('карточка «Нет сил»: опыт и золото сразу, второй раз нельзя', () => {
  const r = resolveIntent({ t: 'card_done', card: 'К.1', note: ' написал ' }, D([]), c);
  assert.deepEqual(r.event, { t: 'quest_submitted', q: CARD + 'К.1', note: 'написал' }, 'хранится как quest_submitted: базу менять не нужно');
  const s = D([card('К.1', day(24))]);
  assert.deepEqual([s.hero.xp, s.gold, s.deck.done['К.1'].at, s.deck.available.includes('К.1')], [dr.xp, dr.gold, day(24), false]);
  assert.equal(resolveIntent({ t: 'card_done', card: 'К.1' }, s, c).error, 'Эта карточка уже сделана');
  assert.equal(resolveIntent({ t: 'card_done', card: 'нет' }, s, c).error, 'Нет такой карточки');
  const retired: Content = structuredClone(c);
  retired.deck!.find(k => k.id === 'К.2')!.retired = true;
  assert.equal(resolveIntent({ t: 'card_done', card: 'К.2' }, D([], retired), retired).error, 'Карточка ушла из колоды');
  assert.deepEqual(parseIntent({ t: 'card_done', card: 'К.3', note: 'x', gold: 999 }), { t: 'card_done', card: 'К.3', note: 'x' });
});

test('карточка из старой колоды сохраняет опыт, пока лежит в файле с retired', () => {
  const retired: Content = structuredClone(c);
  retired.deck!.find(k => k.id === 'К.1')!.retired = true;
  assert.equal(D([card('К.1', day(24))], retired).hero.xp, dr.xp);
});

test('серия: 3 дня подряд → малый сундук, дальше не чаще раза в 14 дней', () => {
  // два раза в один день — это один день серии
  let s = D([card('К.1', day(24)), card('К.2', '2026-12-24T15:00:00Z'), card('К.3', day(25))]);
  assert.deepEqual([s.deck.run, s.deck.chests], [2, []]);
  s = D([card('К.1', day(24)), card('К.3', day(25)), card('К.4', day(26))]);
  assert.deepEqual(s.deck.chests, ['streak-1']);
  assert.equal(s.chains['streak-1'].chest, 'ready');
  assert.equal(s.chains['streak-1'].tier, dr.chest_tier);
  // пропуск дня обнуляет серию
  s = D([card('К.1', day(24)), card('К.3', day(25)), card('К.4', day(27))]);
  assert.deepEqual([s.deck.run, s.deck.chests], [1, []]);
  // вторая серия внутри 14 дней сундука не даёт, после — даёт
  const ev = ['К.1', 'К.2', 'К.3', 'К.4', 'К.5', 'К.6'].map((id, n) => card(id, day(24 + n)));
  s = D(ev);
  assert.deepEqual(s.deck.chests, ['streak-1']);
  const later = D([...ev.slice(0, 3), card('К.4', '2027-01-07T13:00:00Z'), card('К.5', '2027-01-08T13:00:00Z'), card('К.6', '2027-01-09T13:00:00Z')]);
  assert.deepEqual(later.deck.chests, ['streak-1', 'streak-2']);
});

test('сундук серии открывается тем же путём, что и сундук цепочки', () => {
  const ev = [card('К.1', day(24)), card('К.3', day(25)), card('К.4', day(26))];
  const s = D(ev);
  const r = resolveIntent({ t: 'chest_opened', chain: 'streak-1' }, s, c, () => 0);
  const item = c.pool.find(p => p.id === (r.event as { item: string }).item)!;
  assert.equal(item.tier, dr.chest_tier);
  const s2 = D([...ev, r.event!]);
  assert.equal(s2.chains['streak-1'].chest, 'opened');
  assert.equal(s2.pool.length, c.pool.length - 1);
  assert.equal(resolveIntent({ t: 'chest_opened', chain: 'streak-2' }, s2, c).error, 'Сундук не готов');
});

test('проверка контента ловит битую колоду и трофей с зависимостями', () => {
  const bad: Content = structuredClone(c);
  bad.deck!.push({ id: 'К.1', text: '', minutes: 0 });
  bad.zone.quests.find(q => q.id === 'Р.1')!.deps = ['1.1'];
  bad.zone.quests.find(q => q.id === 'О.1')!.until = '29.12';
  const msgs = validate(bad).filter(i => i.level === 'error').map(i => i.where + ': ' + i.msg).join('\n');
  assert.match(msgs, /карточка К.1: id повторяется/);
  assert.match(msgs, /нет текста/);
  assert.match(msgs, /Р.1: трофей без зависимостей/);
  assert.match(msgs, /О.1: срок ориентира/);
});
