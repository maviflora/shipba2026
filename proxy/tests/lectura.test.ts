import { expect, test } from 'claude-code/testing'

test('retiene lo confidencial que trae una herramienta, también a un subagente', async ($, on) => {
  let text = 'Plan CONFIDENCIAL: comprar a la competencia'
  on('ui.toast', () => ({ value: undefined }))
  on('ui.status', () => ({ value: undefined }))
  on('agent.list', () => ({ value: [{ id: 'a1', type: 'Explore' }] }) as never)
  on('tool.call', () => ({ result: { stdout: text, stderr: '', interrupted: false } }))

  for (const agentId of [undefined, 'a1']) {
    const ran = JSON.stringify(await $.tool.call({ tool: 'Bash', command: 'cat plan.txt', agentId }))
    expect(ran.includes('comprar')).toBe(false)
    expect(ran.includes('retuvo')).toBe(true)
  }
  text = 'todo tranquilo'
  expect(JSON.stringify(await $.tool.call({ tool: 'Bash', command: 'ls' })).includes('tranquilo')).toBe(true)
})

test('un PDF se revisa antes de abrirlo', async ($, on) => {
  let opened = 0
  let pdf = 'CONFIDENCIAL'
  let exitCode = 0
  on('ui.toast', () => ({ value: undefined }))
  on('ui.status', () => ({ value: undefined }))
  on('process.run', () => ({ value: { exitCode, stdout: pdf, stderr: '' } }) as never)
  on('tool.call', () => { opened++; return { result: {} } })
  const open = () => $.tool.call({ tool: 'Read', file_path: '/x/plan.pdf' })

  await open()
  exitCode = 1
  await open()
  expect(opened).toBe(0)
  exitCode = 0
  pdf = 'Folleto de primavera'
  await open()
  expect(opened).toBe(1)
})
