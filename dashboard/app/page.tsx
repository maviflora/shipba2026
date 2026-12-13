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

function Bars({ title, rows }: { title: string; rows: [string, number][] }) {
  const max = Math.max(1, ...rows.map(([, n]) => n))
  return (
    <section className="card">
      <h2>{title}</h2>
      {rows.length === 0 && <p className="muted">Sin datos todavía.</p>}
      <ul className="bars">
        {rows.slice(0, 6).map(([name, n]) => (
          <li key={name} title={`${capital(name)}: ${n}`}>
            <span>{capital(name)}</span>
            <strong>{n}</strong>
            <div className="bar" style={{ width: `${(n / max) * 100}%` }} />
          </li>
        ))}
      </ul>
    </section>
  )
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
  const people = countBy(today.map(one => one.person))

  return (
    <main>
      <header>
        <div>
          <h1>IT Security</h1>
          <p className="muted">Información confidencial frenada antes de llegar a Claude</p>
        </div>
        <div className="actions">
          <SlackButton />
          <span className={isOnline ? 'live' : 'live off'}>{isOnline ? '● En vivo' : '▲ Sin conexión'}</span>
        </div>
      </header>

      <div role="status" className={fresh ? 'alert on' : 'alert'}>
        {fresh ? (
          <>
            <strong>🚨 Bloqueo nuevo: {fresh.person}</strong>
            <span>{capital(fresh.kinds.join(', '))} · {SOURCES[fresh.source]}</span>
          </>
        ) : (
          <span>✓ Sin alertas nuevas</span>
        )}
      </div>

      <div className="tiles">
        <div className="card tile"><h2>Bloqueos hoy</h2><b>{today.length}</b></div>
        <div className="card tile"><h2>Personas involucradas</h2><b>{people.length}</b></div>
        <div className="card tile"><h2>Último bloqueo</h2><b>{today[0] ? hour(today[0].time) : '–'}</b></div>
      </div>

      <div className="split">
        <Bars title="Por tipo de dato" rows={kinds} />
        <Bars title="Por persona" rows={people} />
      </div>

      <section className="card">
        <h2>Actividad de hoy</h2>
        <div className="scroll">
          <table>
            <thead>
              <tr><th>Hora</th><th>Persona</th><th>Qué se detectó</th><th>Por dónde</th><th>Estado</th></tr>
            </thead>
            <tbody>
              {today.slice(0, 50).map(one => (
                <tr key={one.id} className={one.id === fresh?.id ? 'new' : undefined}>
                  <td className="num">{hour(one.time)}</td>
                  <td>{one.person}</td>
                  <td>{capital(one.kinds.join(', '))}</td>
                  <td>{SOURCES[one.source]}</td>
                  <td className="state"><i />Bloqueado</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {events !== null && today.length === 0 && <p className="muted empty">Todavía no se bloqueó nada hoy.</p>}
      </section>

      <footer className="muted">Este panel recibe quién, cuándo y qué tipo de dato. Nunca el contenido.</footer>
    </main>
  )
}
