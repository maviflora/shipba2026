export const SOURCES = {
  mensaje: 'Mensaje',
  adjunto: 'Archivo adjunto',
  archivo: 'Archivo con @',
  herramienta: 'Lectura de Claude',
} as const

export type Source = keyof typeof SOURCES

// Lo único que sale de la computadora del empleado: nunca el contenido ni el nombre del archivo.
export type BlockEvent = { id: string; time: number; person: string; source: Source; kinds: string[] }

const MAX_EVENTS = 500

// En memoria: se vacía al reiniciar. En Vercel hay que pasarlo a Upstash Redis.
const store = globalThis as unknown as { blockEvents?: BlockEvent[] }

export const listEvents = () => store.blockEvents ?? []

export function addEvent(event: BlockEvent) {
  store.blockEvents = [event, ...listEvents()].slice(0, MAX_EVENTS)
}

export function parseEvent(body: unknown): BlockEvent | null {
  if (typeof body !== 'object' || body === null) return null
  const { person, source, kinds } = body as Record<string, unknown>
  if (typeof source !== 'string' || !Object.hasOwn(SOURCES, source)) return null
  if (!Array.isArray(kinds) || kinds.length === 0 || kinds.length > 10) return null
  if (!kinds.every(kind => typeof kind === 'string' && kind.length > 0 && kind.length <= 60)) return null
  return {
    id: crypto.randomUUID(),
    time: Date.now(),
    person: typeof person === 'string' && person.trim() !== '' ? person.trim().slice(0, 80) : 'Sin identificar',
    source: source as Source,
    kinds: [...new Set(kinds as string[])],
  }
}
