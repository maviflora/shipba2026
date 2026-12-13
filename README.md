# shipba2026

Proxy de datos confidenciales para Claude Code: frena CUITs, tarjetas, claves y
documentos CONFIDENCIAL antes de que lleguen a Claude, y avisa a IT.

## Instalación en un paso

Mac y Linux:

    curl -fsSL https://raw.githubusercontent.com/maviflora/shipba2026/main/install.sh | sh

Windows (PowerShell):

    irm https://raw.githubusercontent.com/maviflora/shipba2026/main/install.ps1 | iex

El instalador agrega este repo como catálogo de mods de Claude Code, instala
`proxy` y `panel-it`, y pregunta tres cosas: tu nombre y área, la dirección del
dashboard de IT y el webhook de Slack (opcional). Después hay que abrir o reiniciar
Claude Code. Necesita Claude Code 2.1.286 o posterior.

Para que IT lo corra sin preguntas, las respuestas van por variables:

    curl -fsSL https://raw.githubusercontent.com/maviflora/shipba2026/main/install.sh | \
      SHIPBA_PERSONA="Laura (Marketing)" SHIPBA_DASHBOARD_URL=https://dashboard.ejemplo.com \
      SHIPBA_SLACK_WEBHOOK_URL=https://hooks.slack.com/services/... sh

`SHIPBA_PANEL=0` instala sólo el proxy, sin el panel de IT.

Para activarlo en todas las compus de la empresa de una vez, sin que el empleado haga
nada: [`it/`](it/README.md).

A mano, desde Claude Code: `/plugin marketplace add maviflora/shipba2026` y
`/plugin install proxy@shipba`.

## Qué hay

- [`proxy/`](proxy/README.md): el mod que revisa todo lo que se manda a Claude.
- [`panel-it/`](panel-it/README.md): el dashboard de IT dentro de Claude Code.
- [`dashboard/`](dashboard/README.md): el servidor que recibe los bloqueos.
