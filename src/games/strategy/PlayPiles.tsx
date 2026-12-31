import { useState } from 'react'
import { ChevronRight, LogOut } from 'lucide-react'
import { portraits } from '../../profile/images'
import type { Profile } from '../../profile'
import { Dialog } from '../../ui/Dialog'
import back from '../../art/back.svg'
import { SUITS } from '../blackjack/engine/types'
import { CardFace } from '../blackjack/ui/Deck'
import { cardText, rankText, type Card } from '../originals/shared'
import { describePlay, type Play, type TowerPlay } from './plays'
import { symbol } from './simultaneous'
import './playPiles.css'

type Props = {
  profiles: Profile[]
  seat: number
} & (
  | { game: 'kingmaker' | 'market'; plays: Play[]; names: Record<Card['suit'], string> }
  | { game: 'collapse'; plays: TowerPlay[] }
)

type Move = Play | TowerPlay

function PlayedCard({ move, full = false }: { move: Move; full?: boolean }) {
  const c = move.card
  if (move.kind === 'escape')
    return (
      <span className="played-exit">
        <LogOut size={16} />
      </span>
    )
  if (!c) return <img className="played-back" src={back} alt="비밀 공작" />
  if (full) return <CardFace card={c} />
  return (
    <span className="played-face" data-red={c.suit === 'H' || c.suit === 'D'} aria-label={cardText(c)}>
      {rankText(c)}
      <br />
      {symbol[c.suit]}
    </span>
  )
}

function Slip({
  move,
  profiles,
  seat,
  recent,
}: {
  move: Move
  profiles: Profile[]
  seat: number
  recent: boolean
}) {
  const { label, tone } = describePlay(move)
  const p = profiles[move.actor]
  return (
    <span className="played-slip" data-tone={tone} data-recent={recent}>
      <PlayedCard move={move} />
      <span className="played-copy">
        <span>
          <img src={portraits[p.avatar]} alt="" />
          <b>{move.actor === seat ? '나' : p.name}</b>
        </span>
        <strong>{label}</strong>
      </span>
      {(move.kind === 'build' || move.kind === 'gamble' || move.kind === 'escape') && (
        <small>
          탑 {move.before} → {move.after}
        </small>
      )}
    </span>
  )
}

function PlayDetails({
  title,
  moves,
  profiles,
  seat,
  close,
  game,
}: {
  title: string
  moves: Move[]
  profiles: Profile[]
  seat: number
  close: () => void
  game: Props['game']
}) {
  return (
    <Dialog title={title + ' 기록 · ' + moves.length + '건'} close={close}>
      <div className="played-details">
        {moves
          .slice()
          .reverse()
          .map((move, i) => {
            const player = profiles[move.actor]
            const { detail, tone } = describePlay(move)
            return (
              <div key={moves.length - i} data-tone={tone}>
                <PlayedCard move={move} full />
                <div>
                  <b>
                    <img src={portraits[player.avatar]} alt="" />
                    {player.name}
                    {move.actor === seat ? ' (나)' : ''}
                    <span>
                      {move.stage}
                      {game === 'market' ? '라운드' : game === 'kingmaker' ? '턴' : '번째'}
                    </span>
                  </b>
                  <strong>{detail}</strong>
                  {move.kind === 'sell' && <small>버린 행동 카드 {cardText(move.card)}</small>}
                </div>
              </div>
            )
          })}
      </div>
    </Dialog>
  )
}

export function PlayPiles(props: Props) {
  const { profiles, seat, game } = props
  const [area, show] = useState<string>()
  const tower = game === 'collapse'
  const plays: Move[] = props.plays ?? []
  const latest = plays.at(-1)
  const groups =
    props.game === 'collapse'
      ? [{ title: '공용 탑', moves: plays }]
      : SUITS.map((s) => ({
          title: props.names[s],
          moves: (props.plays ?? []).filter((p) => p.target === s),
        }))
  const expanded = groups.find((g) => g.title === area)
  return (
    <div className="played-piles" data-game={game}>
      {groups.map(({ title, moves }) => {
        const visible = tower ? moves.slice(-4) : moves.slice(-3).reverse()
        return (
          <button
            type="button"
            key={title}
            disabled={!moves.length}
            aria-label={title + ' 기록 ' + moves.length + '건'}
            onClick={() => show(title)}
          >
            <span className="played-stack">
              {visible.map((move, i) => (
                <Slip
                  key={tower ? move.stage : moves.length - i}
                  move={move}
                  profiles={profiles}
                  seat={seat}
                  recent={move === latest || move.kind === 'close'}
                />
              ))}
              {!moves.length && (
                <span className="played-empty">
                  {tower ? '건설 · 도박 · 탈출 기록이 여기에 쌓여요' : '—'}
                </span>
              )}
            </span>
            {moves.length > 0 && (
              <span className="played-count">
                {tower ? '탑 기록 전체' : '전체'} {moves.length}건<ChevronRight size={13} />
              </span>
            )}
          </button>
        )
      })}
      {expanded && (
        <PlayDetails
          title={expanded.title}
          moves={expanded.moves}
          profiles={profiles}
          seat={seat}
          close={() => show(undefined)}
          game={game}
        />
      )}
    </div>
  )
}
