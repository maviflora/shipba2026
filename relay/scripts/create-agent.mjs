// Uso: node relay/scripts/create-agent.mjs cande/agente-1
// Genera un token, lo guarda en ~/.relay-tokens/<handle>.txt (permisos 600, fuera del repo)
// y imprime SOLO el SQL con el hash. El token nunca se imprime.
import { createHash, randomBytes } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const handle = process.argv[2]
if (!handle || !/^[a-z0-9._-]+\/[a-z0-9._-]+$/.test(handle)) {
  console.error('Uso: node create-agent.mjs <persona>/<agente>   (minusculas, por ejemplo cande/agente-1)')
  process.exit(1)
}

const token = `rly_${randomBytes(32).toString('hex')}`
const hash = createHash('sha256').update(token).digest('hex')

const dir = join(homedir(), '.relay-tokens')
mkdirSync(dir, { recursive: true, mode: 0o700 })
const file = join(dir, `${handle.replace('/', '__')}.txt`)
writeFileSync(file, token + '\n', { mode: 0o600 })

console.log(`Token guardado en: ${file}`)
console.log(`insert into public.agents (handle, token_hash) values ('${handle}', '${hash}');`)
