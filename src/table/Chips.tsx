import { useId } from 'react'
const colors = {
  yellow: ['#ffca39', '#ffec85', '#dc7518', '#81411c'],
  red: ['#f64645', '#ff9a7d', '#bd2333', '#751832'],
  blue: ['#268cf1', '#67cfff', '#1654a9', '#0b3068'],
}
type Color = keyof typeof colors

function Token({ color }: { color: Color }) {
  const [main, light, shade, edge] = colors[color]
  return (
    <g>
      <path d="M-34 0V7A34 17 0 0 0 34 7V0Z" fill={shade} stroke={edge} strokeWidth="1.7" />
      <path d="M-29 7v8m22 1v7m23-9v7m15-15v7" stroke="#ffefc8" strokeWidth="6" />
      <ellipse rx="34" ry="17" fill={main} stroke={edge} strokeWidth="1.5" />
      <g transform="scale(1 .5)">
        <circle r="29.8" fill="none" stroke="#fff0d6" strokeWidth="7.4" strokeDasharray="10 13.4" />
        <circle r="23" fill={shade} stroke={light} strokeWidth="2" />
        <circle cy="2" r="20" fill={main} stroke={edge} strokeWidth="1" />
        <path
          fill={light}
          d="M0-12C-2-7-12-3-12 4C-12 10-5 12-1 8L-4 13H4L1 8C5 12 12 10 12 4C12-3 2-7 0-12"
        />
      </g>
    </g>
  )
}

export function Chips({ pot }: { pot: number }) {
  const id = useId()
  const extra = Math.min(3, Math.floor(pot / 300))
  const pile = (color: Color, x: number, y: number, n: number) =>
    Array.from({ length: n }, (_, i) => (
      <use key={i} href={'#' + id + color} transform={'translate(' + x + ' ' + (y - i * 8) + ')'} />
    ))
  return (
    <svg className="chips" viewBox="0 0 202 132" aria-hidden>
      <defs>
        {(Object.keys(colors) as Color[]).map((color) => (
          <g key={color} id={id + color}>
            <Token color={color} />
          </g>
        ))}
      </defs>
      <ellipse cx="99" cy="106" rx="90" ry="23" fill="#001810" opacity=".4" />
      {pile('blue', 145, 81, 4 + extra)}
      {pile('red', 58, 83, 6 + extra)}
      {pile('yellow', 105, 104, 4 + extra)}
      {pile('red', 163, 105, 1)}
    </svg>
  )
}

export function Chip() {
  return (
    <svg width="20" height="20" viewBox="0 0 40 40" aria-hidden>
      <circle cx="20" cy="20" r="19" fill="#ffbb23" />
      <circle
        cx="20"
        cy="20"
        r="15.8"
        stroke="#fff3bb"
        strokeDasharray="6 6.4"
        strokeWidth="5.2"
        fill="none"
      />
      <circle cx="20" cy="20" r="11" fill="#ffc52e" stroke="#be6c0e" strokeWidth="2" />
      <path fill="#fff39e" d="M20 12L26 20L20 28L14 20Z" />
    </svg>
  )
}
