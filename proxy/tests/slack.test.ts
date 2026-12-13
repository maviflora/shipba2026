import { expect, test } from 'claude-code/testing'

import { slackPayload } from '../hooks/slack'

const WEBHOOK = 'https://hooks.slack.com/services/T0/B0/x'
const options = { dashboardUrl: '', persona: 'Laura (Marketing)', slackWebhookUrl: WEBHOOK }
const send = (text: string) => ({ text, wait: false, origin: { kind: 'user' } }) as never

for (const isDown of [false, true])
  test(`avisa a Slack sin el dato${isDown ? ', y bloquea aunque Slack no responda' : ''}`, { options }, async ($, on) => {
    const sent: { url: string; body: string }[] = []
    on('ui.toast', () => ({ value: undefined }))
    on('clock.sleep', () => ({ value: undefined }))
    on('audio.play', () => ({ value: undefined }))
    on('http.fetch', (_, e) => {
      sent.push({ url: e.url, body: String(e.init?.body) })
      if (isDown) throw new Error('caído')
      return { value: { status: 200, ok: true, headers: {}, text: 'ok' } }
    })
    const out = await $.prompt.submit(send('mi contraseña es Verano2026!'))
    expect(out.drop).toBeDefined()
    expect(sent.length).toBe(1)
    expect(sent[0]?.url).toBe(WEBHOOK)
    expect(sent[0]?.body.includes('Laura (Marketing)')).toBe(true)
    expect(sent[0]?.body.includes('contraseña o secreto')).toBe(true)
    expect(sent[0]?.body.includes('Verano')).toBe(false)
  })

test('sin webhook no se manda nada a Slack', { options: { ...options, slackWebhookUrl: '' } }, async ($, on) => {
  let calls = 0
  on('ui.toast', () => ({ value: undefined }))
  on('clock.sleep', () => ({ value: undefined }))
  on('audio.play', () => ({ value: undefined }))
  on('http.fetch', () => { calls++; return { value: { status: 200, ok: true, headers: {}, text: '' } } })
  await $.prompt.submit(send('mi contraseña es Verano2026!'))
  expect(calls).toBe(0)
})

test('el mensaje de Slack nombra quién y qué tipo de dato', () => {
  const body = slackPayload({ person: '', source: 'adjunto', kinds: ['CUIT/CUIL'] })
  expect(body.text.includes('Un empleado')).toBe(true)
  expect(body.text.includes('un archivo adjunto')).toBe(true)
})
