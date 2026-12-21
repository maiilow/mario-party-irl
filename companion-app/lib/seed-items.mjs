import postgres from 'postgres'
const sql = postgres(process.env.DATABASE_URL)
const [p] = await sql`SELECT id FROM players WHERE token = 'test-player-1'`
await sql`DELETE FROM inventory WHERE player_id = ${p.id}`
await sql`INSERT INTO inventory (player_id, item_id) VALUES (${p.id}, 'mushroom'), (${p.id}, 'shell'), (${p.id}, 'super_shield')`
console.log('Seeded 3 items for test player')
await sql.end()
