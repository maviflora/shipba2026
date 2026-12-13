# proxy (nombre provisorio)

Mod de Claude Code que funciona como proxy: cada llamada a una herramienta, del
Claude principal o de un subagente, pasa por él y queda registrada con hora,
agente, herramienta y resultado. Lo que trae una
herramienta (un archivo, un comando) se revisa antes de que Claude lo lea.

Los mensajes de la persona se revisan en su computadora (`hooks/detector.ts`) y no
se envían si traen el sello CONFIDENCIAL en mayúsculas, un CUIT/CUIL, una tarjeta o
una contraseña,
clave de API, token u otro secreto. También se lee el contenido de los
adjuntos y de los archivos nombrados con @: PDF (incluso escaneado), imágenes, Word,
Excel, PowerPoint y texto. Lo que no se puede leer no se envía. Los PDF y las imágenes
se leen con lo que trae cada sistema, sin que nada salga de la compu:

- Mac: PDFKit y Vision (`scripts/extract.js`).
- Windows 10 y 11: Windows.Data.Pdf y el OCR de Windows (`scripts/extract.ps1`). El
  OCR usa los idiomas instalados en Windows.
- Linux: `pdftotext` y `pdftoppm` (paquete `poppler-utils`) y `tesseract`
  (`tesseract-ocr`, mejor con `tesseract-ocr-spa`) (`scripts/extract.sh`).

Los Word se leen con `textutil` en Mac; en Windows y Linux, sólo `.docx`.

`/proxy` muestra las últimas 20 llamadas. El código está en `hooks/register.tsx`.

Cada bloqueo muestra un cartel rojo que parpadea sobre el cuadro de mensaje, una
notificación y una sirena (`sounds/sirena.wav`).

Cada bloqueo se avisa al dashboard de IT (`dashboardUrl`): quién (`persona`), por
dónde y qué tipo de dato. Nunca el contenido ni el nombre del archivo.
