import { Minus, Plus } from 'lucide-react'
import { Chips } from '../../../table/Chips'
import { MIN_BET, type Player } from '../engine'
import { CardFace } from './Deck'

interface Props {
  player: Player
  disabled: boolean
  amount: number
  select: (n: number) => void
}

export function Wager({ player, disabled, amount, select }: Props) {
  const confirmed = !!player.bet
  const decrement = Math.ceil(amount / MIN_BET) * MIN_BET - MIN_BET
  return (
    <>
      <div className="bj-emblem" aria-hidden="true">
        <div className="bj-fan">
          <CardFace card={{ rank: 1, suit: 'S' }} />
          <CardFace card={{ rank: 13, suit: 'H' }} />
        </div>
        <div className="bj-ribbon">
          <i />
          <span>BLACKJACK</span>
          <i />
        </div>
        <span className="bj-pays">PAYS 3 TO 2</span>
      </div>
      <div className="bj-wager">
        {!confirmed && (
          <button
            className="bj-step"
            aria-label="베팅 금액 줄이기"
            disabled={disabled || decrement <= 0}
            onClick={() => select(decrement)}
          >
            <Minus />
          </button>
        )}
        <div className="bj-wager-value">
          <div key={amount}>
            <Chips pot={amount} />
          </div>
          <span>
            {confirmed ? '베팅 완료' : amount === player.stack ? '올인' : '베팅 금액'}
            <strong aria-live="polite">{amount.toLocaleString()}</strong>
          </span>
        </div>
        {!confirmed && (
          <button
            className="bj-step"
            aria-label="베팅 금액 늘리기"
            disabled={disabled || amount >= player.stack}
            onClick={() => select(Math.min(player.stack, amount + MIN_BET))}
          >
            <Plus />
          </button>
        )}
      </div>
    </>
  )
}

export function Presets({ player, disabled, amount, select }: Props) {
  return (
    <div className="bj-presets" role="group" aria-label="베팅 금액 선택">
      {[MIN_BET, 100, 250].map((n) => (
        <button
          key={n}
          disabled={disabled || n >= player.stack}
          aria-pressed={n === amount && n < player.stack}
          onClick={() => select(n)}
        >
          {n}
        </button>
      ))}
      <button
        disabled={disabled}
        aria-pressed={amount === player.stack}
        onClick={() => select(player.stack)}
      >
        올인
      </button>
    </div>
  )
}
