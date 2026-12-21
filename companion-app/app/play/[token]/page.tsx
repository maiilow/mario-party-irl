export const instant = false

import { notFound } from 'next/navigation'
import sql from '@/lib/db'
import PlayerView from './PlayerView'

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

export default async function PlayerPage({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  const { token } = await params

  const players = await sql<Player[]>`
    SELECT id, name, character, colour, coins, stars, token
    FROM players WHERE token = ${token}
  `
  if (!players.length) notFound()
  const player = players[0]

  const [inventory, allPlayers, minigames, gameStateRows] = await Promise.all([
    sql<InventoryItem[]>`
      SELECT i.id, i.item_id, it.name, it.effect
      FROM inventory i
      JOIN items it ON it.id = i.item_id
      WHERE i.player_id = ${player.id}
      ORDER BY i.created_at
    `,
    sql<Player[]>`
      SELECT id, name, character, colour, coins, stars
      FROM players ORDER BY stars DESC, coins DESC
    `,
    sql<{ id: number; name: string }[]>`SELECT id, name FROM minigames`,
    sql`SELECT current_round FROM game_state WHERE id = 1`,
  ])

  return (
    <PlayerView
      initialPlayer={player}
      initialInventory={inventory}
      initialAllPlayers={allPlayers}
      allMinigames={minigames}
      currentRound={gameStateRows[0]?.current_round ?? 1}
    />
  )
}
