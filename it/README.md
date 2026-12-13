# Despliegue por IT: un paso para toda la empresa

IT activa el proxy una sola vez y queda en todas las compus. El empleado no instala
nada, no configura nada y no lo puede apagar: la próxima vez que abre Claude Code, el
mod se baja solo, ya apuntando al dashboard y al Slack de IT.

Usa los [managed settings](https://code.claude.com/docs/en/plugins/org) de Claude Code,
la política que IT pone por encima de la configuración de cada usuario. Hay tres formas
de hacerla llegar; alcanza con una.

## 1. Consola de administración de Claude (sin tocar las compus)

Para organizaciones Team o Enterprise. En **Organization settings > Claude Code >
Managed settings** de claude.ai, pegar [`managed-settings.json`](managed-settings.json)
con la dirección del dashboard y el webhook de Slack completados. Hace falta el rol
Owner.

## 2. Con el MDM de siempre (Jamf, Kandji, Intune, Ansible)

El script escribe la política en la carpeta del sistema, en un archivo aparte que no
pisa otras políticas:

- Mac y Linux, como root:

      sudo SHIPBA_DASHBOARD_URL=https://dashboard.ejemplo.com \
        SHIPBA_SLACK_WEBHOOK_URL=https://hooks.slack.com/services/... sh it/deploy.sh

  Queda en `/Library/Application Support/ClaudeCode/managed-settings.d/` (Mac) o
  `/etc/claude-code/managed-settings.d/` (Linux).

- Windows, como administrador (por ejemplo, un script de plataforma de Intune):

      $env:SHIPBA_DASHBOARD_URL='https://dashboard.ejemplo.com'
      $env:SHIPBA_SLACK_WEBHOOK_URL='https://hooks.slack.com/services/...'
      powershell -ExecutionPolicy Bypass -File it\deploy.ps1

  Queda en `C:\Program Files\ClaudeCode\managed-settings.d\`.

## 3. Perfil de configuración de Mac

Las mismas claves de [`managed-settings.json`](managed-settings.json) en el dominio
`com.anthropic.claudecode`.

## Qué hace la política

- `extraKnownMarketplaces` registra este repo como catálogo de mods en cada compu.
- `enabledPlugins` instala y prende `proxy@shipba`. Como viene de IT, el empleado no lo
  puede apagar desde `/plugin`.
- `prependPlugins` lo marca como mod de la empresa y lo pone primero, antes que
  cualquier mod que instale el empleado, con la protección de Claude Code
  (`sec-default@builtin`) atrás.
- `pluginConfigs` fija `dashboardUrl` y `slackWebhookUrl` para todos. El nombre del
  empleado (`persona`) sigue siendo de cada uno: lo pone el
  [instalador](../README.md#instalación-en-un-paso) o `/plugin configure proxy@shipba`.
  Si queda vacío, el dashboard lo muestra como "Sin identificar".

`slackWebhookUrl` sólo va cuando el mod ya tiene esa opción: si el mod no la declara,
Claude Code puede no cargarlo. Los scripts la agregan sólo si se completa la variable; en la
consola, sacala del JSON hasta que el mod la tenga.

Para comprobarlo en una compu: abrir Claude Code y correr `/status` (tiene que aparecer
"Enterprise managed settings") y `/plugin` (aparece `proxy` instalado).
