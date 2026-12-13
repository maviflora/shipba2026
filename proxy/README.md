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
Excel, PowerPoint y texto. Lo que no se puede leer no se envía. La lectura usa
herramientas de macOS, así que por ahora sólo funciona en Mac.

`/proxy` muestra las últimas 20 llamadas. El código está en `hooks/register.tsx`.

Cada bloqueo muestra un cartel rojo que parpadea sobre el cuadro de mensaje, una
notificación y una sirena (`sounds/sirena.wav`).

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
