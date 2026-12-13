import { capital, hour, kindsOf, SLOTS, sourceOf } from './summary'
import type { Summary } from './summary'

// El dashboard como un solo SVG, para las superficies que lo dibujan (Claude Desktop, VS Code).

const W = 480
const PAD = 20
const INNER = W - PAD * 2
const C = {
  page: '#121212', card: '#1c1c1c', line: '#2d2d2d', track: '#2b2b2b',
  text: '#f2f2f2', muted: '#a3a3a3', bar: '#338ced', red: '#dc3c3d', alert: '#b3202c', green: '#0aac23',
}

const esc = (text: string) =>
  text.replace(/[\u0000-\u001f]/g, ' ').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text)

type TextStyle = { size?: number; weight?: number; fill?: string; anchor?: 'start' | 'middle' | 'end' }
const text = (x: number, y: number, value: string, { size = 14, weight = 400, fill = C.text, anchor = 'start' }: TextStyle = {}) =>
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}">${esc(value)}</text>`
const rect = (x: number, y: number, w: number, h: number, r: number, fill: string, stroke = 'none') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}"/>`
const shield = (x: number, y: number, s: number, fill: string) =>
  `<g transform="translate(${x} ${y}) scale(${s / 24})"><path d="M12 1.5 3.5 4.8v6.4c0 5.3 3.6 9.7 8.5 11.3 4.9-1.6 8.5-6 8.5-11.3V4.8z" fill="${fill}"/><path d="m8 12 2.9 2.9L16.2 9.4" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></g>`

const initials = (name: string) =>
  name.replace(/\(.*?\)/g, '').trim().split(/\s+/).slice(0, 2).map(word => word.charAt(0).toUpperCase()).join('') || '?'

