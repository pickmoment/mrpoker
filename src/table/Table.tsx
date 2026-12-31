import { isAllIn, type Game, type Seat } from '../game'
import type { Profile } from '../profile'
import { portraits } from '../profile/images'
import { PlayingCard } from './Cards'
import { Chip, Chips } from './Chips'
import { ChevronRight, Crown, Pencil } from 'lucide-react'

export function resultText(game: Game, seat: Seat) {
  const mine = game.winner === seat
  return game.winner === null
    ? '무승부'
    : mine
      ? '승리  +' + game.bets[1 - seat]
      : '패배  −' + game.bets[seat]
}
interface Props {
  seat: Seat
  game: Game
  opponentCard?: number
  watching?: boolean
  online: boolean
  profile: Profile
  opponent?: Profile
  edit: () => void
  bubble?: { mine: boolean; text: string }
}
export function Table({
  game,
  seat,
  opponentCard,
  online,
  bubble,
  profile,
  opponent,
  edit,
  watching,
}: Props) {
  const done = game.phase === 'result'
  const showdown = game.phase === 'reveal'
  const myTurn = game.turn === seat
  const theirName = online ? (opponent?.name ?? '친구') : '미스터 캣'
  const allIn = isAllIn(game)
  const action = game.last?.action
  const label = !action
    ? ''
    : action.type === 'raise'
      ? '레이즈 +' + action.amount
      : { check: '체크', call: '콜', fold: '폴드' }[action.type]
  const status = done
    ? watching && game.winner !== null
      ? (game.winner === seat ? profile.name : theirName) + ' 승리'
      : resultText(game, seat)
    : showdown
      ? game.folded !== null
        ? '폴드'
        : '카드 공개!'
      : myTurn
        ? watching
          ? profile.name + '의 차례입니다'
          : '내 차례입니다'
        : theirName + '의 차례입니다'
  function player(mine: boolean) {
    const idx = mine ? seat : 1 - seat
    const active = !done && !showdown && mine === myTurn
    const won = done && idx === game.winner
    const name = mine ? profile.name : theirName
    return (
      <div
        className={'player ' + (mine ? 'me' : 'them') + (won ? ' won' : '') + (active ? ' active' : '')}
      >
        <PlayingCard
          key={game.hand}
          rank={game.cards?.[idx] ?? (mine || watching ? undefined : opponentCard)}
          red={idx === 1}
        />
        <div className="identity">
          <img
            src={portraits[mine ? profile.avatar : (opponent?.avatar ?? 'cat')]}
            className="avatar"
            alt=""
          />
          <div className="seat-info">
            <div className="player-name">
              <span title={name} className={name.length > 5 ? 'long-name' : undefined}>
                {name}
              </span>
              {!mine && !online && <small>AI</small>}
              {won && <Crown size={18} />}
            </div>
            <b>
              <Chip />
              {game.stacks[idx].toLocaleString()}
            </b>
          </div>
          {mine && !watching && (
            <button className="edit-seat" aria-label="내 프로필 수정" onClick={edit}>
              <Pencil />
            </button>
          )}
          {bubble?.mine === mine && <span className="bubble">{bubble.text}</span>}
          {game.last?.seat === idx && (!done || game.folded !== null) && bubble?.mine !== mine && (
            <span className="move-label" key={game.pot}>
              {label}
            </span>
          )}
        </div>
      </div>
    )
  }
  return (
    <section
      className={'table' + (allIn ? ' all-in' : '') + (showdown ? ' tense' : '')}
      aria-label="인디언 포커 테이블"
    >
      <div className="rail">
        <div className="inlay" />
      </div>
      <div className="suits" aria-hidden>
        <span>♠</span>
        <span>♥</span>
        <span>♦</span>
        <span>♣</span>
      </div>
      <div className="round">
        <i />
        ROUND {String(game.hand).padStart(2, '0')}
        <i />
      </div>
      <div className="players">
        {player(true)}
        <div className="pool">
          {allIn && <strong>ALL IN</strong>}
          <div className="money" key={game.pot}>
            <Chips pot={game.pot} />
            {game.last && (action?.type === 'raise' || action?.type === 'call') && (
              <div className={'transfer ' + (game.last.seat === seat ? 'left' : 'right')}>
                <Chip />
                <Chip />
                <Chip />
              </div>
            )}
          </div>
          <div className="pot">
            <span>TOTAL POT</span>
            <b key={game.pot}>{game.pot.toLocaleString()}</b>
          </div>
          {done && game.winner !== null && (
            <div className={'payout ' + (game.winner === seat ? 'left' : 'right')}>
              <Chips pot={game.pot} />
            </div>
          )}
        </div>
        {player(false)}
      </div>
      <div className={'turn' + (done ? ' result' : '')} aria-live="polite">
        <div>
          <ChevronRight />
          <ChevronRight />
        </div>
        <span>{status}</span>
        <div>
          <ChevronRight />
          <ChevronRight />
        </div>
      </div>
    </section>
  )
}
