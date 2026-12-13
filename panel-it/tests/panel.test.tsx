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

  // En la terminal, por sus textos. En Desktop, por el dibujo.
  const term = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await term.find({ type: 'Text', text: /En vivo/ })).toBeDefined()
  expect(await term.find({ type: 'Text', text: /Ana/ })).toBeDefined()
  expect(await term.find({ type: 'Text', text: /Bloqueo nuevo/ })).toBeUndefined()
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const drawing = async () => String((await ui.find({ type: 'Svg' }))?.props.source)
  expect((await drawing()).includes('Ana')).toBe(true)
  events = [block('2', 'Beto <b>&'), ...events]
  await clock.advance(1000)
  expect(await term.find({ type: 'Text', text: /Bloqueo nuevo: Beto/ })).toBeDefined()
  // Un nombre con símbolos no puede romper el dibujo.
  expect((await drawing()).includes('Bloqueo nuevo: Beto &#60;b&#62;&#38;')).toBe(true)
  isDown = true
  await clock.advance(1000)
  expect((await drawing()).includes('Sin conexión')).toBe(true)
  expect((await drawing()).includes('Ana')).toBe(true)
  await term.unmount()
  await ui.unmount()
})
