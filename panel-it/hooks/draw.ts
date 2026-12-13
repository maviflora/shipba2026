import { TEXT_FONT, TITLE_FONT } from './font'
import { capital, hour, kindsOf, SLOTS, sourceOf } from './summary'
import type { Summary } from './summary'

// El dashboard como un solo SVG, para las superficies que lo dibujan (Claude Desktop, VS Code).

const W = 480
const PAD = 18
const INNER = W - PAD * 2
const C = {
  page: '#f4f2ec', card: '#ffffff', line: '#e6e2d8', ink: '#1b1c20', soft: '#62656d', track: '#ebe8df',
  red: '#d92d3a', redSoft: '#fde9ea', redInk: '#a8162a', green: '#0b7a55', greenSoft: '#e0f3eb',
  yellow: '#ffd43b', dark: '#1b1c20', darkTrack: '#3a3c44',
}

const esc = (text: string) =>
  text.replace(/[\u0000-\u001f]/g, ' ').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text)

type TextStyle = { size?: number; weight?: number; fill?: string; anchor?: 'start' | 'middle' | 'end' }
const text = (x: number, y: number, value: string, { size = 14, weight = 400, fill = C.ink, anchor = 'start' }: TextStyle = {}) =>
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}"${size >= 15 && weight >= 600 ? ` font-family="${TITLE_FONT}"` : ''}>${esc(value)}</text>`
const rect = (x: number, y: number, w: number, h: number, r: number, fill: string, stroke = 'none') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}"/>`
const icon = (x: number, y: number, size: number, path: string, color: string) =>
  `<g transform="translate(${x} ${y}) scale(${size / 24})" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></g>`

const SHIELD = 'M12 2.500 4 5.500v6c0 5 3.400 8.700 8 10 4.600-1.300 8-5 8-10v-6zM8.500 12l2.500 2.500 4.500-5'
// Un ícono por tipo de dato. El primero que coincide.
const ICONS: [RegExp, string][] = [
  [/tarjeta/i, 'M3 6.500h18v11H3zM3 10.500h18M6.500 14.500h3'],
  [/cuit/i, 'M3 5.500h18v13H3zM6.500 15.500c.4-1.600 1.400-2.400 2.500-2.400s2.100.8 2.500 2.400M9 10.800a1.300 1.300 0 1 0 0-2.600 1.300 1.300 0 0 0 0 2.600M14.500 10h3.500M14.500 13.500h3.500'],
  [/clave|token|api/i, 'M8 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8M12 12h9v3.500M17 12v2.500'],
  [/contrase|secreto|url/i, 'M5.500 11h13v9h-13zM8.500 11V7.500a3.500 3.500 0 0 1 7 0V11M12 14.500v2'],
  [/documento/i, 'M6 3h8l4.500 4.500V21H6zM14 3v4.500h4.500M9 12.500h6M9 16h6'],
]
const OTHER = 'M12 3 2.500 20h19zM12 10v4.500M12 17v.2'
const iconOf = (kind: string) => ICONS.find(([re]) => re.test(kind))?.[1] ?? OTHER
const initials = (name: string) =>
  name.replace(/\(.*?\)/g, '').trim().split(/\s+/).slice(0, 2).map(word => word.charAt(0).toUpperCase()).join('') || '?'

