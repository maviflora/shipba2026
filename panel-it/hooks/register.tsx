import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { BlockEvent, Board } from '../types'
import { describe, draw } from './draw'
import { capital, hour, kindsOf, SLOT_MS, sourceOf, summarize } from './summary'

const PANE = 'panel-it'
const POLL_MS = 1000
const FRESH_MS = 6000
const board = atom({ plugin: 'panel-it', key: 'board' } as const, null, { shape: 'board-2' })

let isPolling = false
let freshUntil = 0

async function refresh($: EngineInterface, url: string) {
  const before = await read($, board)
  const slot = Math.floor(Date.now() / SLOT_MS)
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
    next = { events: events.slice(0, 200), isOnline: true, freshId, slot }
  } catch {
    next = { events: before?.events ?? [], isOnline: false, freshId: null, slot }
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
    const s = summarize(await read($, board), Date.now())

    if (e.surface !== 'terminal') {
      const { Svg } = $.ui.resolve(e)
      return <Svg source={draw(s)} alt={describe(s)} />
    }

    // La terminal no dibuja SVG: lo mismo con recuadros.
    const { Box, Text } = $.ui.resolve(e)
    const barWidth = Math.max(10, e.props.bodyColumns - 10)
    return (
      <Box flexDirection="column" paddingX={1}>
        <Box justifyContent="space-between">
          <Text bold>IT Security</Text>
          <Text bold color={s.isOnline ? 'success' : 'error'}>{`● ${s.status}`}</Text>
        </Box>
        {s.fresh && (
          <Box flexDirection="column" backgroundColor="#b3202c" paddingX={2} paddingY={1} marginTop={1}>
            <Text bold color="#ffffff">{`🚨 Bloqueo nuevo: ${s.fresh.person}`}</Text>
            <Text color="#ffffff">{`${kindsOf(s.fresh)} · ${sourceOf(s.fresh)}`}</Text>
          </Box>
        )}
        <Box borderStyle="round" borderColor="#555555" paddingX={1} marginTop={1} justifyContent="space-between">
          <Text><Text bold color="#338ced">{`${s.today.length}`}</Text> bloqueos hoy</Text>
          <Text><Text bold color="#338ced">{`${s.people.length}`}</Text> personas</Text>
        </Box>
        <Box flexDirection="column" borderStyle="round" borderColor="#555555" paddingX={1}>
          <Text bold>Qué se intentó compartir</Text>
          {s.kinds.length === 0 && <Text dimColor>Sin datos todavía.</Text>}
          {s.kinds.slice(0, 5).map(([name, n]) => {
            const filled = Math.max(1, Math.round((n / (s.kinds[0]?.[1] ?? 1)) * barWidth))
            return (
              <Box flexDirection="column" marginTop={1}>
                <Box justifyContent="space-between">
                  <Text wrap="truncate-end">{capital(name)}</Text>
                  <Text bold>{`${n}`}</Text>
                </Box>
                <Text color="#338ced">{'━'.repeat(filled)}<Text color="#444444">{'━'.repeat(barWidth - filled)}</Text></Text>
              </Box>
            )
          })}
        </Box>
        {s.today.length > 0 && (
          <Box flexDirection="column" borderStyle="round" borderColor="#555555" paddingX={1}>
            <Text bold>Actividad</Text>
            {s.today.slice(0, 6).map(one => (
              <Box flexDirection="column" marginTop={1}>
                <Box justifyContent="space-between">
                  <Text wrap="truncate-end"><Text color="#dc3c3d">● </Text>{one.person}</Text>
                  <Text dimColor>{hour(one.time)}</Text>
                </Box>
                <Text dimColor wrap="truncate-end">{`  ${kindsOf(one)} · ${sourceOf(one)}`}</Text>
              </Box>
            ))}
          </Box>
        )}
      </Box>
    )
  })
}
