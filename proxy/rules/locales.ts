// Reglas propias, como datos. IT puede sumar más con `reglasUrl` (un JSON con este mismo formato).
import type { DataRule } from './tipos'

export const LOCALES: DataRule[] = [
  // Sólo en mayúsculas: es el sello de un documento, no la palabra en una charla.
  { kind: 'documento marcado CONFIDENCIAL', regex: String.raw`(?<![A-ZÁÉÍÓÚÑ])CONFIDENCIAL(?:ES)?(?![A-ZÁÉÍÓÚÑ])` },
  { kind: 'CUIT/CUIL', regex: String.raw`(?<!\d)(?:20|2[3-7]|3[034])[- ]?\d{8}[- ]?\d(?!\d)`, check: 'cuit' },
  { kind: 'tarjeta', regex: String.raw`(?<!\d)\d(?:[ -]?\d){12,18}(?!\d)`, check: 'luhn' },
  // Con contexto: el número solo no alcanza, tienen que aparecer palabras que lo confirmen cerca.
  { kind: 'CBU', regex: String.raw`(?<!\d)\d{22}(?!\d)`, check: 'cbu', context: ['cbu', 'cvu', 'transfer', 'cuenta', 'alias'], withoutContext: 'warn' },
  { kind: 'DNI', regex: String.raw`(?<![\d.])\d{1,2}\.?\d{3}\.?\d{3}(?![\d.])`, context: ['dni', 'documento', 'd.n.i'], window: 30, withoutContext: 'skip' },
  {
    kind: 'dato de RR.HH. (sueldo)',
    regex: String.raw`(?:[$€]|usd|ars|u\$s)?\s?\d[\d.,]*\s?(?:k|m|mil|millones|lucas|usd|ars|pesos|d[oó]lares)?\b`,
    flags: 'i',
    context: ['sueldo', 'salario', 'remuneración', 'remuneracion', 'cobra', 'bono', 'aumento', 'liquidación'],
    window: 40,
    withoutContext: 'skip',
  },
  {
    kind: 'dato de salud',
    regex: String.raw`\b(?:diagn[oó]stico|licencia m[eé]dica|certificado m[eé]dico|tratamiento|embarazo|psiqui[aá]tric\w*|oncol[oó]gic\w*)\b`,
    flags: 'i',
    context: ['empleado', 'empleada', 'legajo', 'colaborador', 'de juan', 'de laura', 'rrhh', 'rr.hh'],
    window: 120,
    withoutContext: 'skip',
  },
  // Formatos de claves más permisivos que gitleaks (que pide el largo exacto): mejor frenar de más.
  ...[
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
  ].map(regex => ({ kind: 'clave de API o token', regex })),
  {
    // password=..., "mi clave es ...", "client_secret": "..."
    kind: 'contraseña o secreto',
    regex: String.raw`(?:contraseña|contrasena|password|passwd|pwd|clave|api[ _-]?key|secret|token)(?:[ _-](?:key|id|secreta|secreto|de \p{L}+))?["'\x60]?\s*(=|:|\bes\b|\bis\b)\s*["'\x60]?([^\s"'\x60,;]{6,})`,
    flags: 'iu',
    check: 'secreto-con-nombre',
  },
  // usuario:contraseña@servidor, como en la URL de una base de datos.
  { kind: 'contraseña en una URL', regex: String.raw`\b[a-z][a-z0-9+.-]*:\/\/[^\s:@/]*:(?![<$*{])[^\s@/]+@`, flags: 'i' },
]
