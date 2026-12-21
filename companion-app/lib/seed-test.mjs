import postgres from 'postgres'

const sql = postgres(process.env.DATABASE_URL)

await sql`
  INSERT INTO players (name, character, colour, token, coins, stars)
  VALUES ('Mia', 'Mario', '#E53E3E', 'test-player-1', 20, 1)
  ON CONFLICT (token) DO UPDATE SET coins = EXCLUDED.coins, stars = EXCLUDED.stars
`

console.log('Test player ready: http://localhost:3000/play/test-player-1')
await sql.end()
