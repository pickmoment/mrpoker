import type { CSSProperties } from 'react'
import type { Card } from '../engine'

const shapes = {
  S: 'M0-24C-8-13-23-6-23 6C-23 19-10 21-3 13Q-4 19-10 23H10Q4 19 3 13C10 21 23 19 23 6C23-6 8-13 0-24Z',
  H: 'M0 22C-5 14-23 3-23-9C-23-23-7-26 0-15C7-26 23-23 23-9C23 3 5 14 0 22Z',
  D: 'M0-25L19 0L0 25L-19 0Z',
  C: 'M-3 13C-12 25-24 16-24 7C-24-2-16-8-8-4C-17-16-8-24 0-24C8-24 17-16 8-4C16-8 24-2 24 7C24 16 12 25 3 13Q4 20 10 23H-10Q-4 20-3 13Z',
}
const suits = { S: '스페이드', H: '하트', D: '다이아몬드', C: '클로버' }
const ranks = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']

function spots(rank: number) {
  const rows = rank >= 9 ? [54, 111, 169, 226] : rank >= 6 || rank === 3 ? [54, 140, 226] : [54, 226]
  const dots = rows.flatMap((y) => (rank < 4 ? [100] : [68, 132]).map((x) => [x, y]))
  if (rank === 5 || rank === 9) dots.push([100, 140])
  if (rank === 7 || rank === 8) dots.push([100, 97])
  if (rank === 8) dots.push([100, 183])
  if (rank === 10) dots.push([100, 82], [100, 198])
  return dots
}

function Court({ rank, red }: { rank: number; red: boolean }) {
  const ink = '#1e2840'
  const cloth = red ? '#cd2c42' : '#235391'
  const gold = '#ffc448'
  return (
    <>
      <rect x="46" y="31" width="108" height="218" rx="4" fill="#ffedc3" stroke={ink} strokeWidth="3" />
      {[0, 180].map((angle) => (
        <g
          key={angle}
          transform={'rotate(' + angle + ' 100 140)'}
          stroke={ink}
          strokeWidth="3"
          strokeLinejoin="round"
        >
          <path d="M48 121L82 96H118L152 121V140H48Z" fill={cloth} />
          <path d="M49 118L78 140H105L62 109ZM151 118L122 140H95L138 109Z" fill={gold} />
          <path d="M63 118L65 70Q75 33 128 55L139 118L115 110L100 130L85 110Z" fill={ink} />
          <path d="M75 63H125V88Q125 106 100 112Q75 106 75 88Z" fill="#ffd79b" />
          <path
            d="M82 77L93 78M107 78L118 77M89 80V85M111 80V85M95 96Q100 99 105 96"
            strokeLinecap="round"
            fill="none"
          />
          {rank === 13 && (
            <path fill={ink} d="M72 89L85 95L100 90L115 95L128 89Q124 116 100 121Q76 116 72 89Z" />
          )}
          {rank === 12 && (
            <>
              <circle cx="71" cy="97" r="6" fill={gold} />
              <circle cx="129" cy="97" r="6" fill={gold} />
            </>
          )}
          {rank === 11 ? (
            <path d="M66 68Q100 18 137 61L132 69Z" fill={cloth} />
          ) : (
            <path fill={gold} d="M70 70L61 40L84 53L100 36L116 53L139 40L130 70Z" />
          )}
          <path d="M100 50L107 58L100 66L93 58Z" fill={cloth} />
        </g>
      ))}
    </>
  )
}

export function CardFace({ card }: { card: Card }) {
  const { rank, suit } = card
  const red = suit === 'H' || suit === 'D'
  return (
    <svg
      className="bj-card"
      viewBox="0 0 200 280"
      fill={red ? '#dc263d' : '#161f2a'}
      role="img"
      aria-label={suits[suit] + ' ' + ranks[rank]}
    >
      {[0, 180].map((angle) => (
        <g key={angle} transform={'rotate(' + angle + ' 100 140)'}>
          <text
            x="25"
            y="44"
            textAnchor="middle"
            fontFamily="Georgia, serif"
            fontWeight="bold"
            fontSize={rank === 10 ? 37 : 47}
            letterSpacing="-2"
          >
            {ranks[rank]}
          </text>
          <path transform="translate(25 66) scale(.63)" d={shapes[suit]} />
        </g>
      ))}
      {rank === 1 ? (
        <g>
          <path transform="translate(100 141) scale(2.5)" d={shapes[suit]} />
          <path fill="#fff8e3" d="M100 120L105 135L120 140L105 145L100 160L95 145L80 140L95 135Z" />
        </g>
      ) : rank > 10 ? (
        <Court rank={rank} red={red} />
      ) : (
        spots(rank).map(([x, y], i) => (
          <path
            key={i}
            d={shapes[suit]}
            transform={'translate(' + x + ' ' + y + ') rotate(' + (y > 140 ? 180 : 0) + ') scale(.77)'}
          />
        ))
      )}
    </svg>
  )
}

export function Cards({ cards }: { cards: Card[] }) {
  // Fan out small hands, overlap additional cards while retaining the indices.
  const step = Math.min(0.76, 2.2 / Math.max(1, cards.length - 1))
  return (
    <div className="bj-cards" style={{ '--spread': 1 + step * (cards.length - 1) } as CSSProperties}>
      {cards.map((card, i) => (
        <div
          key={i}
          className="bj-deal"
          style={
            {
              '--offset': step * i,
              '--angle': (i - (cards.length - 1) * 0.5) * Math.min(5, 24 / cards.length) + 'deg',
            } as CSSProperties
          }
        >
          <CardFace card={card} />
        </div>
      ))}
    </div>
  )
}
