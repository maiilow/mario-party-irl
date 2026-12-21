import sql from '@/lib/db'

export async function GET(_: Request, { params }: { params: Promise<{ playerId: string }> }) {
  const { playerId } = await params
  const inventory = await sql`
    SELECT i.id, i.item_id, it.name, it.effect
    FROM inventory i
    JOIN items it ON it.id = i.item_id
    WHERE i.player_id = ${playerId}
    ORDER BY i.created_at
  `
  return Response.json(inventory)
}
