import type { EngineInterface } from 'claude-code'

import { BLOCKED_LABELS, ORIGINS } from '../rules/linaje'
import type { Level } from '../rules/tipos'

export type Lineage = { kind: string; level: Level }

async function out($: EngineInterface, argv: string[]) {
  try {
    const ran = await $.process.run(argv, { timeoutMs: 5000 })
    // unzip sale con 11 si falta una de las partes pedidas.
    return ran.exitCode === 0 || ran.exitCode === 11 ? ran.stdout : ''
  } catch {
    return ''
  }
}

// De dónde se bajó el archivo. macOS lo guarda en la metadata (kMDItemWhereFroms) al descargarlo.
async function whereFrom($: EngineInterface, path: string) {
  return out($, ['mdls', '-raw', '-name', 'kMDItemWhereFroms', path])
}

// Las etiquetas de sensibilidad de Microsoft viajan dentro de los .docx, .xlsx y .pptx.
export function labelsIn(customXml: string) {
  return [...customXml.matchAll(/name="MSIP_Label_[^"]*_Name"[^>]*>\s*<vt:lpwstr>([^<]+)</g)].map(([, name]) => name!.trim())
}

// Revisa el origen y las etiquetas del archivo, no su contenido. Lo que no se puede leer no suma nada.
export async function lineageOf($: EngineInterface, path: string): Promise<Lineage[]> {
  const found = new Map<string, Lineage>()
  const sources = `${await whereFrom($, path)}\n${path}`.toLowerCase()
  for (const origin of ORIGINS)
    if (sources.includes(origin.match) && found.get(origin.kind)?.level !== 'block')
      found.set(origin.kind, { kind: origin.kind, level: origin.level })

  if (/\.(?:docx|xlsx|pptx)$/i.test(path))
    for (const label of labelsIn(await out($, ['unzip', '-p', path, 'docProps/custom.xml'])))
      if (BLOCKED_LABELS.some(blocked => label.toLowerCase().includes(blocked)))
        found.set(`etiqueta ${label}`, { kind: `etiqueta de sensibilidad "${label}"`, level: 'block' })

  return [...found.values()]
}
