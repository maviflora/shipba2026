import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { LogEntry } from '../types'
import { detect } from './detector'
import { isMedia, textOfAttachment, textOfFile } from './extract'

const MAX_ENTRIES = 200
// Traen contenido público de la web, no datos de la empresa.
const PUBLIC_TOOLS = ['WebFetch', 'WebSearch']
const calls = atom({ plugin: 'proxy', key: 'calls' } as const, [], { shape: 'calls-1' })

async function agentOf($: EngineInterface, agentId?: string) {
  if (agentId === undefined) return 'principal'
  const agents = await $.agent.list()
  return agents.find(one => one.id === agentId)?.type ?? 'desconocido'
}

// Un nombre de archivo también puede traer una clave: en ese caso no se muestra.
const safeName = (name: string) =>
  detect(name).some(kind => !kind.includes('CONFIDENCIAL')) ? 'un archivo' : name

async function block($: EngineInterface, tool: string, detail: string) {
  const time = Date.now()
  const entry: LogEntry = {
    id: `${tool}-${time}`, time, agent: 'persona', tool, status: 'bloqueado', detail,
  }
  await update($, calls, list => [...list, entry].slice(-MAX_ENTRIES))
  $.ui.toast(`🚨 Bloqueado: ${detail}`)
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'proxy',
      description: 'Muestra las últimas llamadas que pasaron por el proxy',
    })
    return next(e)
  })

  // Lo que la persona manda, adjuntos incluidos: se revisa antes de que salga de la computadora.
  on('prompt.submit', async ($, e, next) => {
    const found = new Set(detect(e.text))
    for (const file of e.attachments ?? []) {
      const name = file.filename ?? 'archivo adjunto'
      let kinds = detect(name)
      try {
        if (file.id === undefined) throw new Error('adjunto no disponible')
        kinds = [...kinds, ...detect(await textOfAttachment($, file.id))]
      } catch {
        kinds = [...kinds, 'archivo que no se pudo revisar']
      }
      for (const kind of kinds) found.add(`${kind} en ${safeName(name)}`)
    }
    if (found.size === 0) return next(e)

    const detail = [...found].join(', ')
    await block($, 'mensaje', detail)
    return { drop: `🚨 No se envió. Tu mensaje contiene: ${detail}. Sacá ese dato y volvé a intentar.` }
  }).catch(($, e, next) =>
    next.called ? next(e) : { drop: 'No se envió: falló el control de datos confidenciales.' },
  )

  // Archivos nombrados con @: Claude Code los lee y los suma al mensaje.
  on('prompt.mention', async ($, e, next) => {
    let kinds = detect(e.path)
    try {
      kinds = [...new Set([...kinds, ...detect(await textOfFile($, e.path))])]
    } catch {
      kinds = [...kinds, 'archivo que no se pudo revisar']
    }
    if (kinds.length === 0) return next(e)

    const detail = `${kinds.join(', ')} en ${safeName(e.path.split('/').pop() ?? '')}`
    await block($, 'archivo', detail)
    return { deny: `No se adjuntó el archivo: ${detail}.` }
  }).catch(($, e, next) =>
    next.called ? next(e) : { deny: 'No se adjuntó: falló el control de datos confidenciales.' },
  )

  // Toda llamada a una herramienta, de Claude o de un subagente, pasa por acá.
  // Lo que trajo se revisa antes de que Claude lo lea.
  on('tool.call', async ($, e, next) => {
    const entry: LogEntry = {
      id: `${e.tool_use_id}`,
      time: Date.now(),
      agent: await agentOf($, e.agentId),
      tool: e.tool,
      status: 'en curso',
    }
    await update($, calls, list => [...list, entry].slice(-MAX_ENTRIES))
    const settle = (status: LogEntry['status'], detail?: string) =>
      update($, calls, list =>
        list.map(one => (one.id === entry.id ? { ...one, status, detail } : one)),
      )
    const refuse = async (kinds: string[]) => {
      const detail = [...new Set(kinds)].join(', ')
      await settle('bloqueado', detail)
      $.ui.toast(`🚨 Bloqueado: ${detail}`)
      return {
        deny: `El control de datos confidenciales retuvo este contenido (${detail}). No intentes obtenerlo por otro camino: avisale a la persona.`,
      }
    }

    const path = e.tool === 'Read' ? e.file_path : undefined
    // El código del propio control nombra lo que busca: se puede leer.
    const isOwn = path !== undefined && path.startsWith(`${$.plugin.root}/`) && !path.includes('/../')
    if (path !== undefined && isMedia(path) && !isOwn) {
      let kinds: string[]
      try {
        kinds = detect(await textOfFile($, path))
      } catch {
        kinds = ['archivo que no se pudo revisar']
      }
      if (kinds.length > 0) return refuse(kinds)
    }

    const ran = await next(e)
    if (ran.deny !== undefined) {
      await settle('rechazada')
      return ran
    }
    if (!isOwn && !PUBLIC_TOOLS.includes(e.tool)) {
      const seen = [ran.text ?? JSON.stringify(ran.result) ?? '', ...(ran.context ?? [])].join('\n')
      const kinds = detect(seen)
      if (kinds.length > 0) return refuse(kinds)
    }

    const status = ran.isError === true ? 'error' : 'ok'
    await settle(status)
    $.ui.status(`proxy: ${entry.agent} → ${entry.tool} (${status})`)
    return ran
  }).catch(() => ({ deny: 'Contenido retenido: falló el control de datos confidenciales.' }))

  on('command.run', { command: 'proxy' }, async $ => {
    const list = await read($, calls)
    if (list.length === 0) return { text: 'Todavía no pasó ninguna llamada.' }
    return {
      text: list
        .slice(-20)
        .map(one => `${new Date(one.time).toTimeString().slice(0, 8)}  ${one.agent} → ${one.tool}  ${one.status}${one.detail ? ` (${one.detail})` : ''}`)
        .join('\n'),
    }
  })
}
