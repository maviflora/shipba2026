import { expect, test } from 'claude-code/testing'

test('la llamada pasa intacta y queda registrada con su agente', async ($, on) => {
  const status: string[] = []
  const commands: unknown[] = []
  on('ui.status', (_, e) => { status.push(JSON.stringify(e)); return { value: undefined } })
  on('agent.list', () => ({ value: [{ id: 'a1', type: 'Explore' }] }) as never)
  on('tool.call', (_, e) => { commands.push(e); return { result: { stdout: 'hola', stderr: '', interrupted: false } } })

  const main = await $.tool.call({ tool: 'Bash', command: 'echo hola' })
  await $.tool.call({ tool: 'Bash', command: 'ls', agentId: 'a1' })

  expect(JSON.stringify(main).includes('hola')).toBe(true)
  expect(JSON.stringify(commands[0]).includes('echo hola')).toBe(true)
  expect(commands.length).toBe(2)
  expect(status[0]?.includes('principal → Bash (ok)')).toBe(true)
  expect(status[1]?.includes('Explore → Bash (ok)')).toBe(true)
})

test('registra los errores', async ($, on) => {
  const status: string[] = []
  on('ui.status', (_, e) => { status.push(JSON.stringify(e)); return { value: undefined } })
  on('tool.call', () => ({ result: 'falló', isError: true }) as never)
  await $.tool.call({ tool: 'Bash', command: 'false' })
  expect(status[0]?.includes('(error)')).toBe(true)
})
