import { useRef, useState, type PointerEvent } from 'react'
import { ChevronRight, Hand as HandIcon, History, Layers2, Plus, Smile, Split } from 'lucide-react'
import { Chip, Chips } from '../../../table/Chips'
import { legal, score, MIN_BET, isOver, type Action, type Game } from '../engine'
import { Cards } from './Deck'
import { Seats, committed, describeHand, results, type SeatProps } from './Seats'
import { Wager, Presets } from './Wager'
import './blackjack.css'

export { BlackjackHelp } from './BlackjackHelp'
export interface BlackjackTableProps extends SeatProps {
  disabled: boolean
  act: (action: Action) => void
  next: () => void
  open: (panel: 'emote' | 'history') => void
}

function status(game: Game, seat: number, whose: string) {
  const player = game.players[seat]
  if (game.phase === 'dealer') return '딜러의 차례입니다'
  if (game.phase === 'result') {
    const result = player.hands[0].outcome
    const main = player.hands.length === 1 && result ? results[result] : '합계'
    return main + '  ' + (player.net > 0 ? '+' : '') + player.net.toLocaleString()
  }
  if (game.turn !== seat) return whose + '의 차례입니다'
  return player.hands.length === 2
    ? (game.hand === 0 ? '첫 번째' : '두 번째') + ' 패 · 내 차례입니다'
    : '내 차례입니다'
}

function useGesture(act: (action: Action) => void, enabled: boolean) {
  const start = useRef<{ x: number; y: number; pointer: number } | undefined>(undefined)
  const previous = useRef(0)
  const mouse = useRef(false)
  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    mouse.current = e.pointerType === 'mouse'
    if (!e.isPrimary || e.button !== 0 || !enabled) return
    e.currentTarget.setPointerCapture(e.pointerId)
    start.current = { x: e.clientX, y: e.clientY, pointer: e.pointerId }
  }
  function onPointerUp(e: PointerEvent<HTMLDivElement>) {
    const origin = start.current
    if (!origin || origin.pointer !== e.pointerId) return
    start.current = undefined
    if (!enabled) return
    const dx = Math.abs(e.clientX - origin.x),
      dy = Math.abs(e.clientY - origin.y)
    if (dx > 48 && dx > dy * 2) {
      previous.current = 0
      act({ type: 'stand' })
    } else if (e.pointerType !== 'mouse' && dx < 12 && dy < 12) {
      const now = Date.now()
      if (now - previous.current < 360) {
        previous.current = 0
        act({ type: 'hit' })
      } else previous.current = now
    }
  }
  return {
    onPointerDown,
    onPointerUp,
    onDoubleClick: () => {
      if (enabled && mouse.current) act({ type: 'hit' })
    },
    onPointerCancel: () => {
      start.current = undefined
    },
  }
}

function HandArea({ game, seat, profiles, act, disabled, watching }: BlackjackTableProps) {
  const player = game.players[seat]
  const gestures = useGesture(act, !disabled && game.turn === seat)
  const target = score(game.dealer)
  const dealerNote = target > 21 ? '버스트' : target === 21 && game.dealer.length === 2 ? '블랙잭' : ''
  const complete = game.phase === 'result'
  const won = complete && player.net > 0
  return (
    <>
      <div className="bj-dealer">
        <strong>
          딜러 <b>{target}</b>
          {dealerNote}
        </strong>
        <Cards cards={game.dealer} />
      </div>
      {game.players.length === 1 && (
        <div className="bj-pot" key={committed(player)}>
          <Chips pot={committed(player)} />
          <span>베팅</span>
          <strong>{committed(player).toLocaleString()}</strong>
        </div>
      )}
      <div
        role="status"
        className={'bj-status' + (complete ? ' bj-settled' : '') + (won ? ' bj-win' : '')}
      >
        <i />
        {watching && game.turn === seat
          ? profiles[seat].name + '의 차례입니다'
          : status(game, seat, profiles[game.turn]?.name ?? '친구')}
        <i />
      </div>
      <div className={'bj-hands' + (player.hands.length === 2 ? ' bj-split' : '')} {...gestures}>
        {player.hands.map((hand, i) => {
          const total = score(hand.cards)
          const current = game.turn === seat && game.hand === i
          const natural = player.hands.length === 1 && hand.cards.length === 2 && total === 21
          const note = natural && !complete ? '블랙잭' : describeHand(hand)
          return (
            <div key={i} className={'bj-hand' + (current ? ' bj-current' : '')}>
              <Cards cards={hand.cards} />
              <span className="bj-score">
                <b>{total}</b>
                {note && <strong>{note}</strong>}
                <span className="bj-stake">
                  <Chip />
                  {hand.bet.toLocaleString()}
                </span>
              </span>
            </div>
          )
        })}
      </div>
    </>
  )
}

