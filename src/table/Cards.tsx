import back from '../art/back.svg'

const pips: Record<number, number[][]> = {
  1: [[100, 140]],
  2: [
    [100, 55],
    [100, 225],
  ],
  3: [
    [100, 55],
    [100, 140],
    [100, 225],
  ],
  4: [
    [61, 55],
    [139, 55],
    [61, 225],
    [139, 225],
  ],
  5: [],
  6: [],
  7: [],
  8: [],
  9: [],
  10: [],
}
pips[5] = [...pips[4], ...pips[1]]
pips[6] = [...pips[4], [61, 140], [139, 140]]
pips[7] = [...pips[6], [100, 97]]
pips[8] = [...pips[7], [100, 183]]
const sides = [55, 112, 168, 225].flatMap((y) => [
  [65, y],
  [135, y],
])
pips[9] = [...sides, ...pips[1]]
pips[10] = [...sides, [100, 83], [100, 197]]

export function Suit({ red = false }: { red?: boolean }) {
  return red ? (
    <path d="M0 22C-4 15-23 3-23-9C-23-23-7-26 0-15C7-26 23-23 23-9C23 3 4 15 0 22Z" />
  ) : (
    <path d="M0-23C-5-15-23-5-23 6C-23 18-10 22-3 14Q-4 20-9 23H9Q4 20 3 14C10 22 23 18 23 6C23-5 5-15 0-23Z" />
  )
}

export function Face({ rank, red }: { rank: number; red: boolean }) {
  return (
    <svg
      className="face"
      viewBox="0 0 200 280"
      fill={red ? '#e7333e' : '#161f2a'}
      aria-label={rank + '점'}
      role="img"
    >
      {[0, 180].map((deg) => (
        <g key={deg} transform={'rotate(' + deg + ' 100 140)'}>
          <text
            x="22"
            y="39"
            textAnchor="middle"
            fontFamily="Georgia, serif"
            fontSize={rank === 10 ? 32 : 39}
            fontWeight="bold"
            letterSpacing="-1.5"
          >
            {rank === 1 ? 'A' : rank}
          </text>
          <g transform="translate(22 56) scale(.46)">
            <Suit red={red} />
          </g>
        </g>
      ))}
      {pips[rank].map(([x, y], i) => (
        <g
          key={i}
          transform={
            'translate(' +
            x +
            ' ' +
            y +
            ') scale(' +
            (rank === 1 ? 2 : rank >= 9 ? 0.84 : 0.91) +
            ') rotate(' +
            (y > 140 ? 180 : 0) +
            ')'
          }
        >
          <Suit red={red} />
        </g>
      ))}
    </svg>
  )
}

export function PlayingCard({ rank, red }: { rank?: number; red: boolean }) {
  return (
    <div className="card-scene">
      <div className={'playing-card' + (rank ? ' open' : '')}>
        <img className="back" alt="비공개 카드" aria-hidden={!!rank} src={back} draggable={false} />
        {rank && <Face rank={rank} red={red} />}
      </div>
    </div>
  )
}
