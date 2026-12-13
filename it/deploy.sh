#!/bin/sh
# Activa el proxy en esta compu para todos sus usuarios, con los managed settings de
# Claude Code. Pensado para que IT lo empuje con su MDM (Jamf, Kandji, Intune para Mac,
# Ansible...) o lo corra a mano con sudo:
#
#   sudo SHIPBA_DASHBOARD_URL=https://... SHIPBA_SLACK_WEBHOOK_URL=https://hooks.slack.com/... sh it/deploy.sh
#
# Escribe un archivo aparte en managed-settings.d/, así no pisa otras políticas de IT.
# El empleado no tiene que hacer nada: la próxima vez que abre Claude Code, el mod se
# instala solo y no lo puede apagar.
set -eu

case "$(uname -s)" in
  Darwin) dir="/Library/Application Support/ClaudeCode" ;;
  *) dir="/etc/claude-code" ;;
esac
dir="${SHIPBA_MANAGED_DIR:-$dir}"
source_repo="${SHIPBA_REPO:-maviflora/shipba2026}"

json() { printf '"%s"' "$(printf '%s' "$1" | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g' | tr -d '\n\r')"; }

options="\"dashboardUrl\": $(json "${SHIPBA_DASHBOARD_URL:-}")"
# Sólo si hay webhook: si el mod todavía no declara la opción, puede no cargar.
if [ -n "${SHIPBA_SLACK_WEBHOOK_URL:-}" ]; then
  options="$options, \"slackWebhookUrl\": $(json "$SHIPBA_SLACK_WEBHOOK_URL")"
fi

mkdir -p "$dir/managed-settings.d"
file="$dir/managed-settings.d/50-shipba-proxy.json"
umask 022
cat > "$file" <<JSON
{
  "extraKnownMarketplaces": {
    "shipba": {
      "source": { "source": "github", "repo": "$source_repo" },
      "autoUpdate": true
    }
  },
  "enabledPlugins": { "proxy@shipba": true },
  "prependPlugins": ["proxy@shipba", "sec-default@builtin"],
  "pluginConfigs": {
    "proxy@shipba": { "options": { $options } }
  }
}
JSON
echo "Listo: $file"
echo "En cada usuario, el proxy se instala solo la próxima vez que abra Claude Code."
