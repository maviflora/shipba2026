import { expect, test } from 'claude-code/testing'

// Claves inventadas, armadas por partes para que ningún escáner las tome por reales.
const fill = (n: number) => 'FAKE1234demo'.repeat(5).slice(0, n)
const KEYS: Record<string, string> = {
  Anthropic: ['sk', 'ant', fill(24)].join('-'),
  OpenAI: ['sk', fill(24)].join('-'),
  'OpenAI proj': ['sk', 'proj', fill(24)].join('-'),
  'Stripe live': ['sk', 'live', fill(20)].join('_'),
  'Stripe test': ['sk', 'test', fill(20)].join('_'),
  AWS: 'AK' + 'IA' + fill(16).toUpperCase(),
  GitHub: ['ghp', fill(36)].join('_'),
  'GitHub pat': ['github', 'pat', fill(36)].join('_'),
  Slack: ['xoxb', fill(12)].join('-'),
  Google: 'AI' + 'za' + fill(35),
  GitLab: ['glpat', fill(20)].join('-'),
  JWT: ['ey' + 'J' + fill(10), fill(12), fill(12)].join('.'),
  'Clave privada': ['-----BEGIN', 'RSA PRIVATE', 'KEY-----'].join(' '),
}

for (const [service, key] of Object.entries(KEYS))
  test(`frena ${service}`, async ($, on) => {
    let sent = 0
    on('ui.toast', () => ({ value: undefined }))
    on('prompt.submit', (_, e) => { sent++; return { text: e.text } })
    const out = await $.prompt.submit({ text: `fijate esto ${key}`, wait: false, origin: { kind: 'user' } } as never)
    expect(out.drop?.includes('clave de API')).toBe(true)
    expect(out.drop?.includes(key)).toBe(false)
    expect(sent).toBe(0)
  })
