import postgres from 'postgres'

const sql = postgres(process.env.DATABASE_URL)

await sql.unsafe(`
  ALTER PUBLICATION supabase_realtime ADD TABLE
    players, inventory, pending_attacks, minigame_rounds, game_state
`)

console.log('Realtime enabled on all tables')
await sql.end()
