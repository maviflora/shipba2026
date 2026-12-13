import { expect, mock, test } from 'claude-code/testing'

const PANE = {
  plugin: 'panel-it', component: 'Pane', requestId: 'panel-it',
  props: { title: 'IT Security', isFocused: false, bodyColumns: 60, placement: 'dock',
    scroll: { offset: 0, bodyRows: 40 }, view: {} },
} as const
const block = (id: string, person: string) =>
  ({ id, time: Date.now(), person, source: 'adjunto', kinds: ['CUIT/CUIL'] })

test('muestra los bloqueos, avisa uno nuevo y dice si se cae el servidor', async ($, on) => {
  let events = [block('1', 'Ana')]
  let isDown = false
  const clock = mock.clock(on)
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('http.fetch', () => {
    if (isDown) throw new Error('caído')
    return { value: { status: 200, ok: true, headers: {}, text: JSON.stringify(events) } }
  })
  await $.command.run({ command: 'panel', args: '' } as never)

  for (const surface of ['desktop', 'terminal'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect(await ui.find({ type: 'Text', text: /En vivo/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /Ana/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /Bloqueo nuevo/ })).toBeUndefined()
    await ui.unmount()
  }
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  events = [block('2', 'Beto'), ...events]
  await clock.advance(1000)
  expect(await ui.find({ type: 'Text', text: /Bloqueo nuevo: Beto/ })).toBeDefined()
  isDown = true
  await clock.advance(1000)
  expect(await ui.find({ type: 'Text', text: /Sin conexión/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /Ana/ })).toBeDefined()
  await ui.unmount()
})
