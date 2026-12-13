# proxy (nombre provisorio)

Mod de Claude Code que funciona como proxy: cada llamada a una herramienta, del
Claude principal o de un subagente, pasa por él y queda registrada con hora,
agente, herramienta y resultado. Lo que trae una
herramienta (un archivo, un comando) se revisa antes de que Claude lo lea.

Los mensajes de la persona se revisan en su computadora (`hooks/detector.ts`) y no
se envían si traen el sello CONFIDENCIAL en mayúsculas, un CUIT/CUIL, una tarjeta o
una contraseña,
clave de API, token u otro secreto. También se lee el contenido de los
adjuntos y de los archivos nombrados con @: PDF (incluso escaneado), imágenes, Word,
Excel, PowerPoint y texto. Lo que no se puede leer no se envía. La lectura usa
herramientas de macOS, así que por ahora sólo funciona en Mac.

`/proxy` muestra las últimas 20 llamadas. El código está en `hooks/register.tsx`.

Cada bloqueo muestra un cartel rojo que parpadea sobre el cuadro de mensaje, una
notificación y una sirena (`sounds/sirena.wav`).

## Aviso a Slack

Cada bloqueo también se publica en un canal de Slack (sólo el tipo de dato, nunca el dato).

1. En Slack: https://api.slack.com/apps → Create New App → From scratch → Incoming Webhooks → activar → Add New Webhook to Workspace → elegir el canal.
2. Copiar la URL (`https://hooks.slack.com/services/...`) y hacer una de estas dos:
   - `export SLACK_WEBHOOK_URL=https://hooks.slack.com/services/...` antes de abrir Claude Code, o
   - guardarla en `proxy/.slack-webhook` (no se sube a git).

Sin URL, el mod funciona igual y no avisa. Usa `curl`, que ya viene en macOS.
