import type { BlockEvent, Board } from '../types'

export const SLOT_MS = 10 * 60 * 1000
export const SLOTS = 12
const SOURCES: Record<string, string> = {
  mensaje: 'Mensaje',
  adjunto: 'Archivo adjunto',
  archivo: 'Archivo con @',
  herramienta: 'Lectura de Claude',
}

export const hour = (time: number) => new Date(time).toTimeString().slice(0, 5)
export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
export const sourceOf = (event: BlockEvent) => SOURCES[event.source] ?? event.source
export const kindsOf = (event: BlockEvent) => capital(event.kinds.join(', '))

function countBy(names: string[]) {
  const counts = new Map<string, number>()
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1)
  return [...counts].sort((a, b) => b[1] - a[1])
}

export function summarize(board: Board | null, now: number) {
  const day = new Date(now).toDateString()
  const today = (board?.events ?? []).filter(one => new Date(one.time).toDateString() === day)
  // Bloqueos de las últimas dos horas, en tramos de diez minutos. El último es el actual.
  const slots = Array.from({ length: SLOTS }, () => 0)
  const current = Math.floor(now / SLOT_MS)
  for (const one of today) {
    const at = SLOTS - 1 - (current - Math.floor(one.time / SLOT_MS))
    if (at >= 0 && at < SLOTS) slots[at] = (slots[at] ?? 0) + 1
  }
  return {
    today,
    slots,
    fresh: today.find(one => one.id === board?.freshId),
    people: countBy(today.map(one => one.person)),
    kinds: countBy(today.flatMap(one => one.kinds)),
    status: board === null ? 'Conectando' : board.isOnline ? 'En vivo' : 'Sin conexión',
    isOnline: board?.isOnline === true,
  }
}

export type Summary = ReturnType<typeof summarize>
