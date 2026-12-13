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
    for (const surface of ['desktop', 'terminal'] as const) {
      const ui = await $.ui.mount({ ...(BAND as object), surface } as never)
      expect(await ui.find({ type: 'Text', text: /MENSAJE BLOQUEADO/ })).toBeDefined()
      expect(await ui.find({ type: 'Text', text: /WARNING/ })).toBeDefined()
      expect(await ui.find({ type: 'Text', text: /Verano/ })).toBeUndefined()
      await ui.unmount()
    }
    const ui = await $.ui.mount({ ...(BAND as object), surface: 'desktop' } as never)
    await ui.press({ key: 'cerrar-alarma' })
    expect(await ui.find({ type: 'Text', text: /BLOQUEADO/ })).toBeUndefined()
    await ui.unmount()
  })
