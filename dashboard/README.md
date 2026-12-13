# dashboard

Recibe cada bloqueo del mod `proxy` y lo muestra en vivo a IT Security.

    npm install && npm run build && npm start

Queda en http://localhost:3000. Para verlo dentro de Claude Code, con el servidor
levantado: `claude --plugin-dir ./proxy --plugin-dir ./panel-it` desde la raíz del
repo, y escribir `/panel`.

Guarda todo en memoria, así que se vacía al reiniciar, y no pide clave: es sólo para
uso local. Antes de publicarlo hacen falta una base de datos y autenticación.
