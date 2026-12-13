'use client'

import { useEffect, useRef, useState } from 'react'
import { SOURCES, type BlockEvent } from '@/lib/events'

const POLL_MS = 1000
const FRESH_MS = 6000

const hour = (time: number) => new Date(time).toLocaleTimeString('es-AR', { hour12: false })
const isToday = (time: number) => new Date(time).toDateString() === new Date().toDateString()
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

function countBy(names: string[]) {
  const counts = new Map<string, number>()
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1)
  return [...counts].sort((a, b) => b[1] - a[1])
}

type SlackState = { ready: boolean; channel: string | null; team: string | null }

// "Add to Slack": un clic, Slack pregunta el canal y cada bloqueo llega ahí.
function SlackButton() {
  const [slack, setSlack] = useState<SlackState | null>(null)
  const [result, setResult] = useState<string | null>(null)
  useEffect(() => {
    setResult(new URLSearchParams(window.location.search).get('slack'))
    fetch('/api/slack', { cache: 'no-store' })
      .then(response => response.json())
      .then(setSlack)
      .catch(() => setSlack(null))
  }, [])
  if (slack === null || !slack.ready) return null
  if (slack.channel)
    return <span className="slack on" title={slack.team ?? ''}>✓ Avisando en Slack: {slack.channel}</span>
  return (
    <a className="slack" href="/api/slack/install">
      {result === 'error' ? 'No se conectó, probá de nuevo: ' : ''}Add to Slack
    </a>
  )
}

const SHIELD = 'M12 2.5 4 5.5v6c0 5 3.4 8.7 8 10 4.6-1.300 8-5 8-10v-6zM8.5 12l2.5 2.5 4.5-5'
// Un ícono por tipo de dato: el primero que coincide. Los mismos que el panel de Claude.
const ICONS: [RegExp, string][] = [
  [/tarjeta/i, 'M3 6.5h18v11H3zM3 10.5h18M6.5 14.5h3'],
  [/cuit|dni/i, 'M3 5.5h18v13H3zM6.5 15.5c.4-1.600 1.400-2.400 2.5-2.400s2.100.8 2.5 2.400M9 10.800a1.300 1.300 0 1 0 0-2.600 1.300 1.300 0 0 0 0 2.600M14.5 10h3.5M14.5 13.5h3.5'],
  [/clave|token|api/i, 'M8 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8M12 12h9v3.5M17 12v2.5'],
  [/contrase|secreto|url/i, 'M5.5 11h13v9h-13zM8.5 11V7.5a3.5 3.5 0 0 1 7 0V11M12 14.5v2'],
  [/documento|archivo/i, 'M6 3h8l4.5 4.5V21H6zM14 3v4.5h4.5M9 12.5h6M9 16h6'],
]
const OTHER = 'M12 3 2.5 20h19zM12 10v4.5M12 17v.2'
const iconOf = (kind: string) => ICONS.find(([re]) => re.test(kind))?.[1] ?? OTHER

