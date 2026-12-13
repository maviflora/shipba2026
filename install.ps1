# Instala el mod "proxy" (y el panel de IT) en Claude Code, en Windows:
#
#   irm https://raw.githubusercontent.com/maviflora/shipba2026/main/install.ps1 | iex
#
# Las mismas variables que install.sh evitan las preguntas: SHIPBA_PERSONA,
# SHIPBA_DASHBOARD_URL, SHIPBA_SLACK_WEBHOOK_URL, SHIPBA_PANEL=0, SHIPBA_MARKETPLACE.
# También instala la IA local (GLiNER) en %USERPROFILE%\.shipba\gliner; SHIPBA_GLINER=0 la saltea.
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

Write-Host "1/4 Agregando el catálogo de mods ($source)..."
$known = (claude plugin marketplace list 2>$null) -join "`n"
if ($known -match $market) { claude plugin marketplace update $market *> $null }
else {
  claude plugin marketplace add $source
  if ($LASTEXITCODE -ne 0) { throw 'No pude agregar el catálogo de mods.' }
}

$plugins = @('proxy')
if ($env:SHIPBA_PANEL -ne '0') { $plugins += 'panel-it' }

Write-Host "2/4 Instalando: $($plugins -join ' ')..."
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

Write-Host '3/4 Preparando la configuración...'
# IA local: GLiNER en un entorno de Python propio, con el modelo ya bajado. Nada va a la nube.
$glinerUrl = ''
$glinerDir = Join-Path $env:USERPROFILE '.shipba\gliner'
$repo = if ($env:SHIPBA_REPO) { $env:SHIPBA_REPO } else { 'maviflora/shipba2026' }
$branch = if ($env:SHIPBA_BRANCH) { $env:SHIPBA_BRANCH } else { 'main' }
$raw = "https://raw.githubusercontent.com/$repo/$branch/proxy/gliner"
$python = @('py', 'python', 'python3') | Where-Object { Get-Command $_ -ErrorAction SilentlyContinue } | Select-Object -First 1
if ($env:SHIPBA_GLINER -eq '0') { Write-Host '4/4 IA local: salteada (SHIPBA_GLINER=0).' }
elseif (-not $python) { Write-Host '4/4 IA local: no encontré Python, la salteo. El proxy funciona igual con las reglas.' }
else {
  Write-Host '4/4 Instalando la IA local (GLiNER). La primera vez baja ~1 GB, puede tardar unos minutos...'
  try {
    New-Item -ItemType Directory -Force -Path $glinerDir | Out-Null
    Invoke-WebRequest "$raw/servidor.py" -OutFile (Join-Path $glinerDir 'servidor.py') -UseBasicParsing
    Invoke-WebRequest "$raw/requirements.txt" -OutFile (Join-Path $glinerDir 'requirements.txt') -UseBasicParsing
    $venvPy = Join-Path $glinerDir '.venv\Scripts\python.exe'
    if (-not (Test-Path $venvPy)) { & $python -m venv (Join-Path $glinerDir '.venv'); if ($LASTEXITCODE -ne 0) { throw 'venv' } }
    & $venvPy -m pip install -q --upgrade pip
    & $venvPy -m pip install -q -r (Join-Path $glinerDir 'requirements.txt'); if ($LASTEXITCODE -ne 0) { throw 'pip' }
    & $venvPy (Join-Path $glinerDir 'servidor.py') --bajar *> $null; if ($LASTEXITCODE -ne 0) { throw 'modelo' }
    $glinerUrl = 'http://127.0.0.1:8765'
    Write-Host '  IA local lista. El mod la prende solo al abrir Claude Code.'
  } catch { Write-Host '  No pude instalar la IA local. El proxy funciona igual con las reglas.' }
}

Configure 'proxy' @{ persona = $persona; dashboardUrl = $dashboard; slackWebhookUrl = $slack; glinerUrl = $glinerUrl }
if ($plugins -contains 'panel-it') { Configure 'panel-it' @{ dashboardUrl = $dashboard } }

Write-Host ''
Write-Host 'Listo. Abrí Claude Code (o reinicialo si ya estaba abierto) y el proxy ya cuida lo que mandás.'
Write-Host 'Para ver las últimas llamadas revisadas: /proxy'
if ($plugins -contains 'panel-it') { Write-Host 'Para ver el panel de IT: /panel' }
