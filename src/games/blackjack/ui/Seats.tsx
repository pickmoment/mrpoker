import { useState } from 'react'
import { Pencil } from 'lucide-react'
import type { Profile } from '../../../profile'
import { portraits } from '../../../profile/images'
import { Chip } from '../../../table/Chips'
import { Dialog } from '../../../ui/Dialog'
import { score, type Game, type Player, type Hand } from '../engine'
import { Cards } from './Deck'

export const results = {
  blackjack: '블랙잭',
  win: '승리',
  lose: '패배',
  bust: '버스트',
  push: '무승부',
}

export function committed(player: Player) {
  return player.hands.length ? player.hands.reduce((sum, hand) => sum + hand.bet, 0) : player.bet
}

export function describeHand(hand: Hand) {
  if (hand.outcome) return results[hand.outcome]
  if (score(hand.cards) > 21) return '버스트'
  return hand.done ? '완료' : ''
}

export interface SeatProps {
  game: Game
  profiles: Profile[]
  seat: number
  watching?: boolean
  bubble?: { seat: number; text: string }
  edit: () => void
}

export function Seats({ game, profiles, seat, bubble, edit, watching }: SeatProps) {
  const [inspected, inspect] = useState<number>()
  const me = game.players[seat]
  const person = profiles[seat]
  const atRisk = me.stack + (game.phase === 'result' ? 0 : committed(me))
  const people = game.players.map((_, i) => i).filter((i) => i !== seat)
  const inspectedPlayer = inspected !== undefined ? game.players[inspected] : undefined

  function reaction(i: number) {
    return bubble?.seat === i && <span className="bj-reaction">{bubble.text}</span>
  }
  function other(i: number) {
    const player = game.players[i]
    const profile = profiles[i]
    const note =
      game.phase === 'betting'
        ? player.bet
          ? '베팅 ' + player.bet
          : '대기 중'
        : game.phase === 'result'
          ? (player.net > 0 ? '+' : '') + player.net
          : player.hands.map((hand) => score(hand.cards)).join(' / ') + '점'
    return (
      <button
        className={'bj-peer' + (game.turn === i ? ' bj-peer-active' : '')}
        key={i}
        onClick={() => inspect(i)}
        aria-label={profile.name + '의 패 보기'}
        title={profile.name + ' · ' + note}
      >
        <img src={portraits[profile.avatar]} alt="" />
        <span>
          <b>{profile.name}</b>
          <strong>{note}</strong>
        </span>
        {reaction(i)}
      </button>
    )
  }
  return (
    <>
      <div className="bj-peers">
        <div>{people.filter((_, i) => i % 2 === 0).map(other)}</div>
        <div>{people.filter((_, i) => i % 2 === 1).map(other)}</div>
      </div>
      <button
        className={'bj-seat' + (atRisk <= 200 ? ' bj-risk' : '')}
        onClick={watching ? () => inspect(seat) : edit}
        aria-label={watching ? person.name + '의 패 보기' : '내 프로필 수정'}
      >
        <img src={portraits[person.avatar]} alt="" />
        <span>
          <b>{person.name}</b>
          <strong>
            <Chip />
            {me.stack.toLocaleString()}
          </strong>
        </span>
        {!watching && <Pencil size={15} />}
        {reaction(seat)}
      </button>
      {inspected !== undefined && inspectedPlayer && (
        <Dialog title={profiles[inspected].name} close={() => inspect(undefined)}>
          <p>
            보유 칩 {inspectedPlayer.stack.toLocaleString()} · 베팅{' '}
            {committed(inspectedPlayer).toLocaleString()}
          </p>
          {!inspectedPlayer.hands.length && <p>{inspectedPlayer.bet ? '베팅 완료' : '베팅 대기 중'}</p>}
          {inspectedPlayer.hands.map((hand, index) => (
            <div key={index} className="bj-inspect">
              <Cards cards={hand.cards} />
              <strong>
                {score(hand.cards)}점 {describeHand(hand)}
              </strong>
            </div>
          ))}
        </Dialog>
      )}
    </>
  )
}
