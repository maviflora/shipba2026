import { expect, test } from 'claude-code/testing'

const BAND = { plugin: 'proxy', component: 'AbovePrompt', props: { hasSurvey: false } } as never
const send = (text: string) => ({ text, wait: false, origin: { kind: 'user' } }) as never

for (const broken of [false, true])
  test(`un bloqueo levanta el cartel${broken ? ' aunque falle el audio' : ' y suena la sirena'}`, async ($, on) => {
    let sounds = 0
    on('ui.toast', () => ({ value: undefined }))
    on('clock.sleep', () => ({ value: undefined }))
    on('audio.play', () => {
      sounds++
      if (broken) throw new Error('sin audio')
      return { value: undefined }
    })
    on('prompt.submit', (_, e) => ({ text: e.text }))
    on('ui.render', ($, e) => {
      const { Text } = $.ui.resolve(e)
      return <Text>nada</Text>
    })

    const out = await $.prompt.submit(send('mi contraseña es Verano2026!'))
    expect(out.drop).toBeDefined()
    expect(sounds).toBe(1)
    const term = await $.ui.mount({ ...(BAND as object), surface: 'terminal' } as never)
    expect(await term.find({ type: 'Text', text: /Mensaje bloqueado/ })).toBeDefined()
    expect(await term.find({ type: 'Text', text: /Verano/ })).toBeUndefined()
    await term.unmount()
    const ui = await $.ui.mount({ ...(BAND as object), surface: 'desktop' } as never)
    const drawing = String((await ui.find({ type: 'Svg' }))?.props.source)
    expect(drawing.includes('Mensaje bloqueado')).toBe(true)
    expect(drawing.includes('Verano')).toBe(false)
    await ui.press({ key: 'cerrar-alarma' })
    expect(await ui.find({ type: 'Svg' })).toBeUndefined()
    await ui.unmount()
  })
