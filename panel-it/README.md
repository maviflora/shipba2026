# panel-it

El dashboard de IT Security como panel de Claude Code. `/panel` lo abre al costado
del chat y se actualiza solo, una vez por segundo. Muestra quién, cuándo, por dónde y
qué tipo de dato se frenó, nunca el contenido.

Lee los bloqueos del servidor de `dashboard/`, que tiene que estar levantado. La
dirección se cambia con la opción `dashboardUrl`.

## Hablarle a Claude

Claude puede manejar el panel con tres acciones: `consultar`, `filtrar` y `resolver`.
Por ejemplo: "mostrame lo de Marketing", "¿qué pasó hoy?", "marcá las tarjetas como
resueltas", "mostrame todo". Lo resuelto se guarda sólo en la sesión.
