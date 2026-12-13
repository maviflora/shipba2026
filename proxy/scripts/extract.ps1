# Saca el texto de un PDF o una imagen en Windows 10/11 con lo que ya trae el sistema
# (Windows.Data.Pdf y el OCR de Windows.Media.Ocr). Nada sale de la máquina.
# Uso: powershell -NoProfile -ExecutionPolicy Bypass -File extract.ps1 <pdf|image> [ruta]
#      (sin ruta: base64 por stdin)
param([Parameter(Mandatory = $true)][string]$Kind, [string]$Path)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$MaxPages = 10

Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.InMemoryRandomAccessStream, Windows.Storage.Streams, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics, ContentType = WindowsRuntime]
$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Data.Pdf.PdfDocument, Windows.Data.Pdf, ContentType = WindowsRuntime]

$asTaskGeneric = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and
  $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
} | Select-Object -First 1
function Await($op, [Type]$type) {
  $task = $asTaskGeneric.MakeGenericMethod($type).Invoke($null, @($op))
  $null = $task.Wait(-1)
  $task.Result
}
function AwaitAction($op) { $null = [System.WindowsRuntimeSystemExtensions]::AsTask($op).Wait(-1) }

$tmp = $null
if (-not $Path) {
  $tmp = [IO.Path]::GetTempFileName()
  [IO.File]::WriteAllBytes($tmp, [Convert]::FromBase64String([Console]::In.ReadToEnd().Trim()))
  $Path = $tmp
}
try {
  $full = (Resolve-Path -LiteralPath $Path).ProviderPath
  if ((Get-Item -LiteralPath $full).Length -eq 0) { throw 'archivo vacío o ilegible' }
  $file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($full)) ([Windows.Storage.StorageFile])
  $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
  if ($null -eq $engine) { throw 'no hay OCR instalado para el idioma de Windows' }

  function ReadStream($stream) {
    $decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
    $bitmap = Await ($decoder.GetSoftwareBitmapAsync(
        [Windows.Graphics.Imaging.BitmapPixelFormat]::Bgra8,
        [Windows.Graphics.Imaging.BitmapAlphaMode]::Premultiplied)) ([Windows.Graphics.Imaging.SoftwareBitmap])
    (Await ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])).Text
  }

  if ($Kind -eq 'image') {
    $stream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
    ReadStream $stream
  } else {
    $pdf = Await ([Windows.Data.Pdf.PdfDocument]::LoadFromFileAsync($file)) ([Windows.Data.Pdf.PdfDocument])
    if ($pdf.IsPasswordProtected) { throw 'PDF ilegible o protegido' }
    # Windows no trae lector de texto de PDF: cada página se lee como imagen.
    if ($pdf.PageCount -gt $MaxPages) { throw 'PDF demasiado largo para leerlo en Windows' }
    $options = New-Object Windows.Data.Pdf.PdfPageRenderOptions
    $options.DestinationWidth = 1700
    for ($i = 0; $i -lt $pdf.PageCount; $i++) {
      $stream = New-Object Windows.Storage.Streams.InMemoryRandomAccessStream
      AwaitAction ($pdf.GetPage($i).RenderToStreamAsync($stream, $options))
      ReadStream $stream
    }
  }
} catch {
  [Console]::Error.WriteLine($_.Exception.Message)
  exit 1
} finally {
  if ($tmp) { Remove-Item -LiteralPath $tmp -ErrorAction SilentlyContinue }
}
