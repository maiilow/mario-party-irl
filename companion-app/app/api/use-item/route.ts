import { NextResponse } from 'next/server'
import sql from '@/lib/db'

export async function POST(req: Request) {
  const { token, inventoryId, targetPlayerId, amount } = await req.json()

  const [inv] = await sql`
    SELECT i.id, i.item_id, i.player_id
    FROM inventory i
    JOIN players p ON p.id = i.player_id
    WHERE i.id = ${inventoryId} AND p.token = ${token}
  `
  if (!inv) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const { item_id, player_id } = inv

  if ((item_id === 'shell' || item_id === 'boo_bell') && targetPlayerId) {
    const [shield] = await sql`
      SELECT id FROM inventory WHERE player_id = ${targetPlayerId} AND item_id = 'super_shield' LIMIT 1
    `
    await sql`DELETE FROM inventory WHERE id = ${inventoryId}`

    if (shield) {
      const amt = item_id === 'boo_bell' ? (amount ?? 1) : null
      await sql`
        INSERT INTO pending_attacks (attacker_id, defender_id, item_id, amount)
        VALUES (${player_id}, ${targetPlayerId}, ${item_id}, ${amt})
      `
    } else if (item_id === 'shell') {
      await sql`UPDATE players SET coins = GREATEST(0, coins - 5) WHERE id = ${targetPlayerId}`
    } else {
      const steal = Math.min(amount ?? 1, 8)
      await sql.begin(async (tx) => {
        const [target] = await tx`SELECT coins FROM players WHERE id = ${targetPlayerId}`
        const actual = Math.min(steal, target.coins)
        await tx`UPDATE players SET coins = coins - ${actual} WHERE id = ${targetPlayerId}`
        await tx`UPDATE players SET coins = coins + ${actual} WHERE id = ${player_id}`
      })
    }
  } else {
    await sql`DELETE FROM inventory WHERE id = ${inventoryId}`
  }

  return NextResponse.json({ ok: true })
}
