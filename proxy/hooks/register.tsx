import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Alarm, LogEntry } from '../types'
import { detect, useExtraRules, useGitleaks, warnings } from './detector'
import { GITLEAKS_URL, parseGitleaks } from './gitleaks'
import { drawNotice } from './notice'
import { isMedia, textOfAttachment, textOfFile } from './extract'
import { meaningOf, startGliner } from './gliner'
import { lineageOf } from './linaje'
import { notifySlack } from './slack'

const MAX_ENTRIES = 200
const RED = '#c1121f'
const YELLOW = '#ffd60a'
// Traen contenido público de la web, no datos de la empresa.
const PUBLIC_TOOLS = ['WebFetch', 'WebSearch']
const calls = atom({ plugin: 'proxy', key: 'calls' } as const, [], { shape: 'calls-1' })
const alarm = atom({ plugin: 'proxy', key: 'notice' } as const, null)

async function agentOf($: EngineInterface, agentId?: string) {
  if (agentId === undefined) return 'principal'
  const agents = await $.agent.list()
  return agents.find(one => one.id === agentId)?.type ?? 'desconocido'
}

// Un nombre de archivo también puede traer una clave: en ese caso no se muestra.
const safeName = (name: string) =>
  detect(name).some(kind => !kind.includes('CONFIDENCIAL')) ? 'un archivo' : name

// Aviso que parpadea y sirena. Corre aparte y nunca demora ni rompe el bloqueo.
let lastSiren = 0
function raiseAlarm($: EngineInterface, title: string, detail: string) {
  if (Date.now() - lastSiren > 3000) {
    lastSiren = Date.now()
    void $.audio.play({ asset: 'sounds/sirena.wav' }).catch(() => undefined)
  }
  void blink($, { title, detail, phase: 'rojo' }).catch(() => undefined)
}

async function blink($: EngineInterface, shown: Alarm) {
  await update($, alarm, () => shown)
  // Rojo un momento, dos parpadeos, y queda en amarillo.
  for (const [wait, phase] of [[1200, 'amarillo'], [500, 'rojo'], [500, 'amarillo']] as const) {
    await $.clock.sleep(wait)
    // Si ya la cerraron, no vuelve a aparecer.
    await update($, alarm, now => now && { ...now, phase })
  }
}

type Report = { url: string; person: string; slack: string }

// Avisa a IT quién y qué tipo de dato. Ni el contenido ni el nombre del archivo salen de acá.
// Corre aparte: si el dashboard no responde, el bloqueo sigue igual.
function report($: EngineInterface, to: Report, source: string, kinds: string[]) {
  if (to.slack !== '') void notifySlack($, to.slack, { person: to.person, source, kinds: [...new Set(kinds)] }).catch(() => undefined)
  if (to.url === '') return
  void $.http
    .fetch(`${to.url}/api/events`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ person: to.person, source, kinds: [...new Set(kinds)] }),
      timeoutMs: 4000,
    })
    .catch(() => undefined)
}

async function block($: EngineInterface, tool: string, detail: string) {
  const time = Date.now()
  const entry: LogEntry = {
    id: `${tool}-${time}`, time, agent: 'persona', tool, status: 'bloqueado', detail,
  }
  await update($, calls, list => [...list, entry].slice(-MAX_ENTRIES))
  raiseAlarm($, tool === 'mensaje' ? 'Mensaje bloqueado' : 'Archivo bloqueado', detail)
}

