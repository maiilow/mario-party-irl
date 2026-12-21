import { NextResponse } from 'next/server'
import sql from '@/lib/db'

export async function POST(req: Request) {
  const { token, attackId, action } = await req.json()

  const [attack] = await sql`
    SELECT pa.*
    FROM pending_attacks pa
    JOIN players p ON p.id = pa.defender_id
    WHERE pa.id = ${attackId} AND p.token = ${token} AND pa.resolution IS NULL
  `
  if (!attack) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  if (action === 'block') {
    await sql`
      DELETE FROM inventory WHERE id = (
        SELECT id FROM inventory
        WHERE player_id = ${attack.defender_id} AND item_id = 'super_shield'
        ORDER BY created_at LIMIT 1
      )
    `
    await sql`UPDATE pending_attacks SET resolution = 'blocked', resolved_at = NOW() WHERE id = ${attackId}`
  } else {
    if (attack.item_id === 'shell') {
      await sql`UPDATE players SET coins = GREATEST(0, coins - 5) WHERE id = ${attack.defender_id}`
    } else if (attack.item_id === 'boo_bell') {
      await sql.begin(async (tx) => {
        await tx`UPDATE players SET coins = GREATEST(0, coins - ${attack.amount}) WHERE id = ${attack.defender_id}`
        await tx`UPDATE players SET coins = coins + ${attack.amount} WHERE id = ${attack.attacker_id}`
      })
    }
    await sql`UPDATE pending_attacks SET resolution = 'applied', resolved_at = NOW() WHERE id = ${attackId}`
  }

  return NextResponse.json({ ok: true })
}
