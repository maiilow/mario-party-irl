// Turns row-level security on for player_sessions (27 Dec), so the public key in
// the browser can no longer read player links. The server uses the service key,
// which is not affected. Safe to re-run. Reads DATABASE_URL from .env.local.
const { Client } = require('pg');
const fs = require('fs');
const path = require('path');

const envFile = fs.readFileSync(path.join(__dirname, '../.env.local'), 'utf8');
const match = envFile.match(/^DATABASE_URL=(.+)$/m);
if (!match) { console.error('.env.local missing DATABASE_URL'); process.exit(1); }
const url = match[1].trim().replace(':6543/', ':5432/');

const client = new Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
(async () => {
  await client.connect();
  await client.query('ALTER TABLE player_sessions ENABLE ROW LEVEL SECURITY');
  const t = await client.query(`SELECT relrowsecurity FROM pg_class WHERE relname = 'player_sessions'`);
  const p = await client.query(`SELECT count(*)::int AS n FROM pg_policies WHERE tablename = 'player_sessions'`);
  console.log('player_sessions RLS on:', t.rows[0]?.relrowsecurity, '| policies:', p.rows[0].n);
  await client.end();
})().catch(e => { console.error(e.message); client.end(); process.exit(1); });
