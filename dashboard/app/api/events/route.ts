import { addEvent, listEvents, parseEvent } from '@/lib/events'
import { after } from 'next/server'
import { notifySlack } from '@/lib/slack'

export const dynamic = 'force-dynamic'

export const GET = () => Response.json(listEvents())

export async function POST(request: Request) {
  // Exigir JSON evita que otra página web cargue bloqueos falsos desde el navegador.
  if (!request.headers.get('content-type')?.startsWith('application/json'))
    return Response.json({ error: 'se espera JSON' }, { status: 415 })
  const event = parseEvent(await request.json().catch(() => null))
  if (event === null) return Response.json({ error: 'evento inválido' }, { status: 400 })
  addEvent(event)
  after(() => notifySlack(event))
  return Response.json({ id: event.id }, { status: 201 })
}
