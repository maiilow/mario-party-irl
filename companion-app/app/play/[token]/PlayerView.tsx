'use client'

import { useState, useEffect, useRef } from 'react'
import { supabase } from '@/lib/supabase'

type Player = {
  id: string
  name: string
  character: string
  colour: string
  coins: number
  stars: number
  token: string
}

type InventoryItem = {
  id: string
  item_id: string
  name: string
  effect: string
}

type PendingAttack = {
  id: string
  attacker_id: string
  item_id: string
  amount: number | null
}

type Tab = 'home' | 'scan' | 'items' | 'leaderboard'

const TARGETED = ['shell', 'boo_bell', 'warp_card']

function useCountUp(value: number, duration = 500) {
  const [display, setDisplay] = useState(value)
  const prev = useRef(value)
  useEffect(() => {
    const from = prev.current
    const to = value
    prev.current = value
    if (from === to) return
    const start = performance.now()
    let frame: number
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - t, 3)
      setDisplay(Math.round(from + (to - from) * eased))
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value, duration])
  return display
}

export default function PlayerView({
  initialPlayer,
  initialInventory,
  initialAllPlayers,
  allMinigames,
}: {
  initialPlayer: Player
  initialInventory: InventoryItem[]
  initialAllPlayers: Player[]
  allMinigames: { id: number; name: string }[]
  currentRound: number
}) {
  const [player, setPlayer] = useState(initialPlayer)
  const [inventory, setInventory] = useState(initialInventory)
  const [allPlayers, setAllPlayers] = useState(initialAllPlayers)
  const [tab, setTab] = useState<Tab>('home')
  const [pendingAttack, setPendingAttack] = useState<PendingAttack | null>(null)
  const [teamAssignment, setTeamAssignment] = useState<{ teams: string[][]; gameName: string } | null>(null)
  const [targetModal, setTargetModal] = useState<{ inventoryId: string; itemId: string } | null>(null)
  const [booAmount, setBooAmount] = useState(1)
  const [loading, setLoading] = useState(false)

  const coins = useCountUp(player.coins)

  useEffect(() => {
    const playerCh = supabase
      .channel(`player-${player.id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'players', filter: `id=eq.${player.id}` },
        (p) => setPlayer(prev => ({ ...prev, coins: (p.new as any).coins, stars: (p.new as any).stars })))
      .subscribe()

    const invCh = supabase
      .channel(`inv-${player.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'inventory', filter: `player_id=eq.${player.id}` },
        async () => {
          const res = await fetch(`/api/inventory/${player.id}`)
          setInventory(await res.json())
        })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'inventory' },
        (p) => setInventory(prev => prev.filter(i => i.id !== (p.old as any).id)))
      .subscribe()

    const attackCh = supabase
      .channel(`attacks-${player.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'pending_attacks', filter: `defender_id=eq.${player.id}` },
        (p) => setPendingAttack(p.new as PendingAttack))
      .subscribe()

    const mgCh = supabase
      .channel('minigame-rounds')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'minigame_rounds' },
        (p) => {
          const data = p.new as any
          if (data.teams) {
            const gameName = allMinigames.find(m => m.id === data.minigame_id)?.name ?? ''
            setTeamAssignment({ teams: data.teams, gameName })
          }
        })
      .subscribe()

    const lbCh = supabase
      .channel('leaderboard')
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'players' },
        (p) => setAllPlayers(prev =>
          prev.map(pl => pl.id === (p.new as any).id ? { ...pl, coins: (p.new as any).coins, stars: (p.new as any).stars } : pl)
            .sort((a, b) => b.stars - a.stars || b.coins - a.coins)))
      .subscribe()

    return () => {
      supabase.removeChannel(playerCh)
      supabase.removeChannel(invCh)
      supabase.removeChannel(attackCh)
      supabase.removeChannel(mgCh)
      supabase.removeChannel(lbCh)
    }
  }, [player.id, allMinigames])

  async function useItem(item: InventoryItem) {
    if (TARGETED.includes(item.item_id)) {
      setTargetModal({ inventoryId: item.id, itemId: item.item_id })
      return
    }
    setLoading(true)
    await fetch('/api/use-item', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: player.token, inventoryId: item.id }),
    })
    setLoading(false)
  }

  async function useWithTarget(targetId: string) {
    if (!targetModal) return
    setLoading(true)
    await fetch('/api/use-item', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: player.token,
        inventoryId: targetModal.inventoryId,
        targetPlayerId: targetId,
        ...(targetModal.itemId === 'boo_bell' ? { amount: booAmount } : {}),
      }),
    })
    setTargetModal(null)
    setLoading(false)
  }

  async function resolveAttack(action: 'block' | 'allow') {
    if (!pendingAttack) return
    await fetch('/api/resolve-attack', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: player.token, attackId: pendingAttack.id, action }),
    })
    setPendingAttack(null)
  }

  const attackerName = pendingAttack
    ? (allPlayers.find(p => p.id === pendingAttack.attacker_id)?.name ?? 'Someone')
    : ''

  return (
    <div className="min-h-screen pb-24 text-ink">

      {/* Header */}
      <header className="bg-tan px-4 pt-5 pb-5 rounded-b-3xl shadow-lg">
        <div className="mp-card bg-cream max-w-md mx-auto flex items-center justify-center gap-2 py-3 rounded-full">
          <span className="w-2.5 h-2.5 rounded-full bg-forest" />
          <span className="text-xl font-bold text-ink tracking-tight">Mario Party</span>
          <span className="w-2.5 h-2.5 rounded-full bg-sauce" />
        </div>
      </header>

      {/* Attack popup */}
      {pendingAttack && (
        <div className="fixed inset-0 bg-ink/50 flex items-center justify-center z-50 p-4">
          <div className="mp-card mp-pop bg-cream p-6 w-full max-w-sm text-center">
            <div className="w-16 h-16 rounded-full bg-sauce flex items-center justify-center text-4xl mx-auto mb-3">🛡️</div>
            <h2 className="text-2xl font-bold mb-2">Incoming attack!</h2>
            <p className="text-ink/75 mb-6 font-medium">
              {attackerName} used{' '}
              <span className="font-bold text-ink">
                {pendingAttack.item_id === 'shell' ? 'Shell (−5 coins)' : `Boo Bell (−${pendingAttack.amount} coins)`}
              </span>{' '}
              on you. Block it?
            </p>
            <div className="flex gap-3">
              <button onClick={() => resolveAttack('block')}
                className="mp-pill flex-1 bg-forest text-ink py-3 text-lg">
                🛡️ Block
              </button>
              <button onClick={() => resolveAttack('allow')}
                className="mp-pill flex-1 bg-dream text-ink py-3 text-lg">
                Allow
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Team assignment popup */}
      {teamAssignment && (
        <div className="fixed inset-0 bg-ink/50 flex items-center justify-center z-50 p-4">
          <div className="mp-card mp-pop bg-cream p-6 w-full max-w-sm">
            <h2 className="text-2xl font-bold mb-1 text-center">🎮 Minigame!</h2>
            <p className="text-center text-ink/60 text-sm mb-4 font-medium">{teamAssignment.gameName}</p>
            {teamAssignment.teams.map((team, i) => {
              const mine = team.includes(player.id)
              return (
                <div key={i} className={`rounded-2xl p-3 mb-2 ${mine ? 'bg-sauce text-ink' : 'bg-sand/40 text-ink'}`}>
                  <div className="text-xs font-bold mb-1 uppercase tracking-wide opacity-80">
                    {mine ? '👉 Your team' : `Team ${i + 1}`}
                  </div>
                  <div className="text-sm font-medium">
                    {team.map(id => allPlayers.find(p => p.id === id)?.name ?? '?').join(' · ')}
                  </div>
                </div>
              )
            })}
            <button onClick={() => setTeamAssignment(null)}
              className="mp-pill w-full bg-forest text-ink py-3 mt-3">
              Got it!
            </button>
          </div>
        </div>
      )}

      {/* Target modal */}
      {targetModal && (
        <div className="fixed inset-0 bg-ink/50 flex items-center justify-center z-50 p-4">
          <div className="mp-card mp-pop bg-cream p-6 w-full max-w-sm">
            <h2 className="text-2xl font-bold mb-4">Pick a target</h2>
            {targetModal.itemId === 'boo_bell' && (
              <div className="mb-4 bg-sand/40 rounded-2xl p-3">
                <div className="flex justify-between text-sm text-ink/70 mb-2 font-medium">
                  <span>Coins to steal</span>
                  <span className="font-bold text-ink text-lg">{booAmount}</span>
                </div>
                <input type="range" min={1} max={8} value={booAmount}
                  onChange={e => setBooAmount(Number(e.target.value))}
                  className="w-full accent-forest" />
              </div>
            )}
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {allPlayers.filter(p => p.id !== player.id).map(p => (
                <button key={p.id} onClick={() => useWithTarget(p.id)} disabled={loading}
                  className="mp-pill w-full flex items-center gap-3 bg-sand/40 text-ink disabled:opacity-50 p-2.5 text-left">
                  <div className="w-10 h-10 rounded-full flex items-center justify-center font-bold shrink-0 text-white ring-2 ring-white"
                    style={{ backgroundColor: p.colour }}>
                    {p.character[0]}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-bold">{p.name}</div>
                    <div className="text-xs text-ink/60">{p.coins}🪙 · {p.stars}⭐</div>
                  </div>
                </button>
              ))}
            </div>
            <button onClick={() => setTargetModal(null)}
              className="mp-pill w-full bg-dream text-ink py-3 mt-3">
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Tab content */}
      <div className="p-4 max-w-md mx-auto">
        {tab === 'home' && (
          <div className="space-y-4">
            <div className="flex flex-col items-center pt-4 pb-2">
              <div
                className="w-28 h-28 rounded-full flex items-center justify-center text-6xl font-bold mb-3 text-white ring-4 ring-cream shadow-lg"
                style={{ backgroundColor: player.colour }}
              >
                {player.character[0]}
              </div>
              <div className="text-3xl font-bold">{player.name}</div>
              <div className="text-sm text-ink/60 mt-1 font-medium">{player.character}</div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="mp-card bg-cream p-5 text-center text-ink">
                <div className="text-5xl font-bold tabular-nums">{coins}</div>
                <div className="text-sm mt-1 font-bold text-tan"><span className="mp-coin">🪙</span> Coins</div>
              </div>
              <div className="mp-card bg-cream p-5 text-center text-ink">
                <div className="text-5xl font-bold tabular-nums">{player.stars}</div>
                <div className="text-sm mt-1 font-bold text-ink"><span className="mp-star">⭐</span> Stars</div>
              </div>
            </div>
          </div>
        )}

        {tab === 'scan' && (
          <div className="flex flex-col items-center justify-center pt-24 text-center space-y-4">
            <div className="text-7xl">📷</div>
            <h2 className="text-2xl font-bold">QR Scanner</h2>
            <p className="text-ink/50 font-medium">Coming in step 6!</p>
          </div>
        )}

        {tab === 'items' && (
          <div className="pt-2">
            <h2 className="text-2xl font-bold mb-4">Items ({inventory.length}/3)</h2>
            {inventory.length === 0 ? (
              <div className="text-center pt-16 text-ink/50">
                <div className="text-6xl mb-3">🎒</div>
                <p className="font-medium">No items yet</p>
              </div>
            ) : (
              <div className="space-y-3">
                {inventory.map(item => (
                  <div key={item.id} className="mp-card bg-cream p-4 flex items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="font-bold text-lg">{item.name}</div>
                      <div className="text-sm text-ink/60 mt-0.5 font-medium">{item.effect}</div>
                    </div>
                    {item.item_id === 'super_shield' ? (
                      <span className="text-xs text-ink shrink-0 bg-sauce rounded-full px-3 py-2 font-bold">AUTO 🛡️</span>
                    ) : (
                      <button onClick={() => useItem(item)} disabled={loading}
                        className="mp-pill bg-forest text-ink disabled:opacity-50 px-6 py-2.5 shrink-0">
                        Use
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'leaderboard' && (
          <div className="pt-2">
            <h2 className="text-2xl font-bold mb-4">Leaderboard</h2>
            <div className="space-y-2">
              {allPlayers.map((p, i) => (
                <div key={p.id}
                  className={`mp-card flex items-center gap-3 p-3 ${p.id === player.id ? 'bg-sauce text-ink' : 'bg-cream text-ink'}`}>
                  <div className="w-8 text-center font-bold text-lg">
                    {i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1}
                  </div>
                  <div className="w-10 h-10 rounded-full flex items-center justify-center font-bold shrink-0 text-white ring-2 ring-white"
                    style={{ backgroundColor: p.colour }}>
                    {p.character[0]}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-bold truncate">{p.name}</div>
                    <div className="text-xs opacity-60 font-medium">{p.character}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-bold">{p.stars}⭐</div>
                    <div className="text-xs opacity-60">{p.coins}🪙</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Bottom nav */}
      <nav className="fixed bottom-0 left-0 right-0 max-w-md mx-auto px-3 pb-3">
        <div className="mp-card bg-cream flex rounded-full p-1.5">
          {([
            { id: 'home' as Tab, label: 'Home', icon: '🏠' },
            { id: 'scan' as Tab, label: 'Scan', icon: '📷' },
            { id: 'items' as Tab, label: 'Items', icon: '🎒' },
            { id: 'leaderboard' as Tab, label: 'Board', icon: '🏆' },
          ]).map(t => (
            <button key={t.id} onClick={() => setTab(t.id)}
              className={`flex-1 flex flex-col items-center py-2 gap-0.5 text-xs font-bold rounded-full transition-all ${tab === t.id ? 'bg-sauce text-ink' : 'text-ink/45'}`}>
              <span className="text-xl">{t.icon}</span>
              {t.label}
            </button>
          ))}
        </div>
      </nav>
    </div>
  )
}
