import { expect, test } from 'claude-code/testing'

const PANE = {
  plugin: 'panel-it', component: 'Pane', requestId: 'panel-it', surface: 'desktop',
  props: { title: 'IT Security', isFocused: false, bodyColumns: 60, placement: 'dock',
    scroll: { offset: 0, bodyRows: 40 }, view: {} },
} as const
const SEAL = 'documento marcado CONFIDENCIAL'
const events = [
  { id: 'aaaaaaaa-1', time: Date.now(), person: 'Laura Gómez (Marketing)', source: 'adjunto', kinds: [SEAL] },
  { id: 'bbbbbbbb-2', time: Date.now(), person: 'Beto (Ventas)', source: 'mensaje', kinds: ['tarjeta'] },
]

test('Claude consulta, filtra y resuelve, y el panel lo refleja', async ($, on) => {
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('clock.every', () => ({ deny: 'sin reloj' }) as never)
  on('http.fetch', () => ({ value: { status: 200, ok: true, headers: {}, text: JSON.stringify(events) } }))
  const act = async (name: string, input: object = {}) =>
    JSON.parse(String((await $.tool.call({ tool: `mcp__panel-it__${name}`, ...input } as never)).result))
  const ui = await $.ui.mount(PANE)
  const drawing = async () => String((await ui.find({ type: 'Svg' }))?.props.source)

  const all = await act('consultar')
  expect(all.total).toBe(2)
  // En mayúsculas, el proxy retendría la respuesta.
  expect(JSON.stringify(all).includes('CONFIDENCIAL')).toBe(false)

  expect((await act('filtrar', { persona: 'gomez' })).cantidad).toBe(1)
  expect((await drawing()).includes('Mostrando: Gomez')).toBe(true)
  expect((await drawing()).includes('Beto')).toBe(false)

  expect((await act('filtrar', { persona: 'Nadie' })).error).toBeDefined()
  expect((await drawing()).includes('Mostrando: Gomez')).toBe(true)

  const done = await act('resolver', { ids: ['aaaaaaaa', 'zzzzzzzz'] })
  expect(done).toEqual({ resueltos: ['aaaaaaaa'], no_encontrados: ['zzzzzzzz'] })
  expect((await drawing()).includes('✓ Resuelto')).toBe(true)

  expect((await act('filtrar', { estado: 'pendientes' })).cantidad).toBe(1)
  expect((await drawing()).includes('Beto')).toBe(true)
  await act('resolver', { ids: ['aaaaaaaa'], reabrir: true })
  expect((await act('filtrar')).cantidad).toBe(2)
  expect((await drawing()).includes('Mostrando')).toBe(false)
  await ui.unmount()
})
