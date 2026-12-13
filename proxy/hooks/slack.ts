import type { EngineInterface } from 'claude-code'

// Publica cada bloqueo en un canal de Slack con un Incoming Webhook (`slackWebhookUrl`).
// Igual que el aviso al dashboard: quién, por dónde y qué tipo de dato. Nunca el contenido ni el nombre del archivo.

export type SlackAlert = { person: string; source: string; kinds: string[] }

const SOURCES: Record<string, string> = {
  mensaje: 'un mensaje',
  adjunto: 'un archivo adjunto',
  archivo: 'un archivo nombrado con @',
  herramienta: 'lo que trajo una herramienta de un agente',
}

export function slackPayload({ person, source, kinds }: SlackAlert, time = new Date()) {
  const who = person === '' ? 'Un empleado' : person
  const where = SOURCES[source] ?? source
  const when = time.toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', hour12: false })
  const what = kinds.join(', ')
  return {
    text: `🚨 ${who} casi filtra ${what} a Claude, en ${where}. Se frenó a tiempo.`,
    blocks: [
      { type: 'header', text: { type: 'plain_text', text: '🚨 Intento de filtración frenado', emoji: true } },
      {
        type: 'section',
        fields: [
          { type: 'mrkdwn', text: `*Quién*\n${who}` },
          { type: 'mrkdwn', text: `*Qué tipo de dato*\n${what}` },
          { type: 'mrkdwn', text: `*Por dónde*\n${where}` },
          { type: 'mrkdwn', text: `*Cuándo*\n${when}` },
        ],
      },
      { type: 'context', elements: [{ type: 'mrkdwn', text: '✅ No llegó a Claude' }] },
    ],
  }
}

export async function notifySlack($: EngineInterface, webhook: string, alert: SlackAlert) {
  await $.http.fetch(webhook, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(slackPayload(alert)),
    timeoutMs: 4000,
  })
}
