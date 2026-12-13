// Saca el texto de un PDF o una imagen con lo que ya trae macOS. Nada sale de la máquina.
// Uso: osascript -l JavaScript extract.js <pdf|image> [ruta]   (sin ruta: base64 por stdin)
ObjC.import('Foundation')
ObjC.import('PDFKit')
ObjC.import('AppKit')
ObjC.import('Vision')

const MAX_SCANNED_PAGES = 10

function ocr(data) {
  const request = $.VNRecognizeTextRequest.alloc.init
  request.recognitionLevel = 0
  request.usesLanguageCorrection = false
  const handler = $.VNImageRequestHandler.alloc.initWithDataOptions(data, $.NSDictionary.dictionary)
  if (!handler.performRequestsError($([request]), null)) throw new Error('no se pudo leer la imagen')
  const lines = []
  const results = request.results
  for (let i = 0; i < results.count; i++)
    lines.push(ObjC.unwrap(results.objectAtIndex(i).topCandidates(1).objectAtIndex(0).string))
  return lines.join('\n')
}

// Sobre fondo blanco y en grande: el texto negro de un PNG transparente, o muy chico, no se detecta.
function flatten(data) {
  const image = $.NSImage.alloc.initWithData(data)
  if (image.isNil()) throw new Error('imagen ilegible')
  const rep = image.representations.objectAtIndex(0)
  const w = Number(rep.pixelsWide), h = Number(rep.pixelsHigh)
  const scale = Math.max(1, Math.min(4, 2000 / Math.max(w, h)))
  const W = Math.round(w * scale), H = Math.round(h * scale)
  const out = $.NSBitmapImageRep.alloc.initWithBitmapDataPlanesPixelsWidePixelsHighBitsPerSampleSamplesPerPixelHasAlphaIsPlanarColorSpaceNameBytesPerRowBitsPerPixel(
    null, W, H, 8, 4, true, false, $.NSCalibratedRGBColorSpace, 0, 0)
  $.NSGraphicsContext.saveGraphicsState
  $.NSGraphicsContext.setCurrentContext($.NSGraphicsContext.graphicsContextWithBitmapImageRep(out))
  $.NSColor.whiteColor.set
  $.NSRectFill($.NSMakeRect(0, 0, W, H))
  image.drawInRect($.NSMakeRect(0, 0, W, H))
  $.NSGraphicsContext.restoreGraphicsState
  return out.TIFFRepresentation
}

function run([kind, path]) {
  const data = path
    ? $.NSData.dataWithContentsOfFile(path)
    : $.NSData.alloc.initWithBase64EncodedDataOptions(
        $.NSFileHandle.fileHandleWithStandardInput.readDataToEndOfFile, 1)
  if (data.isNil() || Number(data.length) === 0) throw new Error('archivo vacío o ilegible')
  if (kind === 'image') return [ocr(data), ocr(flatten(data))].join('\n')

  const pdf = $.PDFDocument.alloc.initWithData(data)
  if (pdf.isNil() || pdf.isLocked) throw new Error('PDF ilegible o protegido')
  const parts = []
  for (let i = 0; i < Number(pdf.pageCount); i++) {
    const page = pdf.pageAtIndex(i)
    const text = (ObjC.unwrap(page.string) || '').trim()
    if (text) parts.push(text)
    else {
      // Página escaneada: se lee como imagen.
      if (i >= MAX_SCANNED_PAGES) throw new Error('PDF escaneado demasiado largo')
      parts.push(ocr(page.thumbnailOfSizeForBox($.NSMakeSize(1700, 2200), 0).TIFFRepresentation))
    }
  }
  return parts.join('\n')
}
