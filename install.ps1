# Instala el mod "proxy" (y el panel de IT) en Claude Code, en Windows:
#
#   irm https://raw.githubusercontent.com/maviflora/shipba2026/main/install.ps1 | iex
#
# Las mismas variables que install.sh evitan las preguntas: SHIPBA_PERSONA,
# SHIPBA_DASHBOARD_URL, SHIPBA_SLACK_WEBHOOK_URL, SHIPBA_PANEL=0, SHIPBA_MARKETPLACE.
$ErrorActionPreference = 'Stop'

$source = if ($env:SHIPBA_MARKETPLACE) { $env:SHIPBA_MARKETPLACE } else { 'maviflora/shipba2026' }
$market = 'shipba'

if (-not (Get-Command claude -ErrorAction SilentlyContinue)) {
  Write-Host 'No encontré Claude Code. Instalalo primero con:'
  Write-Host '  irm https://claude.ai/install.ps1 | iex'
  Write-Host 'y volvé a correr este comando.'
  return
}

function Ask($value, $question, $default) {
  if ($value) { return $value }
  if ($env:SHIPBA_NO_PROMPT) { return $default }
  $label = if ($default) { "$question [$default]" } else { $question }
  $answer = Read-Host $label
  if ($answer) { return $answer } else { return $default }
}

Write-Host 'Instalando el proxy de datos confidenciales para Claude Code...'
$persona = Ask $env:SHIPBA_PERSONA 'Tu nombre y área (lo ve IT), por ejemplo Laura (Marketing)' ''
$dashboard = Ask $env:SHIPBA_DASHBOARD_URL 'Dirección del dashboard de IT' 'http://127.0.0.1:3000'
$slack = Ask $env:SHIPBA_SLACK_WEBHOOK_URL 'Webhook de Slack para avisar a IT (Enter para saltear)' ''

Write-Host "1/3 Agregando el catálogo de mods ($source)..."
$known = (claude plugin marketplace list 2>$null) -join "`n"
if ($known -match $market) { claude plugin marketplace update $market *> $null }
else {
  claude plugin marketplace add $source
  if ($LASTEXITCODE -ne 0) { throw 'No pude agregar el catálogo de mods.' }
}

$plugins = @('proxy')
if ($env:SHIPBA_PANEL -ne '0') { $plugins += 'panel-it' }

Write-Host "2/3 Instalando: $($plugins -join ' ')..."
foreach ($p in $plugins) {
  claude plugin install "$p@$market" *> $null
  if ($LASTEXITCODE -ne 0) { throw "No pude instalar $p." }
}

# Sólo se mandan las opciones que el mod declara: una opción desconocida hace fallar todo.
# Las vacías no se tocan, así volver a correrlo no borra lo que ya estaba.
function Configure($plugin, [hashtable]$values) {
  $schema = (claude plugin configure "$plugin@$market" --json | Out-String | ConvertFrom-Json).schema
  $body = @{}
  foreach ($key in $values.Keys) {
    if (-not $values[$key]) { continue }
    if ($schema.PSObject.Properties.Name -contains $key) { $body[$key] = $values[$key] }
    else { Write-Host "  (esta versión de $plugin todavía no tiene la opción $key, la salteo)" }
  }
  ($body | ConvertTo-Json -Compress) | claude plugin configure "$plugin@$market" --values-stdin *> $null
  if ($LASTEXITCODE -ne 0) { throw "No pude guardar la configuración de $plugin." }
}

Write-Host '3/3 Guardando la configuración...'
Configure 'proxy' @{ persona = $persona; dashboardUrl = $dashboard; slackWebhookUrl = $slack }
if ($plugins -contains 'panel-it') { Configure 'panel-it' @{ dashboardUrl = $dashboard } }

Write-Host ''
Write-Host 'Listo. Abrí Claude Code (o reinicialo si ya estaba abierto) y el proxy ya cuida lo que mandás.'
Write-Host 'Para ver las últimas llamadas revisadas: /proxy'
if ($plugins -contains 'panel-it') { Write-Host 'Para ver el panel de IT: /panel' }
