import { expect, test } from 'claude-code/testing'

const options = { dashboardUrl: 'http://it.ejemplo', persona: 'Laura (Marketing)' }

for (const isDown of [false, true])
  test(`avisa a IT sin el contenido${isDown ? ', y bloquea aunque IT no responda' : ''}`, { options }, async ($, on) => {
    const sent: { url: string; body: string }[] = []
    on('ui.toast', () => ({ value: undefined }))
    on('clock.sleep', () => ({ value: undefined }))
    on('audio.play', () => ({ value: undefined }))
    on('http.fetch', (_, e) => {
      sent.push({ url: e.url, body: String(e.init?.body) })
      if (isDown) throw new Error('caído')
      return { value: { status: 201, ok: true, headers: {}, text: '' } }
    })
    const out = await $.prompt.submit({ text: 'mi contraseña es Verano2026!', wait: false, origin: { kind: 'user' } } as never)
    expect(out.drop).toBeDefined()
    expect(sent.length).toBe(1)
    expect(sent[0]?.url).toBe('http://it.ejemplo/api/events')
    expect(JSON.parse(sent[0]?.body ?? '')).toEqual({
      person: 'Laura (Marketing)', source: 'mensaje', kinds: ['contraseña o secreto'],
    })
  })
