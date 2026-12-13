export type LogEntry = {
  id: string
  time: number
  agent: string
  tool: string
  status: 'en curso' | 'ok' | 'error' | 'rechazada' | 'bloqueado'
  detail?: string
}

// El aviso de bloqueo. Alterna rojo y amarillo mientras parpadea, y queda en amarillo.
export type Alarm = { title: string; detail: string; phase: 'rojo' | 'amarillo' }

declare module 'claude-code' {
  interface PluginState {
    proxy: { calls: Shaped<LogEntry[]>; notice: Alarm | null }
  }
}
