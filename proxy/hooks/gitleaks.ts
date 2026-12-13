// Usa las reglas de gitleaks directo de su repositorio: cuando gitleaks suma un formato
// de clave nuevo, el mod lo toma solo. Si no hay internet, quedan las de rules/gitleaks.ts.
import type { SecretRule } from '../rules/tipos'

export const GITLEAKS_URL = 'https://raw.githubusercontent.com/gitleaks/gitleaks/master/config/gitleaks.toml'

// Lee del TOML de gitleaks sólo lo que usa el detector: id, regex, keywords, entropy y secretGroup.
export function parseGitleaks(toml: string): SecretRule[] {
  const rules: SecretRule[] = []
  for (const block of toml.split(/^\[\[rules\]\]\s*$/m).slice(1)) {
    // Lo que viene después de un encabezado [...] (las excepciones de la regla) no se usa.
    const own = block.split(/^\[/m)[0] ?? ''
    const id = /^id\s*=\s*"([^"]+)"/m.exec(own)?.[1]
    const regex = /^regex\s*=\s*'''([\s\S]*?)'''/m.exec(own)?.[1]
    if (id === undefined || regex === undefined) continue
    const rule: SecretRule = { id, regex: toJsRegex(regex) }
    const keywords = /^keywords\s*=\s*\[([\s\S]*?)\]/m.exec(own)?.[1]
    if (keywords) rule.keywords = [...keywords.matchAll(/"([^"]*)"/g)].map(([, k]) => k!.toLowerCase())
    const entropy = /^entropy\s*=\s*([\d.]+)/m.exec(own)?.[1]
    if (entropy) rule.entropy = Number(entropy)
    const group = /^secretGroup\s*=\s*(\d+)/m.exec(own)?.[1]
    if (group) rule.secretGroup = Number(group)
    rules.push(rule)
  }
  return rules
}

// JavaScript no entiende (?i) en el medio de una expresión, como Go: esas partes se expanden
// a mano ([aA][bB]...) para que la expresión ande igual sin banderas.
function foldClass(body: string) {
  let out = ''
  let extra = ''
  for (let i = 0; i < body.length; ) {
    const c = body[i]!
    if (c === '\\') { out += body.slice(i, i + 2); i += 2; continue }
    const end = body[i + 2]
    if (i + 2 < body.length && body[i + 1] === '-' && end !== '\\') {
      out += body.slice(i, i + 3)
      if (/[a-z]/i.test(c) && /[a-z]/i.test(end!) && (c === c.toLowerCase()) === (end === end!.toLowerCase()))
        extra += `${swap(c)}-${swap(end!)}`
      i += 3
      continue
    }
    out += c
    if (/[a-z]/i.test(c)) extra += swap(c)
    i++
  }
  return extra + out
}
const swap = (c: string) => (c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase())

export function toJsRegex(source: string) {
  const rx = source.replaceAll('(?s:.)', String.raw`[\s\S]`)
  const out: string[] = []
  const stack: boolean[] = []
  let ci = false
  for (let i = 0; i < rx.length; ) {
    const c = rx[i]!
    if (c === '\\') {
      let esc = rx.slice(i, i + 2)
      if (esc === '\\z') esc = '$'
      else if (esc === '\\A') esc = '^'
      out.push(esc)
      i += 2
      continue
    }
    if (c === '[') {
      let j = i + 1
      if (rx[j] === '^') j++
      if (rx[j] === ']') j++
      while (j < rx.length && rx[j] !== ']') j += rx[j] === '\\' ? 2 : 1
      let body = rx.slice(i + 1, j)
      const negated = body.startsWith('^')
      if (negated) body = body.slice(1)
      if (ci) body = foldClass(body)
      out.push(`[${negated ? '^' : ''}${body}]`)
      i = j + 1
      continue
    }
    if (rx.startsWith('(?i)', i)) { ci = true; i += 4; continue }
    if (rx.startsWith('(?-i)', i)) { ci = false; i += 5; continue }
    const mod = /^\(\?(-?)i:/.exec(rx.slice(i, i + 5))
    if (mod) { stack.push(ci); ci = mod[1] !== '-'; out.push('(?:'); i += mod[0].length; continue }
    if (c === '(') {
      stack.push(ci)
      const named = /^\(\?P?<(\w+)>/.exec(rx.slice(i, i + 40))
      if (named) { out.push(`(?<${named[1]}>`); i += named[0].length; continue }
      if (rx.startsWith('(?:', i)) { out.push('(?:'); i += 3; continue }
      out.push('(')
      i++
      continue
    }
    if (c === ')') { ci = stack.pop() ?? ci; out.push(')'); i++; continue }
    out.push(ci && /[a-z]/i.test(c) ? `[${c.toLowerCase()}${c.toUpperCase()}]` : c)
    i++
  }
  return out.join('')
}
