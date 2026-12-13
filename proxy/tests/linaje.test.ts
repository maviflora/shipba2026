import { expect, test } from 'claude-code/testing'

import { labelsIn } from '../hooks/linaje'

const LABELED = '<property name="MSIP_Label_8a1b_Name"><vt:lpwstr>Highly Confidential</vt:lpwstr></property>'

test('lee la etiqueta de sensibilidad de Microsoft', () => {
  expect(labelsIn(LABELED)).toEqual(['Highly Confidential'])
})

test('frena un archivo bajado de Salesforce aunque su texto no tenga nada raro', async ($, on) => {
  let opened = 0
  on('ui.toast', () => ({ value: undefined }))
  on('ui.status', () => ({ value: undefined }))
  on('clock.sleep', () => ({ value: undefined }))
  on('audio.play', () => ({ value: undefined }))
  on('process.run', (_, e) => {
    const argv = (e as { argv: string[] }).argv
    const stdout = argv[0] === 'mdls' ? '(\n "https://acme.my.salesforce.com/export/clientes"\n)' : ''
    return { value: { exitCode: 0, stdout, stderr: '' } } as never
  })
  on('tool.call', () => { opened++; return { result: { content: 'nombre,ciudad' } } })
  const ran = JSON.stringify(await $.tool.call({ tool: 'Read', file_path: '/Users/laura/Downloads/clientes.csv' }))
  expect(ran.includes('Salesforce')).toBe(true)
  expect(opened).toBe(0)
})

test('frena un archivo de la carpeta de Finanzas', async ($, on) => {
  let opened = 0
  on('ui.toast', () => ({ value: undefined }))
  on('ui.status', () => ({ value: undefined }))
  on('clock.sleep', () => ({ value: undefined }))
  on('audio.play', () => ({ value: undefined }))
  on('process.run', () => ({ value: { exitCode: 1, stdout: '', stderr: '' } }) as never)
  on('tool.call', () => { opened++; return { result: {} } })
  await $.tool.call({ tool: 'Read', file_path: '/Users/laura/Finanzas/presupuesto.txt' })
  expect(opened).toBe(0)
})
