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

Cada bloqueo muestra un aviso sobre el cuadro de mensaje, que parpadea en rojo y
amarillo, y una sirena (`sounds/sirena.wav`).

Cada bloqueo se avisa al dashboard de IT (`dashboardUrl`): quién (`persona`), por
dónde y qué tipo de dato. Nunca el contenido ni el nombre del archivo.

También se publica en un canal de Slack si se completa `slackWebhookUrl`, con lo mismo
que ve el dashboard. Para sacar la URL: https://api.slack.com/apps → Create New App →
From scratch → Incoming Webhooks → activar → Add New Webhook → elegir el canal, y
copiar la `https://hooks.slack.com/services/...`.

## Cómo detecta

Las reglas son datos, no están escritas en el hook:

1. **Reglas de gitleaks**, más de 200 formatos de claves de servicios (Stripe, AWS, OpenAI,
   Anthropic, Slack…), licencia MIT. Al abrir Claude Code se bajan **directo del repositorio
   de gitleaks** (`gitleaksUrl`), así cada regla nueva llega sola. Sin internet se usa la copia
   `rules/gitleaks.ts`, que se regenera con `python3 scripts/gitleaks-a-ts.py gitleaks.toml > rules/gitleaks.ts`.
2. **Reglas propias** (`rules/locales.ts`): sello CONFIDENCIAL, CUIT/CUIL, tarjeta (Luhn),
   CBU (dígito verificador), contraseñas con nombre y claves en URLs.
3. **Entropía**: un texto largo y al azar que ninguna regla reconoce se **avisa** (🟡) pero no se frena.

IT puede sumar reglas sin tocar el código con `reglasUrl`: un JSON como
`[{ "kind": "proyecto secreto", "regex": "\\bProyecto Fénix\\b", "flags": "i", "level": "block" }]`.
`level` puede ser `block` (🔴 frena) o `warn` (🟡 avisa).

### Contexto

Una regla puede pedir palabras cerca (`context`, a `window` caracteres). Sin ellas baja a 🟡 o
no salta (`withoutContext`). Así "El DNI de Juan es 30.123.456" frena y "pedido 30.123.456" no.
Igual con sueldos ("el sueldo de Juan es 2M"), datos de salud de empleados y CBU.

### Linaje (de dónde vino el archivo)

Además del contenido, se mira el origen (`rules/linaje.ts`): la URL de descarga que guarda macOS
(`mdls kMDItemWhereFroms`), la carpeta (Finanzas, RR.HH., Legal) y las **etiquetas de
sensibilidad de Microsoft** (MSIP / Purview) dentro de los .docx, .xlsx y .pptx. Un archivo bajado
de Salesforce o etiquetado "Highly Confidential" se frena aunque su texto parezca inocente.

### GLiNER local (por significado)

`gliner/servidor.py` corre el modelo GLiNER (`urchade/gliner_multi_pii-v1`) **en la compu**: nada
va a la nube. Detecta sueldos, datos de salud, cuentas, documentos y claves por lo que significan.

**Viene con el producto:** `install.sh` / `install.ps1` lo instalan en `~/.shipba/gliner` (entorno de
Python propio y el modelo ya bajado, ~1 GB) y completan `glinerUrl`. Al abrir Claude Code el mod lo
prende solo en segundo plano. Si no hay Python, no se pudo instalar o todavía está cargando, el mod
sigue con las reglas. `SHIPBA_GLINER=0` lo saltea.

### Excepciones

`rutasPermitidas`: partes de rutas separadas por coma cuyos archivos no se revisan cuando un agente
los lee, por ejemplo `/plugins/cache/shipba/relay/`. El código del propio mod siempre se puede leer.
El detector además ignora código que **nombra** un secreto sin contenerlo
(`token = process.env.TOKEN`, `token = readFileSync(ARCHIVO)`).
