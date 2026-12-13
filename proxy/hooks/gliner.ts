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

// El instalador deja GLiNER en ~/.shipba/gliner. Al abrir Claude Code, si no está prendido,
// se prende en segundo plano (tarda unos segundos en cargar; mientras, quedan las reglas).
const START = [
  ['sh', '-c', 'd="$HOME/.shipba/gliner"; [ -x "$d/.venv/bin/python" ] || exit 1; nohup "$d/.venv/bin/python" "$d/servidor.py" >"$d/servidor.log" 2>&1 &'],
  ['powershell', '-NoProfile', '-Command',
    '$d = Join-Path $env:USERPROFILE ".shipba\\gliner"; $py = Join-Path $d ".venv\\Scripts\\python.exe"; if (-not (Test-Path $py)) { exit 1 }; Start-Process -WindowStyle Hidden -FilePath $py -ArgumentList (Join-Path $d "servidor.py")'],
]

export async function startGliner($: EngineInterface, url: string) {
  if (url === '') return
  try {
    const res = await $.http.fetch(`${url}/salud`, { method: 'GET', timeoutMs: 800 })
    if (res.ok) return
  } catch {}
  for (const argv of START) {
    try {
      const ran = await $.process.run(argv, { timeoutMs: 5000 })
      if (ran.exitCode === 0) return
    } catch {
      // Este sistema no tiene ese shell: se prueba el siguiente.
    }
  }
}
