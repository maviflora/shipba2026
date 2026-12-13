#!/bin/sh
# Instala el mod "proxy" (y el panel de IT) en Claude Code con un solo comando:
#
#   curl -fsSL https://raw.githubusercontent.com/maviflora/shipba2026/main/install.sh | sh
#
# Pregunta el nombre del empleado, el dashboard de IT y el webhook de Slack.
# Para no preguntar nada (por ejemplo desde un script de IT), pasalos por variables:
#
#   curl -fsSL .../install.sh | SHIPBA_PERSONA="Laura (Marketing)" \
#     SHIPBA_DASHBOARD_URL=https://... SHIPBA_SLACK_WEBHOOK_URL=https://hooks.slack.com/... sh
#
# También instala la IA local (GLiNER) en ~/.shipba/gliner: corre en la compu, nada va a la nube.
# SHIPBA_GLINER=0 la saltea (el mod sigue con las reglas).
# SHIPBA_PANEL=0 no instala el panel de IT. SHIPBA_MARKETPLACE cambia de dónde se baja
# (por defecto este repo de GitHub; sirve una ruta local para probar).
set -eu

MARKETPLACE_SOURCE="${SHIPBA_MARKETPLACE:-maviflora/shipba2026}"
MARKETPLACE=shipba

say() { printf '%s\n' "$*"; }
fail() { printf 'Error: %s\n' "$*" >&2; exit 1; }

if ! command -v claude >/dev/null 2>&1; then
  fail "no encontré Claude Code. Instalalo primero con:
  curl -fsSL https://claude.ai/install.sh | bash
y volvé a correr este comando."
fi

# Con "curl | sh" la entrada es el script, así que las preguntas se leen de la terminal.
ask() { # ask VARIABLE "Pregunta" "valor por defecto"
  eval "current=\${$1:-}"
  if [ -n "$current" ]; then return; fi
  answer=""
  if [ -r /dev/tty ] && [ -z "${SHIPBA_NO_PROMPT:-}" ]; then
    if [ -n "$3" ]; then printf '%s [%s]: ' "$2" "$3" >/dev/tty; else printf '%s: ' "$2" >/dev/tty; fi
    IFS= read -r answer </dev/tty || answer=""
  fi
  [ -n "$answer" ] || answer="$3"
  eval "$1=\$answer"
}

# Escapa un texto para meterlo entre comillas en JSON.
json() { printf '"%s"' "$(printf '%s' "$1" | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g' | tr -d '\n\r')"; }

say "Instalando el proxy de datos confidenciales para Claude Code..."
say ""
ask SHIPBA_PERSONA "Tu nombre y área (lo ve IT), por ejemplo Laura (Marketing)" ""
ask SHIPBA_DASHBOARD_URL "Dirección del dashboard de IT" "http://127.0.0.1:3000"
ask SHIPBA_SLACK_WEBHOOK_URL "Webhook de Slack para avisar a IT (Enter para saltear)" ""

say ""
say "1/4 Agregando el catálogo de mods ($MARKETPLACE_SOURCE)..."
if claude plugin marketplace list 2>/dev/null | grep -q "$MARKETPLACE"; then
  claude plugin marketplace update "$MARKETPLACE" >/dev/null 2>&1 || true
else
  claude plugin marketplace add "$MARKETPLACE_SOURCE" || fail "no pude agregar el catálogo de mods."
fi

plugins="proxy"
[ "${SHIPBA_PANEL:-1}" = "0" ] || plugins="proxy panel-it"

say "2/4 Instalando: $plugins..."
for p in $plugins; do
  claude plugin install "$p@$MARKETPLACE" >/dev/null || fail "no pude instalar $p."
done

say "3/4 Preparando la configuración..."
# Sólo se mandan las opciones que el mod declara: una opción desconocida hace fallar todo.
configure() { # configure PLUGIN clave valor [clave valor ...]
  plugin="$1"; shift
  schema="$(claude plugin configure "$plugin@$MARKETPLACE" --json 2>/dev/null || true)"
  body=""
  while [ $# -ge 2 ]; do
    # Vacía: no se toca, así volver a correr el instalador no borra lo que ya estaba.
    if [ -z "$2" ]; then shift 2; continue; fi
    if printf '%s' "$schema" | grep -q "\"$1\""; then
      [ -z "$body" ] || body="$body,"
      body="$body\"$1\":$(json "$2")"
    else
      say "  (esta versión de $plugin todavía no tiene la opción $1, la salteo)"
    fi
    shift 2
  done
  printf '{%s}\n' "$body" | claude plugin configure "$plugin@$MARKETPLACE" --values-stdin >/dev/null \
    || fail "no pude guardar la configuración de $plugin."
}

# IA local: GLiNER en un entorno de Python propio, con el modelo ya bajado.
GLINER_URL=""
GLINER_DIR="$HOME/.shipba/gliner"
RAW="https://raw.githubusercontent.com/${SHIPBA_REPO:-maviflora/shipba2026}/${SHIPBA_BRANCH:-main}/proxy/gliner"
if [ "${SHIPBA_GLINER:-1}" = "0" ]; then
  say "4/4 IA local: salteada (SHIPBA_GLINER=0)."
elif ! command -v python3 >/dev/null 2>&1; then
  say "4/4 IA local: no encontré python3, la salteo. El proxy funciona igual con las reglas."
else
  say "4/4 Instalando la IA local (GLiNER). La primera vez baja ~1 GB, puede tardar unos minutos..."
  mkdir -p "$GLINER_DIR"
  if curl -fsSL "$RAW/servidor.py" -o "$GLINER_DIR/servidor.py" \
    && curl -fsSL "$RAW/requirements.txt" -o "$GLINER_DIR/requirements.txt" \
    && { [ -x "$GLINER_DIR/.venv/bin/python" ] || python3 -m venv "$GLINER_DIR/.venv"; } \
    && "$GLINER_DIR/.venv/bin/python" -m pip install -q --upgrade pip \
    && "$GLINER_DIR/.venv/bin/python" -m pip install -q -r "$GLINER_DIR/requirements.txt" \
    && "$GLINER_DIR/.venv/bin/python" "$GLINER_DIR/servidor.py" --bajar >/dev/null; then
    GLINER_URL="http://127.0.0.1:8765"
    say "  IA local lista. El mod la prende solo al abrir Claude Code."
  else
    say "  No pude instalar la IA local. El proxy funciona igual con las reglas."
  fi
fi

configure proxy \
  persona "$SHIPBA_PERSONA" \
  dashboardUrl "$SHIPBA_DASHBOARD_URL" \
  slackWebhookUrl "$SHIPBA_SLACK_WEBHOOK_URL" \
  glinerUrl "$GLINER_URL"
case " $plugins " in *" panel-it "*) configure panel-it dashboardUrl "$SHIPBA_DASHBOARD_URL" ;; esac

say ""
say "Listo. Abrí Claude Code (o reinicialo si ya estaba abierto) y el proxy ya cuida lo que mandás."
say "Para ver las últimas llamadas revisadas: /proxy"
case " $plugins " in *" panel-it "*) say "Para ver el panel de IT: /panel" ;; esac
