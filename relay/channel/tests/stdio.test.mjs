// Arranca el puente de verdad (como lo hace Claude Code, por stdio) contra un relay falso local.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { spawn } from 'node:child_process'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const entrada = join(dirname(fileURLToPath(import.meta.url)), '..', 'index.mjs')
const TOKEN = 'rly_token_de_prueba'

function relayFalso(responder) {
  const pedidos = []
  const server = createServer((req, res) => {
    let body = ''
    req.on('data', (c) => (body += c))
    req.on('end', () => {
      pedidos.push({ auth: req.headers.authorization, body: JSON.parse(body) })
      const r = responder(pedidos.length)
      res.writeHead(r.status ?? 200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(r.json ?? { jsonrpc: '2.0', id: 1, result: { content: [{ type: 'text', text: JSON.stringify(r.peek) }] } }))
    })
  })
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, pedidos, url: `http://127.0.0.1:${server.address().port}` })))
}

// Habla JSON-RPC por stdin/stdout, una línea por mensaje.
function lanzar(env) {
  const hijo = spawn(process.execPath, [entrada], { env: { ...process.env, ...env }, stdio: ['pipe', 'pipe', 'pipe'] })
  const lineas = []
  const esperando = []
  let resto = ''
  let stderr = ''
  hijo.stderr.on('data', (d) => (stderr += d))
  hijo.stdout.on('data', (d) => {
    resto += d
    let i
    while ((i = resto.indexOf('\n')) >= 0) {
      const l = resto.slice(0, i).trim()
      resto = resto.slice(i + 1)
      if (l) lineas.push(JSON.parse(l))
    }
    esperando.splice(0).forEach((f) => f())
  })
  const enviar = (m) => hijo.stdin.write(JSON.stringify(m) + '\n')
  const esperar = (pred, ms = 8000) =>
    new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error(`no llegó lo esperado. stderr: ${stderr}\nlíneas: ${JSON.stringify(lineas)}`)), ms)
      const revisar = () => {
        const hallada = lineas.find(pred)
        if (hallada) { clearTimeout(t); resolve(hallada) } else esperando.push(revisar)
      }
      revisar()
    })
  return { hijo, enviar, esperar, lineas, stderr: () => stderr }
}

const inicializar = async (p) => {
  p.enviar({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } } })
  const r = await p.esperar((m) => m.id === 1)
  p.enviar({ jsonrpc: '2.0', method: 'notifications/initialized' })
  return r
}

test('declara la capability del channel y empuja un aviso cuando llega un mensaje', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'relay-channel-'))
  const archivo = join(dir, 'token.txt')
  writeFileSync(archivo, TOKEN + '\n', { mode: 0o600 })
  const relay = await relayFalso(() => ({ peek: { unread: 1, ids: ['m1'], from: ['mavi/agente-1'] } }))
  const p = lanzar({ RELAY_URL: relay.url, RELAY_TOKEN_FILE: archivo })
  try {
    const init = await inicializar(p)
    assert.deepEqual(init.result.capabilities.experimental, { 'claude/channel': {} })
    assert.match(init.result.instructions, /read_inbox/)

    const aviso = await p.esperar((m) => m.method === 'notifications/claude/channel')
    assert.match(aviso.params.content, /Mensaje nuevo de mavi\/agente-1/)
    assert.equal(aviso.params.meta.sender, 'mavi/agente-1')

    // Pidió peek_inbox con el token, esperando, y sin pedir el texto de nada.
    assert.equal(relay.pedidos[0].auth, `Bearer ${TOKEN}`)
    assert.equal(relay.pedidos[0].body.params.name, 'peek_inbox')
    assert.equal(relay.pedidos[0].body.params.arguments.wait_seconds, 20)
  } finally {
    p.hijo.kill()
    relay.server.close()
    rmSync(dir, { recursive: true })
  }
})

test('si el relay rechaza el token avisa a la sesión y termina', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'relay-channel-'))
  const archivo = join(dir, 'token.txt')
  writeFileSync(archivo, TOKEN + '\n', { mode: 0o600 })
  const relay = await relayFalso(() => ({ status: 401, json: { error: 'unauthorized' } }))
  const p = lanzar({ RELAY_URL: relay.url, RELAY_TOKEN_FILE: archivo })
  try {
    await inicializar(p)
    const aviso = await p.esperar((m) => m.method === 'notifications/claude/channel')
    assert.match(aviso.params.content, /rechazó el token/)
    const codigo = await new Promise((resolve) => (p.hijo.exitCode !== null ? resolve(p.hijo.exitCode) : p.hijo.on('exit', resolve)))
    assert.equal(codigo, 1)
  } finally {
    p.hijo.kill()
    relay.server.close()
    rmSync(dir, { recursive: true })
  }
})

test('sin token todavía: no falla, avisa por stderr, no escribe nada en stdout y sigue vivo', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'relay-ch-'))
  const p = lanzar({ RELAY_TOKEN_FILE: join(dir, 'no-existe') })
  try {
    await new Promise((r) => setTimeout(r, 1200))
    assert.equal(p.hijo.exitCode, null) // sigue corriendo
    assert.equal(p.lineas.length, 0)
    assert.match(p.stderr(), /relay:setup/)
  } finally {
    p.hijo.kill()
    rmSync(dir, { recursive: true })
  }
})

test('sin RELAY_TOKEN_FILE usa ~/.relay/token', async () => {
  const home = mkdtempSync(join(tmpdir(), 'relay-home-'))
  const p = lanzar({ HOME: home, USERPROFILE: home, RELAY_TOKEN_FILE: '' })
  try {
    await new Promise((r) => setTimeout(r, 1000))
    assert.match(p.stderr(), new RegExp(join(home, '.relay', 'token').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  } finally {
    p.hijo.kill()
    rmSync(home, { recursive: true })
  }
})

test('un token que no empieza con rly_ se rechaza y el puente se cierra', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'relay-ch-'))
  const archivo = join(dir, 'token')
  writeFileSync(archivo, 'cualquier-cosa')
  const p = lanzar({ RELAY_TOKEN_FILE: archivo })
  try {
    const codigo = await new Promise((resolve) => p.hijo.on('exit', resolve))
    assert.equal(codigo, 1)
    assert.equal(p.lineas.length, 0)
    assert.match(p.stderr(), /rly_/)
  } finally {
    rmSync(dir, { recursive: true })
  }
})
