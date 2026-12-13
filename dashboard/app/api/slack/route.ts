import { isSlackReady, slackLink } from '@/lib/slack'

export const dynamic = 'force-dynamic'

// Para el botón del dashboard. Nunca devuelve la URL del webhook.
export function GET() {
  const link = slackLink()
  return Response.json({ ready: isSlackReady(), channel: link?.channel ?? null, team: link?.team ?? null })
}
