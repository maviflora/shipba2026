export type BlockEvent = { id: string; time: number; person: string; source: string; kinds: string[] }

export type Board = {
  events: BlockEvent[]
  isOnline: boolean
  // El bloqueo recién llegado, que se muestra como alerta.
  freshId: string | null
  // Tramo de diez minutos en curso: al cambiar, el gráfico se redibuja.
  slot: number
}

declare module 'claude-code' {
  interface PluginState {
    'panel-it': { board: Shaped<Board | null> }
  }
}
