import type { CSSProperties } from 'react'
export function Confetti() {
  return (
    <div className="confetti" aria-hidden>
      {Array.from({ length: 42 }, (_, i) => (
        <i
          key={i}
          style={
            {
              '--x': Math.sin(i * 37) * 45 + 'vw',
              '--y': -15 - (i % 10) * 4 + 'vh',
              '--delay': (i % 9) * 0.033 + 's',
            } as CSSProperties
          }
        />
      ))}
    </div>
  )
}
