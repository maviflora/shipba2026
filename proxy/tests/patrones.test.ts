import { expect, test } from 'claude-code/testing'

import { detect, entropy, useExtraRules, useGitleaks, warnings } from '../hooks/detector'
import { parseGitleaks } from '../hooks/gitleaks'
import { GITLEAKS } from '../rules/gitleaks'

const send = (text: string) => ({ text, wait: false, origin: { kind: 'user' } }) as never

test('las reglas de gitleaks reconocen claves con su formato real', () => {
  // Inventada, armada por partes.
  const key = ['sk', 'ant', 'api03', 'FAKEdemo1234'.repeat(8) + 'abcdefghi'].join('-') + 'AA'
  expect(detect(`usá ${key}`)).toContain('clave de API o token')
})

test('frena un CBU válido y no un número cualquiera', () => {
  expect(detect('CBU 2850590940090418135201')).toContain('CBU')
  expect(detect('pedido 1234567890123456789012')).toEqual([])
})

test('un texto al azar se avisa pero no se frena', async ($, on) => {
  const toasts: string[] = []
  on('ui.toast', (_, e) => { toasts.push(String((e as { text?: string }).text ?? e)); return { value: undefined } })
  on('prompt.submit', (_, e) => ({ text: e.text }))
  const text = 'guardá este valor q8Fz2Lm9Xv4Tr7Wp1Ks6Hd3Ny5Bc'
  expect(detect(text)).toEqual([])
  expect(warnings(text)).toEqual(['posible clave'])
  expect((await $.prompt.submit(send(text))).drop).toBeUndefined()
})

test('IT suma reglas como datos, y una mal escrita no rompe nada', () => {
  expect(useExtraRules([
    { kind: 'proyecto secreto', regex: String.raw`\bProyecto Fénix\b`, flags: 'i' },
    { kind: 'rota', regex: '(' },
  ])).toBe(1)
  expect(detect('arranquemos el proyecto fénix')).toContain('proyecto secreto')
  useExtraRules([])
})

test('la entropía separa claves de palabras', () => {
  expect(entropy('q8Fz2Lm9Xv4Tr7Wp1Ks6')).toBeGreaterThan(4)
  expect(entropy('aaaaaaaaaaaa')).toBe(0)
})

test('lee el TOML de gitleaks, y si llega roto sigue con la copia', () => {
  const toml = `[[rules]]\nid = "demo"\nregex = \'\'\'(?i)\\bDEMO-[a-z]{8}\\b\'\'\'\nkeywords = ["demo-"]\n`.repeat(60)
  expect(useGitleaks(parseGitleaks(toml))).toBe(60)
  expect(detect('ojo DEMO-abcdEFGH')).toContain('clave de API o token')
  expect(useGitleaks(parseGitleaks('no es un toml'))).toBe(60)
  useGitleaks(GITLEAKS)
})

test('el contexto decide: el mismo número cuenta sólo si hay palabras que lo confirmen', () => {
  expect(detect('El DNI de Juan es 30.123.456')).toContain('DNI')
  expect(detect('pedido 30.123.456 listo')).toEqual([])
  expect(detect('el sueldo de Juan es 2M')).toContain('dato de RR.HH. (sueldo)')
  expect(detect('compramos 2M de unidades')).toEqual([])
  expect(detect('código 2850590940090418135201')).toEqual([])
  expect(warnings('código 2850590940090418135201')).toContain('CBU')
})

test('el código que nombra un token no es un token', () => {
  expect(detect("const TOKEN_FILE = process.env.RELAY_TOKEN_FILE || join(homedir(), '.relay', 'token')")).toEqual([])
  expect(detect("token = readFileSync(TOKEN_FILE, 'utf8').trim()")).toEqual([])
  expect(detect('token = match[1]')).toEqual([])
  expect(detect('DB_PASSWORD=unicornio')).toContain('contraseña o secreto')
})