const Icon = ({ path, size = 24 }: { path: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={path} />
  </svg>
)

const initials = (name: string) =>
  name.replace(/\(.*?\)/g, '').trim().split(/\s+/).slice(0, 2).map(word => word.charAt(0).toUpperCase()).join('') || '?'

const SLOTS = 12
const SLOT_MS = 10 * 60_000
// Bloqueos de las últimas dos horas, de a diez minutos. El último es ahora.
function slotsOf(events: BlockEvent[]) {
  const slots = Array<number>(SLOTS).fill(0)
  const now = Math.floor(Date.now() / SLOT_MS)
  for (const one of events) {
    const i = SLOTS - 1 - (now - Math.floor(one.time / SLOT_MS))
    if (i >= 0 && i < SLOTS) slots[i] = (slots[i] ?? 0) + 1
  }
  return slots
}

export default function Page() {
  const [events, setEvents] = useState<BlockEvent[] | null>(null)
  const [isOnline, setIsOnline] = useState(true)
  const [fresh, setFresh] = useState<BlockEvent | null>(null)
  const lastId = useRef<string | null | undefined>(undefined)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    let hide: ReturnType<typeof setTimeout>
    let isOpen = true
    async function poll() {
      try {
        const res = await fetch('/api/events', { cache: 'no-store' })
        if (!res.ok) throw new Error()
        const list: BlockEvent[] = await res.json()
        if (!isOpen) return
        const newest = list[0]
        // Lo que ya estaba al abrir la página no es una alerta nueva.
        if (lastId.current !== undefined && newest && newest.id !== lastId.current) {
          setFresh(newest)
          clearTimeout(hide)
          hide = setTimeout(() => setFresh(null), FRESH_MS)
        }
        lastId.current = newest?.id ?? null
        setEvents(list)
        setIsOnline(true)
      } catch {
        if (isOpen) setIsOnline(false)
      }
      if (isOpen) timer = setTimeout(poll, POLL_MS)
    }
    void poll()
    return () => {
      isOpen = false
      clearTimeout(timer)
      clearTimeout(hide)
    }
  }, [])

  const today = (events ?? []).filter(one => isToday(one.time))
  const kinds = countBy(today.flatMap(one => one.kinds))
  const people = new Set(today.map(one => one.person)).size
  const slots = slotsOf(today)
  const max = Math.max(1, ...slots)

  return (
    <main>
      <header>
        <div className="brand">
          <Icon path={SHIELD} size={44} />
          <div>
            <h1>Seguridad</h1>
            <p className="muted">Información confidencial frenada antes de llegar a Claude</p>
          </div>
        </div>
        <div className="actions">
          <SlackButton />
          <span className={isOnline ? 'live' : 'live off'}>{isOnline ? '● En vivo' : '▲ Sin conexión'}</span>
        </div>
      </header>

      <div role="status" className={fresh ? 'alert on' : 'alert'}>
        {fresh ? (
          <>
            <i><Icon path={iconOf(fresh.kinds[0] ?? '')} size={30} /></i>
            <div>
              <strong>{fresh.person} recién</strong>
              <span>{capital(fresh.kinds.join(', '))} · {SOURCES[fresh.source]}</span>
            </div>
          </>
        ) : (
          <span>✓ Sin alertas nuevas</span>
        )}
      </div>

      <div className="split">
        <section className="total">
          <div className={today.length > 0 ? 'ring on' : 'ring'}><b>{today.length}</b></div>
          <div className="recent">
            <h2>{today.length === 1 ? 'bloqueo hoy' : 'bloqueos hoy'}</h2>
            <p>{!isOnline ? 'Sin conexión: pueden faltar bloqueos' : today[0] ? `Último a las ${hour(today[0].time)}` : 'Todo tranquilo'}</p>
            <div className="slots" role="img" aria-label={`Bloqueos en las últimas dos horas: ${slots.reduce((a, n) => a + n, 0)}`}>
              {slots.map((n, i) => (
                <i key={i} className={n > 0 ? 'on' : undefined} title={`${n}`} style={n > 0 ? { height: `${Math.max(18, (n / max) * 100)}%` } : undefined} />
              ))}
            </div>
            <p className="ends"><span>hace 2 h</span><span>ahora</span></p>
          </div>
        </section>

        <section>
          <h2 className="title">Qué intentaron compartir</h2>
          {kinds.length === 0 && <p className="card muted">Sin datos todavía.</p>}
          <ul className="kinds">
            {kinds.slice(0, 6).map(([name, n]) => (
              <li key={name} className="card">
                <i><Icon path={iconOf(name)} /></i>
                <div><strong>{n}</strong><span>{capital(name)}</span></div>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section>
        <h2 className="title">Actividad <span className="muted">{people === 1 ? '1 persona' : `${people} personas`}</span></h2>
        <ul className="card activity">
          {today.slice(0, 50).map(one => (
            <li key={one.id} className={one.id === fresh?.id ? 'new' : undefined}>
              <b className="avatar" aria-hidden="true">{initials(one.person)}</b>
              <div>
                <strong>{one.person}</strong>
                <span className="muted">{capital(one.kinds.join(', '))} · {SOURCES[one.source]}</span>
              </div>
              <time>{hour(one.time)}</time>
              <span className="state">Bloqueado</span>
            </li>
          ))}
          {events !== null && today.length === 0 && <li className="muted">Todavía no se bloqueó nada hoy.</li>}
        </ul>
      </section>

      <footer className="muted">Este panel recibe quién, cuándo y qué tipo de dato. Nunca el contenido.</footer>
    </main>
  )
}
