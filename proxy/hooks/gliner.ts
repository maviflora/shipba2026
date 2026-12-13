import type { EngineInterface } from 'claude-code'

// Pregunta al GLiNER local (gliner/servidor.py) qué datos sensibles ve por significado,
// por ejemplo "el sueldo de Juan es 2M". Corre en esta compu: nada va a la nube.
// Si no está prendido o tarda, devuelve [] y quedan las reglas.
export async function meaningOf($: EngineInterface, url: string, text: string): Promise<string[]> {
  if (url === '' || text.trim() === '') return []
  try {
    const res = await $.http.fetch(`${url}/detectar`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text: text.slice(0, 20000) }),
      timeoutMs: 3000,
    })
    if (!res.ok) return []
    const found = (JSON.parse(res.text) as { found?: { kind?: unknown }[] }).found ?? []
    return found.map(f => f.kind).filter((k): k is string => typeof k === 'string')
  } catch {
    return []
  }
}
