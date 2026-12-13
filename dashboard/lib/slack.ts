import { SOURCES, type BlockEvent } from '@/lib/events'

// "Add to Slack": IT toca el botón, Slack pregunta en qué canal publicar y devuelve un
// webhook para ese canal. El dashboard lo guarda y reenvía ahí cada bloqueo, así nadie
// copia URLs ni las pega en cada compu.

export type SlackLink = { url: string; channel: string; team: string }

// En memoria, como los bloqueos: se pierde al reiniciar. En Vercel, a Upstash Redis.
const store = globalThis as unknown as { slackLink?: SlackLink }

export const slackLink = () => store.slackLink ?? null
export const isSlackReady = () => Boolean(process.env.SLACK_CLIENT_ID && process.env.SLACK_CLIENT_SECRET)

export function linkSlack(link: SlackLink) {
  store.slackLink = link
}

// La dirección pública del dashboard, que Slack usa para volver después de "Permitir".
export function callbackUrl(request: Request) {
  const base = process.env.PUBLIC_URL ?? new URL(request.url).origin
  return `${base.replace(/\/+$/, '')}/api/slack/callback`
}

export function authorizeUrl(request: Request, state: string) {
  const url = new URL('https://slack.com/oauth/v2/authorize')
  url.searchParams.set('client_id', process.env.SLACK_CLIENT_ID ?? '')
  url.searchParams.set('scope', 'incoming-webhook')
  url.searchParams.set('redirect_uri', callbackUrl(request))
  url.searchParams.set('state', state)
  return url.toString()
}

export async function exchangeCode(request: Request, code: string): Promise<SlackLink> {
  const response = await fetch('https://slack.com/api/oauth.v2.access', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.SLACK_CLIENT_ID ?? '',
      client_secret: process.env.SLACK_CLIENT_SECRET ?? '',
      code,
      redirect_uri: callbackUrl(request),
    }),
  })
  const answer = await response.json()
  if (!answer.ok || !answer.incoming_webhook?.url) throw new Error(answer.error ?? 'Slack no devolvió un webhook')
  return { url: answer.incoming_webhook.url, channel: answer.incoming_webhook.channel ?? '', team: answer.team?.name ?? '' }
}

const WHERE: Record<string, string> = {
  mensaje: 'un mensaje',
  adjunto: 'un archivo adjunto',
  archivo: 'un archivo nombrado con @',
  herramienta: 'lo que trajo una herramienta de un agente',
}

// Quién, por dónde y qué tipo de dato. Nunca el contenido ni el nombre del archivo.
export function slackMessage({ person, source, kinds, time }: BlockEvent) {
  const where = WHERE[source] ?? SOURCES[source]
  const when = new Date(time).toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', hour12: false })
  const what = kinds.join(', ')
  return {
    text: `🚨 ${person} casi filtra ${what} a Claude, en ${where}. Se frenó a tiempo.`,
    blocks: [
      { type: 'header', text: { type: 'plain_text', text: '🚨 Intento de filtración frenado', emoji: true } },
      {
        type: 'section',
        fields: [
          { type: 'mrkdwn', text: `*Quién*\n${person}` },
          { type: 'mrkdwn', text: `*Qué tipo de dato*\n${what}` },
          { type: 'mrkdwn', text: `*Por dónde*\n${where}` },
          { type: 'mrkdwn', text: `*Cuándo*\n${when}` },
        ],
      },
      { type: 'context', elements: [{ type: 'mrkdwn', text: '✅ No llegó a Claude' }] },
    ],
  }
}

// Corre después de responder: si Slack no responde, el bloqueo queda igual en el dashboard.
export async function notifySlack(event: BlockEvent) {
  const link = slackLink()
  if (link === null) return
  await fetch(link.url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(slackMessage(event)),
    signal: AbortSignal.timeout(4000),
  }).catch(() => undefined)
}
