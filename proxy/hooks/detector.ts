// Revisa un texto en esta computadora y dice qué tipo de dato sensible tiene.
// Devuelve sólo el tipo, nunca el dato.
//
// Tres capas, todas como datos y no escritas en el hook:
// 1. Reglas de gitleaks, bajadas de su repositorio (rules/gitleaks.ts es la copia sin internet).
// 2. Reglas propias (rules/locales.ts y las que IT sume por URL): datos personales, sellos, etc.
// 3. Entropía: un texto largo y "al azar" parece una clave aunque no tenga formato conocido (🟡 aviso).

import { GITLEAKS } from '../rules/gitleaks'
import { LOCALES } from '../rules/locales'
import type { DataRule, Level, SecretRule } from '../rules/tipos'

export type Finding = { kind: string; level: Level; rule: string }

const digits = (text: string) => text.replace(/\D/g, '')

// Bits por carácter (entropía de Shannon). Una clave al azar da 4 o más; una palabra, menos de 3.
export function entropy(text: string) {
  const counts = new Map<string, number>()
  for (const c of text) counts.set(c, (counts.get(c) ?? 0) + 1)
  let bits = 0
  for (const n of counts.values()) bits -= (n / text.length) * Math.log2(n / text.length)
  return bits
}

function isCard(text: string) {
  const all = digits(text)
  // Visa, Mastercard, Amex, Discover y Maestro. Sin esto, una fecha en milisegundos puede parecer tarjeta.
  if (!/^(?:4(?:\d{12}|\d{15}|\d{18})|(?:5[1-5]|2[2-7])\d{14}|3[47]\d{13}|6\d{15})$/.test(all)) return false
  let sum = 0
  for (let i = 0; i < all.length; i++) {
    let n = Number(all[all.length - 1 - i])
    if (i % 2 === 1) n = n * 2 > 9 ? n * 2 - 9 : n * 2
    sum += n
  }
  return sum % 10 === 0
}

function isCuit(text: string) {
  const all = digits(text)
  const weights = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2]
  const sum = weights.reduce((acc, w, i) => acc + w * Number(all[i]), 0)
  const check = (11 - (sum % 11)) % 11
  return check === Number(all[10])
}

// CBU: dos bloques (banco y cuenta) con su dígito verificador.
function isCbu(text: string) {
  const all = digits(text)
  const ok = (part: string, weights: number[]) => {
    const sum = weights.reduce((acc, w, i) => acc + w * Number(part[i]), 0)
    return (10 - (sum % 10)) % 10 === Number(part[weights.length])
  }
  return ok(all.slice(0, 8), [7, 1, 3, 9, 7, 1, 3]) && ok(all.slice(8), [3, 9, 7, 1, 3, 9, 7, 1, 3, 9, 7, 1, 3])
}

// Código que nombra un secreto sin contenerlo: process.env.X, config.apiKey, leer(ARCHIVO), ${X}.
export function isCodeReference(value: string) {
  return (
    /^(?:process\.env|os\.environ|import\.meta|env\.|\$\{|<)/i.test(value) ||
    /[()[\]]/.test(value) ||
    /^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)+$/.test(value)
  )
}

