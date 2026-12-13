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

Cada bloqueo muestra un cartel que parpadea en rojo y amarillo sobre el cuadro de mensaje, una
notificación y una sirena (`sounds/sirena.wav`).

Cada bloqueo se avisa al dashboard de IT (`dashboardUrl`): quién (`persona`), por
dónde y qué tipo de dato. Nunca el contenido ni el nombre del archivo.
