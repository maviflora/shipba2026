import type { EngineInterface } from 'claude-code'

// Manda a un canal de Slack un aviso de cada bloqueo, con un Incoming Webhook.
// El aviso dice qué tipo de dato se frenó, nunca el dato.
//
// La URL del webhook se toma de la variable SLACK_WEBHOOK_URL o, si no está,
// del archivo `.slack-webhook` en la carpeta del mod (está en .gitignore).
// Sin URL no se manda nada.

export type SlackAlert = { title: string; detail: string; agent: string }

// La URL y el usuario los pone el shell: el texto viaja por stdin, así nada se interpreta como comando.
const SEND = `
url="\${SLACK_WEBHOOK_URL:-$(cat "$1/.slack-webhook" 2>/dev/null)}"
[ -n "$url" ] || exit 0
who="$(id -un 2>/dev/null | tr -cd 'A-Za-z0-9._-')@$(hostname -s 2>/dev/null | tr -cd 'A-Za-z0-9._-')"
sed "s/__QUIEN__/$who/" | curl -sS -m 8 -X POST -H 'Content-Type: application/json' --data-binary @- "$url"
`

export function slackPayload({ title, detail, agent }: SlackAlert, time = new Date()) {
  const when = time.toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', hour12: false })
  const text = `🚨 ${title}: ${detail}`
  return JSON.stringify({
    text,
    blocks: [
      { type: 'header', text: { type: 'plain_text', text: `🚨 ${title}`, emoji: true } },
      {
        type: 'section',
        fields: [
          { type: 'mrkdwn', text: `*Qué se frenó*\n${detail}` },
          { type: 'mrkdwn', text: `*Quién*\n__QUIEN__ (${agent})` },
          { type: 'mrkdwn', text: `*Cuándo*\n${when}` },
          { type: 'mrkdwn', text: '*Resultado*\nNo llegó a Claude ✅' },
        ],
      },
    ],
  })
}

export async function notifySlack($: EngineInterface, alert: SlackAlert) {
  await $.process.run(['sh', '-c', SEND, 'slack', $.plugin.root], {
    stdin: slackPayload(alert),
    timeoutMs: 10000,
  })
}
