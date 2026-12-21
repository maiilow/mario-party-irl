// Runs schema.sql against the Supabase database.
// Reads DATABASE_URL from .env.local — no credentials in args or env.
const { Client } = require('pg');
const fs = require('fs');
const path = require('path');

const envFile = fs.readFileSync(path.join(__dirname, '../.env.local'), 'utf8');
const match = envFile.match(/^DATABASE_URL=(.+)$/m);
if (!match) { console.error('.env.local missing DATABASE_URL'); process.exit(1); }

// Use the session pooler (port 5432 on pooler host) for DDL — avoids IPv6 direct connection issues.
const directUrl = match[1].trim().replace(':6543/', ':5432/');

const sql = `
-- Drop old tables from previous architecture
DROP TABLE IF EXISTS pending_attacks CASCADE;
DROP TABLE IF EXISTS inventory CASCADE;
DROP TABLE IF EXISTS minigame_rounds CASCADE;
DROP TABLE IF EXISTS items CASCADE;
DROP TABLE IF EXISTS players CASCADE;
DROP TABLE IF EXISTS game_state CASCADE;
DROP TABLE IF EXISTS player_sessions CASCADE;

${fs.readFileSync(path.join(__dirname, '../lib/schema.sql'), 'utf8')}
`;
const client = new Client({ connectionString: directUrl, ssl: { rejectUnauthorized: false } });

(async () => {
  await client.connect();
  console.log('Connected. Running schema.sql…');
  await client.query(sql);
  console.log('Done. Verifying…');
  const res = await client.query(`
    SELECT table_name FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name IN ('game_state','player_sessions')
    ORDER BY table_name;
  `);
  console.log('Tables:', res.rows.map(r => r.table_name).join(', '));
  const seed = await client.query('SELECT id, store FROM game_state');
  console.log('Seed row:', JSON.stringify(seed.rows[0]));
  await client.end();
})().catch(e => { console.error(e.message); client.end(); process.exit(1); });