export function draw(s: Summary, filter = '') {
  const out: string[] = []
  let y = PAD

  // Encabezado
  out.push(shield(PAD, y, 34, C.bar))
  out.push(text(PAD + 46, y + 15, 'IT Security', { size: 19, weight: 700 }))
  out.push(text(PAD + 46, y + 33, 'Frenado antes de llegar a Claude', { size: 12.5, fill: C.muted }))
  const pill = s.status.length * 7.2 + 34
  out.push(rect(W - PAD - pill, y + 4, pill, 26, 13, C.card, C.line))
  out.push(`<circle cx="${W - PAD - pill + 15}" cy="${y + 17}" r="4" fill="${s.isOnline ? C.green : C.red}"/>`)
  out.push(text(W - PAD - pill + 25, y + 21.5, s.status, { size: 12.5, weight: 600 }))
  y += 52

  // Alerta
  if (s.fresh) {
    out.push(rect(PAD, y, INNER, 74, 14, C.alert))
    out.push(`<circle cx="${PAD + 36}" cy="${y + 37}" r="20" fill="#fff" fill-opacity=".16"/>`)
    out.push(text(PAD + 36, y + 46, '!', { size: 26, weight: 800, fill: '#fff', anchor: 'middle' }))
    out.push(text(PAD + 70, y + 32, cut(`Bloqueo nuevo: ${s.fresh.person}`, 38), { size: 17, weight: 700, fill: '#fff' }))
    out.push(text(PAD + 70, y + 53, cut(`${kindsOf(s.fresh)} · ${sourceOf(s.fresh)}`, 50), { size: 13.5, fill: '#fff' }))
    y += 86
  }

  // Filtro elegido por Claude
  if (filter !== '') {
    out.push(rect(PAD, y, INNER, 36, 10, '#16304d', '#24588f'))
    out.push(text(PAD + 16, y + 23, cut(`Mostrando: ${filter}`, 46), { size: 13.5, weight: 600 }))
    out.push(text(W - PAD - 16, y + 23, 'filtrado por Claude', { size: 12, fill: '#b6d5f8', anchor: 'end' }))
    y += 48
  }

  // Número principal y ritmo
  out.push(rect(PAD, y, INNER, 142, 14, C.card, C.line))
  out.push(text(PAD + 18, y + 28, 'Bloqueos hoy', { size: 13, fill: C.muted }))
  out.push(text(PAD + 16, y + 86, `${s.today.length}`, { size: 60, weight: 700 }))
  const last = s.today[0]
  out.push(text(PAD + 18, y + 116, last === undefined ? (filter ? 'Ninguno con este filtro' : 'Ninguno todavía') : s.pending === 0 ? '✓ Todo resuelto' : `${s.pending} sin resolver`, { size: 13, fill: C.muted }))
  const chartX = PAD + 190
  const chartW = INNER - 190 - 18
  const step = chartW / SLOTS
  const max = Math.max(1, ...s.slots)
  const base = y + 104
  out.push(text(chartX, y + 28, 'Últimas 2 horas', { size: 13, fill: C.muted }))
  s.slots.forEach((n, i) => {
    const h = n === 0 ? 3 : Math.max(8, (n / max) * 54)
    const x = chartX + i * step + 2
    out.push(rect(x, base - h, step - 4, h, n === 0 ? 1.5 : 4, n === 0 ? C.track : C.bar))
  })
  const peak = s.slots.lastIndexOf(max)
  if (peak >= 0) out.push(text(chartX + peak * step + step / 2, base - 60, `${max}`, { size: 12, weight: 600, anchor: 'middle' }))
  out.push(text(chartX, y + 122, 'hace 2 h', { size: 11.5, fill: C.muted }))
  out.push(text(chartX + chartW, y + 122, 'ahora', { size: 11.5, fill: C.muted, anchor: 'end' }))
  y += 154

  // Tipo de dato
  const kinds = s.kinds.slice(0, 5)
  const kindsH = 46 + Math.max(1, kinds.length) * 38
  out.push(rect(PAD, y, INNER, kindsH, 14, C.card, C.line))
  out.push(text(PAD + 18, y + 28, 'Qué se intentó compartir', { size: 14, weight: 600 }))
  if (kinds.length === 0) out.push(text(PAD + 18, y + 58, 'Sin datos todavía.', { size: 13.5, fill: C.muted }))
  kinds.forEach(([name, n], i) => {
    const rowY = y + 44 + i * 38
    const full = INNER - 36
    out.push(text(PAD + 18, rowY + 13, cut(capital(name), 44), { size: 13.5 }))
    out.push(text(W - PAD - 18, rowY + 13, `${n}`, { size: 13.5, weight: 700, anchor: 'end' }))
    out.push(rect(PAD + 18, rowY + 20, full, 6, 3, C.track))
    out.push(rect(PAD + 18, rowY + 20, Math.max(6, (n / (kinds[0]?.[1] ?? 1)) * full), 6, 3, C.bar))
  })
  y += kindsH + 12

  // Personas
  const people = s.people.slice(0, 4)
  if (people.length > 0) {
    const peopleH = 46 + people.length * 42
    out.push(rect(PAD, y, INNER, peopleH, 14, C.card, C.line))
    out.push(text(PAD + 18, y + 28, 'Personas', { size: 14, weight: 600 }))
    if (s.people.length > people.length)
      out.push(text(W - PAD - 18, y + 28, `${s.people.length} en total`, { size: 12.5, fill: C.muted, anchor: 'end' }))
    people.forEach(([name, n], i) => {
      const mid = y + 60 + i * 42
      out.push(`<circle cx="${PAD + 34}" cy="${mid}" r="15" fill="#1b4a80"/>`)
      out.push(text(PAD + 34, mid + 4.5, initials(name), { size: 12, weight: 700, fill: '#fff', anchor: 'middle' }))
      out.push(text(PAD + 60, mid + 5, cut(name, 34), { size: 14 }))
      out.push(text(W - PAD - 18, mid + 5, n === 1 ? '1 bloqueo' : `${n} bloqueos`, { size: 13, fill: C.muted, anchor: 'end' }))
    })
    y += peopleH + 12
  }

  // Actividad
  const recent = s.today.slice(0, 6)
  if (recent.length > 0) {
    const listH = 48 + recent.length * 50
    out.push(rect(PAD, y, INNER, listH, 14, C.card, C.line))
    out.push(text(PAD + 18, y + 28, 'Actividad', { size: 14, weight: 600 }))
    if (recent.length > 1)
      out.push(`<path d="M${PAD + 24} ${y + 58}V${y + 58 + (recent.length - 1) * 50}" stroke="${C.line}" stroke-width="2"/>`)
    recent.forEach((one, i) => {
      const rowY = y + 58 + i * 50
      out.push(`<circle cx="${PAD + 24}" cy="${rowY}" r="5" fill="${s.isResolved(one) ? C.green : C.red}" stroke="${C.card}" stroke-width="3" paint-order="stroke"/>`)
      out.push(text(PAD + 42, rowY + 5, cut(one.person, 36), { size: 14, weight: 600 }))
      out.push(text(PAD + 42, rowY + 23, cut(`${kindsOf(one)} · ${sourceOf(one)}`, s.isResolved(one) ? 44 : 56), { size: 12.5, fill: C.muted }))
      out.push(text(W - PAD - 18, rowY + 5, hour(one.time), { size: 12.5, fill: C.muted, anchor: 'end' }))
      if (s.isResolved(one))
        out.push(text(W - PAD - 18, rowY + 23, '✓ Resuelto', { size: 12.5, weight: 600, anchor: 'end' }))
    })
    y += listH + 12
  }

  const H = y - 12 + PAD
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="-apple-system, system-ui, 'Segoe UI', sans-serif">${rect(0, 0, W, H, 18, C.page)}${out.join('')}</svg>`
}

// Lo mismo en palabras, para lectores de pantalla.
export const describe = (s: Summary, filter = '') =>
  [
    filter && `Mostrando: ${filter}.`,
    `IT Security, ${s.status}. ${s.today.length} bloqueos hoy, ${s.pending} sin resolver.`,
    s.fresh ? `Bloqueo nuevo: ${s.fresh.person}, ${kindsOf(s.fresh)}.` : '',
    ...s.today.slice(0, 6).map(one => `${hour(one.time)} ${one.person}: ${kindsOf(one)}, ${sourceOf(one)}.`),
  ].filter(Boolean).join(' ')