function Controls({
  props,
  amount,
  select,
}: {
  props: BlackjackTableProps
  amount: number
  select: (n: number) => void
}) {
  const { game, seat, act, next, disabled, open } = props
  const moves = legal(game, seat)
  const waiting = game.players.filter((p) => p.bet === 0).length
  const actions = [
    { type: 'hit', label: '히트', icon: Plus, style: 'raise' },
    { type: 'stand', label: '스탠드', icon: HandIcon, style: 'check' },
    { type: 'double', label: '더블', icon: Layers2, style: 'bj-double' },
    { type: 'split', label: '스플릿', icon: Split, style: 'bj-double' },
  ] as const
  return (
    <footer className="bj-footer">
      <div className="controls">
        <button className="util" aria-label="리액션" onClick={() => open('emote')}>
          <Smile />
        </button>
        {game.phase === 'result' ? (
          <button className="action raise next" disabled={disabled} onClick={next}>
            {isOver(game) ? '경기 결산' : '다음 라운드'}
            <ChevronRight />
          </button>
        ) : game.phase === 'betting' ? (
          moves.bet ? (
            <div className="moves bj-bets">
              <Presets
                player={game.players[seat]}
                disabled={disabled}
                amount={amount}
                select={select}
              />
              <button
                className="action raise"
                disabled={disabled}
                onClick={() => act({ type: 'bet', amount })}
              >
                베팅 {amount.toLocaleString()}
                <ChevronRight />
              </button>
            </div>
          ) : (
            <div className="bj-waiting" role="status">
              {waiting}명의 베팅을 기다리고 있어요
            </div>
          )
        ) : (
          <div className="moves bj-play">
            {actions.map(({ type, label, icon: Icon, style }) => (
              <button
                key={type}
                className={'action ' + style}
                disabled={disabled || !moves[type]}
                onClick={() => act({ type })}
              >
                <Icon />
                {label}
              </button>
            ))}
          </div>
        )}
        <button className="util" aria-label="라운드 기록" onClick={() => open('history')}>
          <History />
        </button>
      </div>
    </footer>
  )
}

function Round(props: BlackjackTableProps) {
  const { game, seat, disabled } = props
  const player = game.players[seat]
  const [stake, select] = useState(Math.min(MIN_BET, player.stack))
  const amount = player.bet || stake
  const betting = game.phase === 'betting'
  const multi = game.players.length > 1
  return (
    <>
      <section
        className={'table bj-table' + (multi ? ' bj-multi' : betting ? '' : ' bj-solo')}
        aria-label="블랙잭 테이블"
      >
        <div className="rail">
          <div className="inlay" />
        </div>
        {!multi && (
          <div className="suits" aria-hidden>
            <span>♠</span>
            <span>♥</span>
            <span>♦</span>
            <span>♣</span>
          </div>
        )}
        <div className="bj-stage">
          <div className="round">
            <i />
            ROUND {String(game.round).padStart(2, '0')}
            <i />
          </div>
          {betting ? <Wager {...{ player, disabled, amount, select }} /> : <HandArea {...props} />}
          <Seats {...props} />
        </div>
      </section>
      {props.watching ? (
        <footer className="bj-footer">
          <div className="controls">{props.profiles[seat].name} 시점으로 관전 중</div>
        </footer>
      ) : (
        <Controls {...{ props, amount, select }} />
      )}
    </>
  )
}

export function BlackjackTable(props: BlackjackTableProps) {
  return <Round key={props.game.round + '-' + (props.game.phase === 'betting')} {...props} />
}
