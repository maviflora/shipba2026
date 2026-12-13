# Activa el proxy en esta compu Windows para todos sus usuarios, con los managed
# settings de Claude Code. Para empujarlo con Intune (script de plataforma, como
# administrador) o correrlo a mano en un PowerShell de administrador:
#
#   $env:SHIPBA_DASHBOARD_URL='https://...'; $env:SHIPBA_SLACK_WEBHOOK_URL='https://hooks.slack.com/...'
#   powershell -ExecutionPolicy Bypass -File it\deploy.ps1
#
# Escribe un archivo aparte en managed-settings.d\, así no pisa otras políticas de IT.
$ErrorActionPreference = 'Stop'

$dir = if ($env:SHIPBA_MANAGED_DIR) { $env:SHIPBA_MANAGED_DIR } else { 'C:\Program Files\ClaudeCode' }
$repo = if ($env:SHIPBA_REPO) { $env:SHIPBA_REPO } else { 'maviflora/shipba2026' }

$options = [ordered]@{ dashboardUrl = "$env:SHIPBA_DASHBOARD_URL" }
# Sólo si hay webhook: si el mod todavía no declara la opción, puede no cargar.
if ($env:SHIPBA_SLACK_WEBHOOK_URL) { $options.slackWebhookUrl = $env:SHIPBA_SLACK_WEBHOOK_URL }

$policy = [ordered]@{
  extraKnownMarketplaces = @{ shipba = @{ source = @{ source = 'github'; repo = $repo }; autoUpdate = $true } }
  enabledPlugins = @{ 'proxy@shipba' = $true }
  prependPlugins = @('proxy@shipba', 'sec-default@builtin')
  pluginConfigs = @{ 'proxy@shipba' = @{ options = $options } }
}

$target = Join-Path $dir 'managed-settings.d'
New-Item -ItemType Directory -Force -Path $target | Out-Null
$file = Join-Path $target '50-shipba-proxy.json'
# Sin BOM: Claude Code lee JSON plano.
[IO.File]::WriteAllText($file, ($policy | ConvertTo-Json -Depth 6), (New-Object Text.UTF8Encoding $false))
Write-Host "Listo: $file"
Write-Host 'En cada usuario, el proxy se instala solo la próxima vez que abra Claude Code.'