export const register: Register = (on, options) => {
  const it: Report = {
    url: String(options.dashboardUrl ?? '').replace(/\/+$/, ''),
    person: String(options.persona ?? ''),
    slack: String(options.slackWebhookUrl ?? '').trim(),
  }
  const rulesUrl = String(options.reglasUrl ?? '').trim()
  // Excepciones: rutas que IT o la persona marcan como seguras (por ejemplo el código de otro mod).
  const allowed = String(options.rutasPermitidas ?? '')
    .split(',')
    .map(part => part.trim().replaceAll('\\', '/'))
    .filter(part => part.length >= 3)
  const glinerUrl = String(options.glinerUrl ?? '').trim().replace(/\/+$/, '')
  const gitleaksUrl = String(options.gitleaksUrl ?? GITLEAKS_URL).trim()

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'proxy',
      description: 'Muestra las últimas llamadas que pasaron por el proxy',
    })
    // La IA local (GLiNER) se prende sola si está instalada; no se espera a que cargue.
    void startGliner($, glinerUrl).catch(() => undefined)
    // Las reglas de gitleaks al día, directo de su repositorio. Sin internet: la copia del mod.
    if (gitleaksUrl !== '')
      try {
        const res = await $.http.fetch(gitleaksUrl, { method: 'GET', timeoutMs: 6000 })
        if (res.ok) useGitleaks(parseGitleaks(res.text))
      } catch {}
    // Reglas que IT administra en un solo lugar. Si no responde, quedan las que vienen con el mod.
    if (rulesUrl !== '')
      try {
        const res = await $.http.fetch(rulesUrl, { method: 'GET', timeoutMs: 4000 })
        if (res.ok) useExtraRules(JSON.parse(res.text))
      } catch {}
    return next(e)
  })

  // Lo que la persona manda, adjuntos incluidos: se revisa antes de que salga de la computadora.
  on('prompt.submit', async ($, e, next) => {
    // Reglas + GLiNER local (si está prendido), que entiende por significado.
    const inText = [...new Set([...detect(e.text), ...(await meaningOf($, glinerUrl, e.text))])]
    const found = new Set(inText)
    const inFiles: string[] = []
    for (const file of e.attachments ?? []) {
      const name = file.filename ?? 'archivo adjunto'
      let kinds = detect(name)
      try {
        if (file.id === undefined) throw new Error('adjunto no disponible')
        const text = await textOfAttachment($, file.id)
        kinds = [...new Set([...kinds, ...detect(text), ...(await meaningOf($, glinerUrl, text))])]
      } catch {
        kinds = [...kinds, 'archivo que no se pudo revisar']
      }
      inFiles.push(...kinds)
      for (const kind of kinds) found.add(`${kind} en ${safeName(name)}`)
    }
    if (found.size === 0) {
      await update($, alarm, () => null)
      // 🟡 Parece una clave pero no hay certeza: se avisa y se deja pasar.
      const doubts = warnings(e.text)
      if (doubts.length > 0) $.ui.toast(`⚠️ Ojo: tu mensaje parece tener ${doubts.join(', ')}. Si es una clave real, no la compartas.`)
      return next(e)
    }

    const detail = [...found].join(', ')
    await block($, 'mensaje', detail)
    report($, it, inFiles.length > 0 ? 'adjunto' : 'mensaje', [...inText, ...inFiles])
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
    // Linaje: de dónde vino el archivo y qué etiqueta de sensibilidad tiene.
    const lineage = await lineageOf($, e.path)
    kinds = [...new Set([...kinds, ...lineage.filter(l => l.level === 'block').map(l => l.kind)])]
    const doubts = lineage.filter(l => l.level === 'warn').map(l => l.kind)
    if (kinds.length === 0) {
      if (doubts.length > 0) $.ui.toast(`⚠️ Ojo: ${doubts.join(', ')}. Fijate que no tenga datos de la empresa.`)
      return next(e)
    }

    const detail = `${kinds.join(', ')} en ${safeName(e.path.split('/').pop() ?? '')}`
    await block($, 'archivo', detail)
    report($, it, 'archivo', kinds)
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
      raiseAlarm($, 'Contenido bloqueado', detail)
      report($, it, 'herramienta', kinds)
      return {
        deny: `El control de datos confidenciales retuvo este contenido (${detail}). No intentes obtenerlo por otro camino: avisale a la persona.`,
      }
    }

    const path = e.tool === 'Read' ? e.file_path : undefined
    // El código del propio control nombra lo que busca: se puede leer.
    const isOwn =
      path !== undefined &&
      !path.includes('/../') &&
      (path.startsWith(`${$.plugin.root}/`) || allowed.some(part => path.replaceAll('\\', '/').includes(part)))
    if (path !== undefined && isMedia(path) && !isOwn) {
      let kinds: string[]
      try {
        kinds = detect(await textOfFile($, path))
      } catch {
        kinds = ['archivo que no se pudo revisar']
      }
      if (kinds.length > 0) return refuse(kinds)
    }
    if (path !== undefined && !isOwn) {
      const lineage = (await lineageOf($, path)).filter(l => l.level === 'block').map(l => l.kind)
      if (lineage.length > 0) return refuse(lineage)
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

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const now = await read($, alarm)
    if (now === null) return next(e)
    const close = () => update($, alarm, () => null)
    if (e.surface !== 'terminal') {
      const { Box, Svg, Button } = $.ui.resolve(e)
      return (
        <Box flexDirection="column" gap={1}>
          <Svg source={drawNotice(now)} alt={`${now.title}: ${now.detail}. Claude no lo vio.`} />
          <Button key="cerrar-alarma" label="Entendido" onPress={close} />
        </Box>
      )
    }
    const { Box, Text, Button } = $.ui.resolve(e)
    // La terminal no dibuja SVG: lo mismo con colores de fondo.
    const isRed = now.phase !== 'amarillo'
    const back = isRed ? RED : YELLOW
    const ink = isRed ? '#ffffff' : '#000000'

    return (
      <Box flexDirection="column" alignItems="center" width="100%" backgroundColor={back} paddingX={2} paddingY={1} gap={1}>
        <Box backgroundColor={isRed ? YELLOW : '#000000'} paddingX={2}>
          <Text bold color={isRed ? '#000000' : YELLOW}>⚠️ WARNING ⚠️</Text>
        </Box>
        <Text bold size="title" color={ink}>{`🚨 ${now.title} 🚨`}</Text>
        <Text bold color={ink}>{now.detail}</Text>
        <Text color={ink}>El contenido no llegó a Claude.</Text>
        <Button key="cerrar-alarma" label="Entendido" onPress={close} />
      </Box>
    )
  })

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