function isNamedSecret(match: string, groups: (string | undefined)[]) {
  const [sign, raw = ''] = groups
  const value = raw.replace(/[.)\]!?]+$/, '')
  // Ejemplos y referencias, no valores: <tu-clave>, ${CLAVE}, process.env.CLAVE, ****
  if (value.length < 6 || /^(?:[<$*{[]|process\.env|os\.environ|x{4,}|\.{3})/i.test(value)) return false
  if (sign === '=' && isCodeReference(value)) return false
  // "password=algo" alcanza. En una frase, el valor tiene que parecer una clave.
  return sign === '=' || /[\d!@#$%^&*_+]/.test(value)
}

const VALIDATORS: Record<NonNullable<DataRule['check']>, (match: string, groups: (string | undefined)[]) => boolean> = {
  luhn: isCard,
  cuit: isCuit,
  cbu: isCbu,
  'secreto-con-nombre': isNamedSecret,
}

// Para una coincidencia: 'block' o 'warn' si cuenta, null si no.
type Compiled = { id: string; kind: string; level: Level; re: RegExp; keywords?: string[]; judge: (m: RegExpMatchArray, text: string) => Level | null }

const compileSecret = (rule: SecretRule): Compiled => ({
  id: rule.id,
  kind: 'clave de API o token',
  level: 'block',
  re: new RegExp(rule.regex, 'g'),
  keywords: rule.keywords,
  judge: m => {
    const secret = (rule.secretGroup ? m[rule.secretGroup] : m.slice(1).find(Boolean)) ?? m[0]
    // La regla genérica también agarra código (token = process.env.TOKEN): eso no es un secreto.
    if (rule.id.startsWith('generic') && isCodeReference(secret)) return null
    if (rule.entropy === undefined) return 'block'
    return entropy(secret) >= rule.entropy ? 'block' : null
  },
})

// ¿Aparece alguna palabra de contexto cerca de la coincidencia?
function hasContext(text: string, m: RegExpMatchArray, words: string[], window: number) {
  const at = m.index ?? 0
  const near = text.slice(Math.max(0, at - window), at + m[0].length + window).toLowerCase()
  return words.some(w => near.includes(w))
}

const compileData = (rule: DataRule, i: number): Compiled => {
  const validate = rule.check === undefined ? undefined : VALIDATORS[rule.check]
  const level = rule.level ?? 'block'
  const context = rule.context?.map(w => w.toLowerCase())
  return {
    id: `propia-${i}`,
    kind: rule.kind,
    level,
    re: new RegExp(rule.regex, rule.flags?.includes('g') ? rule.flags : `${rule.flags ?? ''}g`),
    keywords: rule.keywords?.map(k => k.toLowerCase()),
    judge: (m, text) => {
      if (validate !== undefined && !validate(m[0], m.slice(1))) return null
      if (context === undefined || hasContext(text, m, context, rule.window ?? 80)) return level
      return rule.withoutContext === 'warn' ? 'warn' : null
    },
  }
}

let gitleaks = GITLEAKS.map(compileSecret)
const LOCAL = LOCALES.map(compileData)
let extra: Compiled[] = []

// Reglas de gitleaks bajadas de su repositorio. Reemplazan a la copia que trae el mod
// sólo si llegaron bien; una regla que JavaScript no entiende se saltea.
export function useGitleaks(rules: SecretRule[]) {
  const compiled = rules.flatMap(rule => {
    try {
      return [compileSecret(rule)]
    } catch {
      return []
    }
  })
  if (compiled.length >= 50) gitleaks = compiled
  return gitleaks.length
}

// Reglas que suma IT (por ejemplo desde `reglasUrl`). Una regla mal escrita se saltea, no rompe el control.
export function useExtraRules(rules: unknown) {
  if (!Array.isArray(rules)) return 0
  extra = rules.flatMap((rule: DataRule, i) => {
    try {
      if (typeof rule?.kind !== 'string' || typeof rule?.regex !== 'string') return []
      if (rule.check !== undefined && !(rule.check in VALIDATORS)) return []
      return [compileData(rule, 1000 + i)]
    } catch {
      return []
    }
  })
  return extra.length
}

// Tokens largos y al azar que ninguna regla reconoció: pueden ser una clave.
const TOKEN = /[A-Za-z0-9+/_=-]{24,}/g
function looksRandom(token: string) {
  if (/^\d+$/.test(token) || /^[a-z]+$/i.test(token)) return false
  // Rutas, URLs y palabras unidas con guiones no son claves.
  if (/^(?:[a-z]+[-_/])+[a-z]+$/i.test(token)) return false
  const classes = [/[a-z]/, /[A-Z]/, /\d/].filter(re => re.test(token)).length
  return classes >= 2 && entropy(token) >= 4.2
}

export function scan(text: string): Finding[] {
  const lower = text.toLowerCase()
  const found = new Map<string, Finding>()
  for (const rule of [...gitleaks, ...LOCAL, ...extra]) {
    if (rule.keywords?.length && !rule.keywords.some(k => lower.includes(k))) continue
    if (found.get(rule.kind)?.level === 'block') continue
    for (const m of text.matchAll(rule.re)) {
      const level = rule.judge(m, text)
      if (level === null) continue
      found.set(rule.kind, { kind: rule.kind, level, rule: rule.id })
      if (level === 'block') break
    }
  }
  if (found.size === 0 && [...text.matchAll(TOKEN)].some(([t]) => looksRandom(t)))
    found.set('posible clave', { kind: 'posible clave', level: 'warn', rule: 'entropia' })
  return [...found.values()]
}

// Lo que se frena (🔴). Mantiene la forma de antes: una lista de tipos.
export function detect(text: string): string[] {
  return scan(text).filter(f => f.level === 'block').map(f => f.kind)
}

// Lo que sólo se avisa (🟡).
export function warnings(text: string): string[] {
  return scan(text).filter(f => f.level === 'warn').map(f => f.kind)
}
