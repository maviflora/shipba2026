import { expect, test } from 'claude-code/testing'

import { slackPayload } from '../hooks/slack'

const send = (text: string) => ({ text, wait: false, origin: { kind: 'user' } }) as never

test('cada bloqueo avisa por Slack sin mandar el dato', async ($, on) => {
  const posts: string[] = []
  on('ui.toast', () => ({ value: undefined }))
  on('clock.sleep', () => ({ value: undefined }))
  on('audio.play', () => ({ value: undefined }))
  on('process.run', (_, e) => {
    if ((e as { argv: string[] }).argv[0] === 'sh') posts.push((e as { stdin: string }).stdin)
    return { value: { exitCode: 0, stdout: '', stderr: '' } } as never
  })
  on('prompt.submit', (_, e) => ({ text: e.text }))

  const out = await $.prompt.submit(send('mi contraseña es Verano2026!'))
  expect(out.drop).toBeDefined()
  await $.clock.sleep(0)
  expect(posts.length).toBe(1)
  expect(posts[0]!.includes('MENSAJE BLOQUEADO')).toBe(true)
  expect(posts[0]!.includes('Verano')).toBe(false)
})

test('si Slack falla, el bloqueo sigue igual', async ($, on) => {
  on('ui.toast', () => ({ value: undefined }))
  on('clock.sleep', () => ({ value: undefined }))
  on('audio.play', () => ({ value: undefined }))
  on('process.run', () => { throw new Error('sin red') })
  on('prompt.submit', (_, e) => ({ text: e.text }))
  const out = await $.prompt.submit(send('mi contraseña es Verano2026!'))
  expect(out.drop).toBeDefined()
})

test('el mensaje de Slack es JSON válido', () => {
  const body = JSON.parse(slackPayload({ title: 'ARCHIVO BLOQUEADO', detail: 'CUIT/CUIL en "plan".pdf', agent: 'persona' }))
  expect(body.blocks[0].text.text).toBe('🚨 ARCHIVO BLOQUEADO')
})
