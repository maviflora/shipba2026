import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { BlockEvent, Board } from '../types'

const PANE = 'panel-it'
const POLL_MS = 1000
const FRESH_MS = 6000
const BAR_WIDTH = 16
const SOURCES: Record<string, string> = {
  mensaje: 'Mensaje',
  adjunto: 'Archivo adjunto',
  archivo: 'Archivo con @',
  herramienta: 'Lectura de Claude',
}

const board = atom({ plugin: 'panel-it', key: 'board' } as const, null, { shape: 'board-1' })

const hour = (time: number) => new Date(time).toTimeString().slice(0, 8)
const isToday = (time: number) => new Date(time).toDateString() === new Date().toDateString()
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

function countBy(names: string[]) {
  const counts = new Map<string, number>()
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1)
  return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 6)
}

let isPolling = false
let freshUntil = 0

async function refresh($: EngineInterface, url: string) {
  const before = await read($, board)
  let next: Board
  try {
    const res = await $.http.fetch(`${url}/api/events`, { timeoutMs: 3000 })
    if (!res.ok) throw new Error('sin respuesta')
    const events: BlockEvent[] = JSON.parse(res.text)
    const newest = events[0]?.id ?? null
    // Lo que ya estaba al abrir el panel no es una alerta nueva.
    const isNew = before !== null && newest !== null && newest !== (before.events[0]?.id ?? null)
    if (isNew) freshUntil = Date.now() + FRESH_MS
    const freshId = isNew ? newest : Date.now() < freshUntil ? (before?.freshId ?? null) : null
    next = { events: events.slice(0, 200), isOnline: true, freshId }
  } catch {
    next = { events: before?.events ?? [], isOnline: false, freshId: null }
  }
  // Escribir redibuja: sólo si cambió algo.
  if (JSON.stringify(next) !== JSON.stringify(before)) await update($, board, () => next)
}

function startPolling($: EngineInterface, url: string) {
  if (isPolling) return
  isPolling = true
  let isBusy = false
  $.clock.every(POLL_MS, async () => {
    if (isBusy) return
    isBusy = true
    await refresh($, url).catch(() => undefined)
    isBusy = false
  })
}

export const register: Register = (on, options) => {
  const url = String(options.dashboardUrl ?? '').replace(/\/+$/, '')

  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'panel', description: 'Abre el dashboard de IT Security' })
    return next(e)
  })

  on('command.run', { command: 'panel' }, async $ => {
    await refresh($, url)
    await $.ui.open({ id: PANE, title: 'IT Security' })
    return { text: 'Dashboard de IT Security abierto.' }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    // Acá y no en el comando: tras una recarga del mod el panel sigue abierto.
    startPolling($, url)
    const { Box, Text } = $.ui.resolve(e)
    const now = await read($, board)
    const today = (now?.events ?? []).filter(one => isToday(one.time))
    const fresh = today.find(one => one.id === now?.freshId)
    const people = countBy(today.map(one => one.person))
    const kinds = countBy(today.flatMap(one => one.kinds))

    const bars = (title: string, rows: [string, number][]) => (
      <Box flexDirection="column">
        <Text bold>{title}</Text>
        {rows.length === 0 && <Text dimColor>Sin datos todavía.</Text>}
        {rows.map(([name, n]) => (
          <Box gap={1}>
            <Text color="#338ced" mono>
              {'█'.repeat(Math.max(1, Math.round((n / (rows[0]?.[1] ?? 1)) * BAR_WIDTH))).padEnd(BAR_WIDTH, ' ')}
            </Text>
            <Text bold>{`${n}`}</Text>
            <Text>{capital(name)}</Text>
          </Box>
        ))}
      </Box>
    )

    return (
      <Box flexDirection="column" gap={1} paddingX={1}>
        <Box justifyContent="space-between">
          <Text dimColor>Frenado antes de llegar a Claude</Text>
          <Text bold color={now?.isOnline === false ? 'error' : undefined}>
            {now === null ? 'Conectando…' : now.isOnline ? '● En vivo' : '▲ Sin conexión'}
          </Text>
        </Box>
        {fresh && (
          <Box flexDirection="column" backgroundColor="#b3202c" paddingX={1}>
            <Text bold color="#ffffff">{`🚨 Bloqueo nuevo: ${fresh.person}`}</Text>
            <Text color="#ffffff">{`${capital(fresh.kinds.join(', '))} · ${SOURCES[fresh.source] ?? fresh.source}`}</Text>
          </Box>
        )}
        <Box gap={3}>
          <Text><Text bold size="title">{`${today.length}`}</Text> bloqueos hoy</Text>
          <Text><Text bold size="title">{`${new Set(today.map(one => one.person)).size}`}</Text> personas</Text>
        </Box>
        {bars('Por tipo de dato', kinds)}
        {bars('Por persona', people)}
        <Box flexDirection="column">
          <Text bold>Actividad de hoy</Text>
          {today.length === 0 && <Text dimColor>Todavía no se bloqueó nada hoy.</Text>}
          {today.slice(0, 20).map(one => (
            <Box flexDirection="column">
              <Text><Text dimColor tabular>{hour(one.time)}</Text>{`  ${one.person}`}</Text>
              <Text dimColor>{`   ${capital(one.kinds.join(', '))} · ${SOURCES[one.source] ?? one.source}`}</Text>
            </Box>
          ))}
        </Box>
      </Box>
    )
  })
}
