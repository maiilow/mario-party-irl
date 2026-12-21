import postgres from 'postgres'
import { readFileSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'

const __dirname = dirname(fileURLToPath(import.meta.url))
const sql = postgres(process.env.DATABASE_URL)
const schema = readFileSync(join(__dirname, 'schema.sql'), 'utf8')

await sql.unsafe(schema)
console.log('Schema created successfully')
await sql.end()
