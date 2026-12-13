import { TEXT_FONT, TITLE_FONT } from './font'
import { drawSiren } from './siren'
import type { Alarm } from '../types'

// El aviso de bloqueo, para las superficies que dibujan SVG. Un dibujo por color: el mod
// los alterna, y acá sólo se mueve la sirena.

const W = 720
const H = 168
const LEFT = 188
const X = LEFT + 26

const esc = (text: string) =>
  text.replace(/[\u0000-\u001f]/g, ' ').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text)
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

export function drawNotice({ title, detail, phase }: Alarm) {
  const isRed = phase === 'rojo'
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="${TEXT_FONT}">
<defs><clipPath id="k"><rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="20"/></clipPath></defs>
<g clip-path="url(#k)"><rect width="${W}" height="${H}" fill="${isRed ? '#d92d3a' : '#ffd43b'}"></rect><rect width="${LEFT}" height="${H}" fill="#17181c"/>${drawSiren(phase, LEFT, H)}</g>
<rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="20" fill="none" stroke="#17181c" stroke-opacity=".14" stroke-width="2"/>
<rect x="${X}" y="22" width="106" height="26" rx="6" fill="${isRed ? '#ffd43b' : '#17181c'}"></rect>
<text x="${X + 53}" y="40" font-family="${TITLE_FONT}" font-size="14" font-weight="800" letter-spacing="1.200" text-anchor="middle" fill="${isRed ? '#17181c' : '#ffd43b'}">WARNING</text>
<text x="${X}" y="84" font-family="${TITLE_FONT}" font-size="29" font-weight="800" letter-spacing="-.5" fill="${isRed ? '#ffffff' : '#17181c'}">${esc(title)}</text>
<text x="${X}" y="112" font-size="15.500" font-weight="650" fill="${isRed ? '#ffffff' : '#17181c'}">${esc(cut(capital(detail), 58))}</text>
<text x="${X}" y="140" font-size="15.500" fill="${isRed ? '#ffffff' : '#17181c'}">Claude no lo vio. Sacá ese dato y volvé a intentar.</text></svg>`
}
