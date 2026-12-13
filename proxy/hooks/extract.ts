import type { EngineInterface } from 'claude-code'

// Cada función devuelve el texto, o falla: lo que no se puede revisar no se envía.

async function runText($: EngineInterface, argv: string[], stdin?: string) {
  const out = await $.process.run(argv, { stdin, timeoutMs: 25000 })
  if (out.exitCode !== 0) throw new Error('no se pudo leer el archivo')
  return out.stdout
}

export async function textOfAttachment($: EngineInterface, id: string) {
  let base64 = ''
  let offset: number | undefined = 0
  let mediaType = ''
  while (offset !== undefined) {
    const part = await $.prompt.media({ id, offset })
    if (part.deny !== undefined) throw new Error('adjunto no disponible')
    // El motor tampoco pudo leerlo, así que no se lo manda al modelo.
    if (part.unreadable !== undefined) return ''
    base64 += part.base64
    mediaType = part.mediaType
    offset = part.next
  }
  if (mediaType.startsWith('text/')) return new TextDecoder().decode(Uint8Array.from(atob(base64), c => c.charCodeAt(0)))
  const kind = mediaType === 'application/pdf' ? 'pdf' : 'image'
  return readMedia($, kind, [], base64)
}

// Cada sistema lee PDFs e imágenes con lo suyo: macOS con PDFKit y Vision, Windows con su
// OCR, Linux con poppler y tesseract. Se prueba en ese orden; si ninguno puede, falla.
function mediaReaders(root: string, kind: 'pdf' | 'image', path: string[]) {
  return [
    ['osascript', '-l', 'JavaScript', `${root}/scripts/extract.js`, kind, ...path],
    ['powershell', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', `${root}/scripts/extract.ps1`, kind, ...path],
    ['sh', `${root}/scripts/extract.sh`, kind, ...path],
  ]
}

async function readMedia($: EngineInterface, kind: 'pdf' | 'image', path: string[], stdin?: string) {
  for (const argv of mediaReaders($.plugin.root, kind, path)) {
    try {
      return await runText($, argv, stdin)
    } catch {
      // Este lector no está en esta compu o no pudo: se prueba el siguiente.
    }
  }
  throw new Error('no se pudo leer el archivo')
}

// Formatos que Claude recibe como imagen o documento: su texto no aparece en el resultado.
export const isMedia = (path: string) => /\.(?:pdf|png|jpe?g|gif|webp|heic|tiff)$/i.test(path)

export async function textOfFile($: EngineInterface, path: string) {
  const ext = /\.([a-z0-9]+)$/i.exec(path)?.[1]?.toLowerCase() ?? ''
  if (ext === 'pdf' || ['png', 'jpg', 'jpeg', 'gif', 'webp', 'heic', 'tiff'].includes(ext))
    return readMedia($, ext === 'pdf' ? 'pdf' : 'image', [path])
  if (['doc', 'docx', 'rtf', 'odt'].includes(ext)) {
    try {
      return await runText($, ['textutil', '-convert', 'txt', '-stdout', path])
    } catch (error) {
      // Fuera de Mac no hay textutil: un .docx es un zip con el texto en word/document.xml.
      if (ext !== 'docx') throw error
      // unzip en Linux, tar (que trae Windows 10 y 11) si no está.
      for (const argv of [['unzip', '-p', path, 'word/document.xml'], ['tar', '-xOf', path, 'word/document.xml']]) {
        const xml = await runText($, argv).catch(() => '')
        if (xml !== '') return xml.replace(/<[^>]+>/g, '\n')
      }
      throw new Error('no se pudo leer el archivo')
    }
  }
  if (ext === 'xlsx' || ext === 'pptx') {
    const inner = ext === 'xlsx' ? ['xl/sharedStrings.xml', 'xl/worksheets/*.xml'] : ['ppt/slides/*.xml']
    // unzip sale con 11 si falta una de las partes: una planilla puede no tener textos.
    const out = await $.process.run(['unzip', '-p', path, ...inner])
    if (out.exitCode !== 0 && out.exitCode !== 11) throw new Error('no se pudo leer el archivo')
    if (out.stdout === '') throw new Error('no se pudo leer el archivo')
    return out.stdout.replace(/<[^>]+>/g, '\n')
  }
  const text = await $.fs.read(path)
  if (text.includes('\0')) throw new Error('formato que no se puede revisar')
  return text
}
