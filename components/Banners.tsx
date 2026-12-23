'use client';
// Баннеры над доской и картой: сундук готов, вещь выпала, пул пуст, испытание, страж пропускает.
import { C } from '@/lib/content';
import { useGame } from './GameProvider';

export function Banners() {
  const { D, open } = useGame();
  return (
    <>
      {Object.entries(D.chains).map(([id, c]) => {
        const what = c.streak ? `${c.title}: три дня подряд` : `Цепочка «${c.title}» пройдена`;
        if (c.chest === 'ready') return <div key={id} className="banner"><p><b>Сундук готов.</b> {what}.</p><button className="btn small" type="button" onClick={() => open({ chest: id })}>Открыть сундук</button></div>;
        if (c.chest === 'opened') return <div key={id} className="banner"><p><b>Из сундука выпало:</b> {C.pool.find(p => p.id === c.rec!.item)?.title}. 7 дней, чтобы купить.</p><button className="btn small" type="button" onClick={() => open({ chest: id })}>Открыть</button></div>;
        if (c.chest === 'empty_pool') return <div key={id} className="banner"><p>{what}, но в пуле меньше 3 вещей. Пополни список желаний.</p></div>;
        return null;
      })}
      {D.hero.blocked && <div className="banner alarm"><p><b>Испытание уровня {D.hero.level + 1}.</b> Опыта хватает. Чтобы подняться, сдай квест с тренировкой или боем.</p></div>}
      {D.bossOpen && <div className="banner"><p><b>Страж пропускает.</b> Ворота в главу 2 открыты: скопируй статус во вкладке «Персонаж» и пришли Claude.</p></div>}
    </>
  );
}
