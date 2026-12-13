# dashboard

Recibe cada bloqueo del mod `proxy` y lo muestra en vivo a IT Security.

    npm install && npm run build && npm start

Queda en http://localhost:3000. Para verlo dentro de Claude Code, con el servidor
levantado: `claude --plugin-dir ./proxy --plugin-dir ./panel-it` desde la raíz del
repo, y escribir `/panel`.

Guarda todo en memoria, así que se vacía al reiniciar, y no pide clave: es sólo para
uso local. Antes de publicarlo hacen falta una base de datos y autenticación.

## Avisos a Slack con "Add to Slack"

IT toca **Add to Slack** arriba a la derecha, elige el canal en Slack y listo: cada
bloqueo que llega al dashboard se publica ahí (quién, qué tipo de dato, por dónde y
cuándo; nunca el contenido). Nadie copia webhooks ni configura nada en las compus.

Se prepara una sola vez:

1. En https://api.slack.com/apps, **Create New App > From a manifest**, pegar
   [`slack-app-manifest.yml`](slack-app-manifest.yml) con la URL pública del dashboard
   (Slack pide https, así que tiene que estar publicado, por ejemplo en Vercel).
2. Copiar **Client ID** y **Client Secret** de la app a las variables de entorno
   `SLACK_CLIENT_ID` y `SLACK_CLIENT_SECRET` del dashboard. Si la URL pública no es la
   misma con la que se entra, ponerla en `PUBLIC_URL`.

Sin esas variables el botón no aparece. El canal conectado se guarda en memoria, como
los bloqueos: al reiniciar hay que volver a tocar el botón.
