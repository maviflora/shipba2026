import { authorizeUrl, isSlackReady } from '@/lib/slack'

export const dynamic = 'force-dynamic'

export function GET(request: Request) {
  if (!isSlackReady())
    return new Response('Falta configurar SLACK_CLIENT_ID y SLACK_CLIENT_SECRET (ver dashboard/README.md).', { status: 503 })
  // El state viaja a Slack y vuelve: si no coincide con la cookie, la vuelta no la inició este navegador.
  const state = crypto.randomUUID()
  return new Response(null, {
    status: 302,
    headers: {
      location: authorizeUrl(request, state),
      'set-cookie': `slack_state=${state}; Path=/api/slack; HttpOnly; SameSite=Lax; Max-Age=600`,
    },
  })
}
