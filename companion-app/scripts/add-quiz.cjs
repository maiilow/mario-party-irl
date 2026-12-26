// Adds the quiz submissions table and the private photo bucket (lib/quiz-schema.sql).
// Safe to re-run; touches nothing else. Reads DATABASE_URL from .env.local.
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
  await client.query(fs.readFileSync(path.join(__dirname, '../lib/quiz-schema.sql'), 'utf8'));
  const t = await client.query(`SELECT relrowsecurity FROM pg_class WHERE relname = 'quiz_submissions'`);
  const b = await client.query(`SELECT id, public FROM storage.buckets WHERE id = 'quiz-photos'`);
  console.log('quiz_submissions RLS on:', t.rows[0]?.relrowsecurity, '| bucket:', JSON.stringify(b.rows[0]));
  await client.end();
})().catch(e => { console.error(e.message); client.end(); process.exit(1); });
