// Revisa un texto en esta computadora y dice qué tipo de dato sensible tiene.
// Devuelve sólo el tipo, nunca el dato.

const digits = (text: string) => text.replace(/\D/g, '')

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

// Claves que se reconocen por su formato.
const KNOWN_KEYS = new RegExp(
  [
    String.raw`\b[srp]k_(?:live|test)_[A-Za-z0-9]{16,}`, // Stripe
    String.raw`\bwhsec_[A-Za-z0-9]{16,}`, // webhooks de Stripe
    String.raw`\bsk-[A-Za-z0-9_-]{20,}`, // Anthropic, OpenAI
    String.raw`\bgh[pousr]_[A-Za-z0-9]{30,}`, // GitHub
    String.raw`\bgithub_pat_\w{30,}`,
    String.raw`\b(?:AKIA|ASIA)[A-Z0-9]{16}\b`, // AWS
    String.raw`\bAIza[A-Za-z0-9_-]{30,}`, // Google
    String.raw`\bxox[abeprs]-[A-Za-z0-9-]{10,}`, // Slack
    String.raw`\bAPP_USR-[A-Za-z0-9-]{20,}`, // Mercado Pago
    String.raw`\bglpat-[A-Za-z0-9_-]{20,}`, // GitLab
    String.raw`\beyJ[\w-]+\.[\w-]+\.[\w-]+`, // JWT
    String.raw`-----BEGIN [A-Z ]*PRIVATE KEY-----`,
  ].join('|'),
  'g',
)

// Secretos que se reconocen por cómo se los nombra: password=..., "mi clave es ...".
const NAMED_SECRET =
  /(?:contraseña|contrasena|password|passwd|pwd|clave|api[ _-]?key|secret|token)(?:[ _-](?:key|id|secreta|secreto|de \p{L}+))?["'`]?\s*(=|:|\bes\b|\bis\b)\s*["'`]?([^\s"'`,;]{6,})/giu

function isRealSecret(match: string) {
  const [, sign, raw = ''] = new RegExp(NAMED_SECRET.source, 'iu').exec(match) ?? []
  const value = raw.replace(/[.)\]!?]+$/, '')
  // Ejemplos y referencias, no valores: <tu-clave>, ${CLAVE}, process.env.CLAVE, ****
  if (value.length < 6 || /^(?:[<$*{[]|process\.env|os\.environ|x{4,}|\.{3})/i.test(value)) return false
  // "password=algo" alcanza. En una frase, el valor tiene que parecer una clave.
  return sign === '=' || /[\d!@#$%^&*_+]/.test(value)
}

const RULES: { kind: string; re: RegExp; check?: (match: string) => boolean }[] = [
  // Sólo en mayúsculas: es el sello de un documento, no la palabra en una charla.
  { kind: 'documento marcado CONFIDENCIAL', re: /(?<![A-ZÁÉÍÓÚÑ])CONFIDENCIAL(?:ES)?(?![A-ZÁÉÍÓÚÑ])/g },
  { kind: 'CUIT/CUIL', re: /(?<!\d)(?:20|2[3-7]|3[034])[- ]?\d{8}[- ]?\d(?!\d)/g, check: isCuit },
  { kind: 'tarjeta', re: /(?<!\d)\d(?:[ -]?\d){12,18}(?!\d)/g, check: isCard },
  { kind: 'clave de API o token', re: KNOWN_KEYS },
  { kind: 'contraseña o secreto', re: NAMED_SECRET, check: isRealSecret },
  // usuario:contraseña@servidor, como en la URL de una base de datos.
  { kind: 'contraseña en una URL', re: /\b[a-z][a-z0-9+.-]*:\/\/[^\s:@/]*:(?![<$*{])[^\s@/]+@/gi },
]

export function detect(text: string): string[] {
  return RULES.filter(({ re, check }) =>
    [...text.matchAll(re)].some(([match]) => check === undefined || check(match)),
  ).map(rule => rule.kind)
}
