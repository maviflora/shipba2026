export type LogEntry = {
  id: string
  time: number
  agent: string
  tool: string
  status: 'en curso' | 'ok' | 'error' | 'rechazada' | 'bloqueado'
  detail?: string
}

// El cartel rojo. `isLit` alterna mientras parpadea.
export type Alarm = { title: string; detail: string; isLit: boolean }

declare module 'claude-code' {
  interface PluginState {
    proxy: { calls: Shaped<LogEntry[]>; alarm: Alarm | null }
  }
}
