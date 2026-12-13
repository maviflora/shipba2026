import { expect, test } from 'claude-code/testing'

// Datos de prueba, ninguno es real.
const KEY = ['sk', 'live', 'FAKEdemo1234567890abcd'].join('_')
const BLOCKED = [
  ['Resumí este Plan_Comercial_CONFIDENCIAL.pdf', 'CONFIDENCIAL'],
  ['El CUIT del cliente es 20-12345678-6', 'CUIT'],
  ['Pagá con 4111 1111 1111 1111', 'tarjeta'],
  [`usá ${KEY}`, 'clave de API'],
  [`OPENAI ${['sk', 'proj', 'FAKEdemo1234567890abcd'].join('-')}`, 'clave de API'],
  [`mapa ${'AI' + 'za'}${'FAKEdemo12'.repeat(4)}`, 'clave de API'],
  ['mi contraseña es Verano2026!', 'contraseña'],
  ['la contraseña de Instagram: Gatito123', 'contraseña'],
  ['DB_PASSWORD=unicornio', 'contraseña'],
  ['{"client_secret": "abc123def456"}', 'contraseña'],
  ['api key: 9f8e7d6c5b4a', 'contraseña'],
  ['postgres://admin:unicornio@db.ejemplo.com/ventas', 'URL'],
] as const
const ALLOWED = [
  'Escribime un mail de ventas',
  '¿qué es un documento confidencial?',
  'el pedido 20-12345678-9 no es un CUIT válido',
  'olvidé mi contraseña, ¿cómo la cambio?',
  'la contraseña es obligatoria.',
  'la clave es vender más',
  'apis, contrasenas, apis de tipo secret cosas asi que frene tambien',
  'PASSWORD=<tu-contraseña> y API_KEY=${API_KEY}',
  'max_tokens=100000',
  'creado en 1765648000003 y 1765648000011',
  'mirá https://ejemplo.com:8080/ventas',
  'llamame al 11 4567 8901',
]

const send = (text: string) =>
  ({ text, wait: false, origin: { kind: 'user' } }) as never

test('frena lo confidencial y deja pasar lo demás', async ($, on) => {
  let sent = 0
  on('ui.toast', () => ({ value: undefined }))
  on('prompt.submit', (_, e) => { sent++; return { text: e.text } })

  for (const [text, kind] of BLOCKED) {
    const out = await $.prompt.submit(send(text))
    expect(out.drop?.includes(kind)).toBe(true)
    expect(out.drop?.includes(KEY)).toBe(false)
  }
  expect(sent).toBe(0)

  for (const text of ALLOWED) expect((await $.prompt.submit(send(text))).drop).toBeUndefined()
  expect(sent).toBe(ALLOWED.length)
})
