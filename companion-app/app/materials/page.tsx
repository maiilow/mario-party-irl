'use client';
// /materials: everything the host has to prepare or buy, gathered from the
// materials and tasks in game.config.ts. Ticks are kept on this device only.
import { useEffect, useState } from 'react';
import { BOWSER_CHALLENGES, MINIGAMES, PARTY_MATERIALS, PARTY_TASKS, VS_BATTLES, type Material } from '@/lib/game.config';

const TICKS_KEY = 'rtm-materials-ticks';

type Source = { name: string; format?: string; materials: readonly Material[]; tasks: readonly string[] };

const SOURCES: Source[] = [
  { name: 'The whole evening', materials: PARTY_MATERIALS, tasks: PARTY_TASKS },
  ...MINIGAMES.map(g => ({ name: g.name, format: g.format, materials: g.materials, tasks: g.tasks })),
  ...VS_BATTLES.map(b => ({ name: `VS: ${b.name}`, materials: b.materials, tasks: b.tasks })),
  ...BOWSER_CHALLENGES.map(c => ({ name: `Bowser's Challenge: ${c.name}`, materials: c.materials, tasks: [] })),
];

// One line per item, with every game that needs it.
const SHOPPING = (() => {
  const byItem = new Map<string, Array<{ source: string; amount: string; check?: boolean }>>();
  for (const s of SOURCES) {
    for (const m of s.materials) {
      if (!byItem.has(m.item)) byItem.set(m.item, []);
      byItem.get(m.item)!.push({ source: s.name, amount: m.amount, check: m.check });
    }
  }
  return [...byItem.entries()].map(([item, uses]) => ({ item, uses }));
})();

const TASKS = SOURCES.flatMap(s => s.tasks.map(t => ({ source: s.name, task: t })));

function Tick({ id, ticks, toggle, children }: {
  id: string; ticks: Record<string, boolean>; toggle: (id: string) => void; children: React.ReactNode;
}) {
  const done = !!ticks[id];
  return (
    <button onClick={() => toggle(id)} className="w-full flex items-start gap-3 text-left py-2.5 border-b border-white/10 last:border-0">
      <span className="mt-0.5 w-5 h-5 shrink-0 rounded-md flex items-center justify-center text-xs font-black"
        style={{ background: done ? '#d4a93e' : 'transparent', outline: '2px solid #d4a93e', color: '#1b2745' }}>
        {done ? '✓' : ''}
      </span>
      <span className="min-w-0" style={{ opacity: done ? 0.4 : 1, textDecoration: done ? 'line-through' : 'none' }}>{children}</span>
    </button>
  );
}

function CheckBadge() {
  return <span className="ml-1 px-1.5 py-0.5 rounded text-[10px] font-black uppercase align-middle" style={{ background: '#e05252' }}>check</span>;
}

export default function MaterialsPage() {
  const [ticks, setTicks] = useState<Record<string, boolean>>({});

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read once after mount
      setTicks(JSON.parse(localStorage.getItem(TICKS_KEY) ?? '{}'));
    } catch { /* nothing saved */ }
  }, []);

  function toggle(id: string) {
    setTicks(prev => {
      const next = { ...prev, [id]: !prev[id] };
      localStorage.setItem(TICKS_KEY, JSON.stringify(next));
      return next;
    });
  }

  return (
    <div className="min-h-screen" style={{ background: '#1b2745' }}>
      <div className="w-full max-w-2xl mx-auto px-5 pt-8 pb-16">
        <h1 className="text-3xl font-black" style={{ color: '#d4a93e' }}>What to prepare</h1>
        <p className="font-bold text-white/60 mt-1">
          Every minigame can be drawn, so this covers all {MINIGAMES.length} plus the VS battles and Bowser’s Challenges. Amounts are for 10 players.
          Ticks are saved on this device.
        </p>

        <h2 className="text-xl font-black mt-8 mb-2">To do before the party</h2>
        <div className="cc-card px-4 py-1">
          {TASKS.map(t => (
            <Tick key={`task:${t.task}`} id={`task:${t.task}`} ticks={ticks} toggle={toggle}>
              <div className="font-bold">{t.task}</div>
              <div className="text-xs font-bold text-white/50">{t.source}</div>
            </Tick>
          ))}
        </div>

        <h2 className="text-xl font-black mt-8 mb-2">Shopping and gathering list</h2>
        <div className="cc-card px-4 py-1">
          {SHOPPING.map(({ item, uses }) => (
            <Tick key={`item:${item}`} id={`item:${item}`} ticks={ticks} toggle={toggle}>
              <div className="font-black">{item}</div>
              {uses.map(u => (
                <div key={u.source} className="text-xs font-bold text-white/60">
                  {u.source}: {u.amount}{u.check && <CheckBadge />}
                </div>
              ))}
            </Tick>
          ))}
        </div>

        <h2 className="text-xl font-black mt-8 mb-2">By game</h2>
        <div className="flex flex-col gap-2">
          {SOURCES.map(s => (
            <div key={s.name} className="cc-card px-4 py-3">
              <div className="font-black">{s.name}{s.format && <span className="text-white/50 font-bold"> · {s.format}</span>}</div>
              {s.materials.length === 0 && s.tasks.length === 0
                ? <div className="text-sm font-bold text-white/50">Nothing to prepare</div>
                : (
                  <ul className="text-sm font-bold text-white/75 mt-1 list-disc pl-5">
                    {s.materials.map(m => <li key={m.item}>{m.item}: {m.amount}{m.check && <CheckBadge />}</li>)}
                    {s.tasks.map(t => <li key={t}>To do: {t}</li>)}
                  </ul>
                )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
