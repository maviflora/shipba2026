// Formato de las reglas. Son datos: se pueden sumar desde un JSON (local o de una URL de IT)
// sin tocar el código del detector.

// 🔴 block: se frena. 🟡 warn: se avisa y se deja pasar.
export type Level = 'block' | 'warn'

// Reglas de claves y tokens con el formato de gitleaks.
export type SecretRule = {
  id: string
  regex: string
  // Palabras que tienen que aparecer (en minúscula) para probar la regla. Acelera y evita falsos positivos.
  keywords?: string[]
  // Entropía mínima del secreto: descarta valores "de ejemplo" como aaaaaaaa o 12345678.
  entropy?: number
  // Grupo de la expresión que tiene el secreto. 0 o ausente: el primer grupo con algo.
  secretGroup?: number
}

// Reglas propias: datos personales, sellos de documentos, palabras clave de la empresa.
export type DataRule = {
  kind: string
  regex: string
  flags?: string
  level?: Level
  keywords?: string[]
  // Validador opcional, por nombre: ver VALIDATORS en detector.ts.
  check?: 'luhn' | 'cuit' | 'cbu' | 'secreto-con-nombre'
  // Contexto: palabras que tienen que estar cerca (a `window` caracteres, 80 por defecto) para
  // tener certeza. Sin ellas la regla baja a 🟡 (`withoutContext: 'warn'`) o no salta ('skip').
  context?: string[]
  window?: number
  withoutContext?: 'warn' | 'skip'
}
