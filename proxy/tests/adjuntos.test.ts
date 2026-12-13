import { expect, test } from 'claude-code/testing'

const prompt = (attachments: unknown) =>
  ({ text: 'resumime esto', wait: false, origin: { kind: 'user' }, attachments }) as never

test('un archivo con @ se adjunta sólo si está limpio', async ($, on) => {
  let content = 'Campaña de primavera'
  let attached = 0
  on('ui.toast', () => ({ value: undefined }))
  on('fs.read', () => ({ value: content }) as never)
  on('prompt.mention', () => { attached++; return { type: 'file' } as never })
  const mention = { mention: '@plan.txt', path: '/x/plan.txt' } as never

  expect((await $.prompt.mention(mention)).deny).toBeUndefined()
  expect(attached).toBe(1)
  content = 'CONFIDENCIAL. Precios 2027'
  expect((await $.prompt.mention(mention)).deny?.includes('CONFIDENCIAL')).toBe(true)
  content = 'binario\0'
  expect((await $.prompt.mention(mention)).deny?.includes('no se pudo revisar')).toBe(true)
  expect(attached).toBe(1)
})

test('un adjunto que no se puede revisar no se envía', async ($, on) => {
  let sent = 0
  on('ui.toast', () => ({ value: undefined }))
  on('prompt.submit', (_, e) => { sent++; return { text: e.text } })
  const out = await $.prompt.submit(prompt([{ type: 'document', mediaType: 'application/pdf', filename: 'plan.pdf' }]))
  expect(out.drop?.includes('no se pudo revisar en plan.pdf')).toBe(true)
  expect(sent).toBe(0)
})
