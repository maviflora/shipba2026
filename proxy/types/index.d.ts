export type LogEntry = {
  id: string
  time: number
  agent: string
  tool: string
  status: 'en curso' | 'ok' | 'error' | 'rechazada' | 'bloqueado'
  detail?: string
}

declare module 'claude-code' {
  interface PluginState {
    proxy: { calls: Shaped<LogEntry[]> }
  }
}