export function draw(s: Summary, filter = '') {
  const out: string[] = []
  let y = PAD + 2

  // Encabezado
  out.push(icon(PAD, y + 1, 30, SHIELD, C.ink))
  out.push(text(PAD + 40, y + 23, 'Seguridad', { size: 21, weight: 700 }))
  const pill = s.status.length * 7.2 + 34
  out.push(rect(W - PAD - pill, y + 3, pill, 27, 13.5, s.isOnline ? C.greenSoft : C.redSoft))
  out.push(`<circle cx="${W - PAD - pill + 15}" cy="${y + 16.5}" r="4" fill="${s.isOnline ? C.green : C.red}"/>`)
  out.push(text(W - PAD - pill + 25, y + 21, s.status, { size: 12.5, weight: 600, fill: s.isOnline ? C.green : C.redInk }))
  y += 46

  // Alerta
  if (s.fresh) {
    out.push(rect(PAD, y, INNER, 78, 18, C.red))
    out.push(`<circle cx="${PAD + 39}" cy="${y + 39}" r="22" fill="${C.yellow}"/>`)
    out.push(icon(PAD + 26, y + 26, 26, iconOf(s.fresh.kinds[0] ?? ''), C.ink))
    out.push(text(PAD + 76, y + 34, cut(`${s.fresh.person} recién`, 34), { size: 16.5, weight: 700, fill: '#fff' }))
    out.push(text(PAD + 76, y + 56, cut(kindsOf(s.fresh), 48), { size: 14, fill: '#fff' }))
    y += 90
  }

  // Filtro elegido por Claude
  if (filter !== '') {
    out.push(rect(PAD, y, INNER, 38, 19, C.yellow))
    out.push(text(PAD + 18, y + 24.5, cut(`Mostrando: ${filter}`, 42), { size: 14, weight: 700 }))
    out.push(text(W - PAD - 18, y + 24.5, 'filtrado por Claude', { size: 12.5, anchor: 'end' }))
    y += 50
  }

  // Total, con un anillo que se completa a medida que se resuelven
  const total = s.today.length
  const done = total - s.pending
  out.push(rect(PAD, y, INNER, 158, 20, C.dark))
  const cx = PAD + 80
  const cy = y + 79
  const round = 2 * Math.PI * 54
  out.push(`<circle cx="${cx}" cy="${cy}" r="54" fill="none" stroke="${total === 0 ? C.darkTrack : C.red}" stroke-width="11"/>`)
  if (done > 0)
    out.push(`<circle cx="${cx}" cy="${cy}" r="54" fill="none" stroke="#3ecf9a" stroke-width="11" stroke-dasharray="${(done / total) * round} ${round}" transform="rotate(-90 ${cx} ${cy})"/>`)
  out.push(text(cx, cy + 15, `${total}`, { size: total > 99 ? 34 : 44, weight: 700, fill: '#fff', anchor: 'middle' }))
  const rx = PAD + 164
  out.push(text(rx, y + 36, total === 1 ? 'bloqueo hoy' : 'bloqueos hoy', { size: 17, weight: 600, fill: '#fff' }))
  const state = !s.isOnline ? 'Sin conexión: pueden faltar bloqueos' : total === 0 ? (filter ? 'Ninguno con este filtro' : 'Todo tranquilo') : s.pending === 0 ? '✓ Todo resuelto' : `${s.pending} sin resolver`
  out.push(text(rx, y + 57, state, { size: 13.5, fill: '#c9cbd2' }))
  const chartW = INNER - 164 - 22
  const step = chartW / SLOTS
  const max = Math.max(1, ...s.slots)
  const base = y + 122
  s.slots.forEach((n, i) => {
    const h = n === 0 ? 4 : Math.max(10, (n / max) * 44)
    out.push(rect(rx + i * step, base - h, step - 5, h, n === 0 ? 2 : 4, n === 0 ? C.darkTrack : C.yellow))
  })
  out.push(text(rx, y + 141, 'hace 2 h', { size: 11.5, fill: '#c9cbd2' }))
  out.push(text(rx + chartW - 5, y + 141, 'ahora', { size: 11.5, fill: '#c9cbd2', anchor: 'end' }))
  y += 182

  // Tipos de dato, en fichas
  const kinds = s.kinds.slice(0, 6)
  if (kinds.length > 0) {
    out.push(text(PAD + 2, y + 10, 'Qué intentaron compartir', { size: 15, weight: 700 }))
    y += 24
    const tileW = (INNER - 10) / 2
    kinds.forEach(([name, n], i) => {
      const x = PAD + (i % 2) * (tileW + 10)
      const ty = y + Math.floor(i / 2) * 76
      out.push(rect(x, ty, tileW, 66, 16, C.card, C.line))
      out.push(rect(x + 13, ty + 13, 40, 40, 12, C.redSoft))
      out.push(icon(x + 22, ty + 22, 22, iconOf(name), C.redInk))
      out.push(text(x + 64, ty + 30, `${n}`, { size: 19, weight: 700 }))
      out.push(text(x + 64, ty + 49, cut(capital(name.replace(/^documento marcado .*/i, 'doc. confidencial')), 23), { size: 12.5, fill: C.soft }))
    })
    y += Math.ceil(kinds.length / 2) * 76 + 14
  }

  // Actividad
  const recent = s.today.slice(0, 6)
  if (recent.length > 0) {
    out.push(text(PAD + 2, y + 10, 'Actividad', { size: 15, weight: 700 }))
    const people = s.people.length
    out.push(text(W - PAD - 2, y + 10, people === 1 ? '1 persona' : `${people} personas`, { size: 12.5, fill: C.soft, anchor: 'end' }))
    y += 24
    out.push(rect(PAD, y, INNER, recent.length * 62, 18, C.card, C.line))
    recent.forEach((one, i) => {
      const rowY = y + i * 62
      const isDone = s.isResolved(one)
      if (i > 0) out.push(`<path d="M${PAD + 66} ${rowY}H${W - PAD - 16}" stroke="${C.line}"/>`)
      out.push(`<circle cx="${PAD + 36}" cy="${rowY + 31}" r="18" fill="${C.track}"/>`)
      out.push(text(PAD + 36, rowY + 35.5, initials(one.person), { size: 13, weight: 700, anchor: 'middle' }))
      out.push(text(PAD + 66, rowY + 27, cut(one.person, 28), { size: 14.5, weight: 600 }))
      out.push(text(PAD + 66, rowY + 46, cut(`${kindsOf(one)} · ${sourceOf(one)}`, 42), { size: 12.5, fill: C.soft }))
      out.push(text(W - PAD - 16, rowY + 24, hour(one.time), { size: 12, fill: C.soft, anchor: 'end' }))
      const label = isDone ? '✓ Resuelto' : 'Bloqueado'
      out.push(rect(W - PAD - 16 - 76, rowY + 32, 76, 20, 10, isDone ? C.greenSoft : C.redSoft))
      out.push(text(W - PAD - 16 - 38, rowY + 46, label, { size: 11.5, weight: 700, fill: isDone ? C.green : C.redInk, anchor: 'middle' }))
    })
    y += recent.length * 62
  }

  const H = y + PAD
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="${TEXT_FONT}">${rect(0, 0, W, H, 20, C.page)}${out.join('')}</svg>`
}

// Lo mismo en palabras, para lectores de pantalla.
export const describe = (s: Summary, filter = '') =>
  [
    filter && `Mostrando: ${filter}.`,
    `IT Security, ${s.status}. ${s.today.length} bloqueos hoy, ${s.pending} sin resolver.`,
    s.fresh ? `Bloqueo nuevo: ${s.fresh.person}, ${kindsOf(s.fresh)}.` : '',
    ...s.today.slice(0, 6).map(one => `${hour(one.time)} ${one.person}: ${kindsOf(one)}, ${sourceOf(one)}.`),
  ].filter(Boolean).join(' ')
