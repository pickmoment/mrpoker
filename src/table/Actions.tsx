import { useState } from 'react'
import { ChevronRight, ChevronsUp, Flag, Hand, History, Minus, Plus, Smile, Coins } from 'lucide-react'
import { legal, type Action, type Game, type Seat, type LegalActions } from '../game'
import { Dialog } from '../ui/Dialog'
import { Chip } from './Chips'

interface Props {
  game: Game
  seat: Seat
  disabled: boolean
  act: (action: Action) => void
  next: () => void
  open: (panel: 'emote' | 'history') => void
}

function Raise({
  limits,
  close,
  submit,
}: {
  limits: LegalActions
  close: () => void
  submit: (n: number) => void
}) {
  const { call, minRaise, maxRaise } = limits
  const [amount, setAmount] = useState(minRaise)
  const adjust = (n: number) => setAmount(Math.min(maxRaise, Math.max(minRaise, n)))
  return (
    <Dialog title="레이즈" close={close}>
      <div className="adjust">
        <button
          className="icon"
          disabled={amount === minRaise}
          aria-label="50 줄이기"
          onClick={() => adjust(amount - 50)}
        >
          <Minus />
        </button>
        <b>
          <Chip />
          {amount.toLocaleString()}
        </b>
        <button
          className="icon"
          disabled={amount === maxRaise}
          aria-label="50 늘리기"
          onClick={() => adjust(amount + 50)}
        >
          <Plus />
        </button>
      </div>
      <input
        type="range"
        aria-label="레이즈 금액"
        min={minRaise}
        max={maxRaise}
        value={amount}
        onChange={(e) => adjust(Number(e.target.value))}
      />
      <div className="presets">
        {[0.25, 0.5, 1].map((p) => (
          <button key={p} onClick={() => adjust(Math.round(maxRaise * p))}>
            {p === 1 ? '올인' : p * 100 + '%'}
          </button>
        ))}
      </div>
      {call > 0 && (
        <small>
          콜 {call} + 레이즈 {amount}
        </small>
      )}
      <button className="primary" onClick={() => submit(amount)}>
        {amount === maxRaise ? '올인' : '레이즈'} {(amount + call).toLocaleString()}
      </button>
    </Dialog>
  )
}

export function Actions({ game, seat, disabled, act, next, open }: Props) {
  const [raise, setRaise] = useState(false)
  const limits = legal(game, seat)
  return (
    <footer>
      <div className="controls">
        <button className="util" aria-label="리액션" onClick={() => open('emote')}>
          <Smile />
        </button>
        {game.phase === 'result' ? (
          <button className="action raise next" onClick={next} disabled={disabled}>
            {game.stacks.includes(0) ? '경기 결산' : '다음 라운드'}
            <ChevronRight />
          </button>
        ) : (
          <div className="moves">
            <button
              disabled={disabled || !limits.fold}
              className="action fold"
              onClick={() => act({ type: 'fold' })}
            >
              <Flag />
              폴드
            </button>
            <button
              disabled={disabled || (!limits.check && !limits.call)}
              className="action check"
              onClick={() => act({ type: limits.call ? 'call' : 'check' })}
            >
              {limits.call ? (
                <>
                  <Coins />콜 {limits.call}
                </>
              ) : (
                <>
                  <Hand />
                  체크
                </>
              )}
            </button>
            <button
              disabled={disabled || !limits.maxRaise}
              className="action raise"
              onClick={() => setRaise(true)}
            >
              <ChevronsUp />
              레이즈
            </button>
          </div>
        )}
        <button className="util" aria-label="라운드 기록" onClick={() => open('history')}>
          <History />
        </button>
      </div>
      {raise && !!limits.maxRaise && !disabled && (
        <Raise
          limits={limits}
          close={() => setRaise(false)}
          submit={(amount) => {
            setRaise(false)
            act({ type: 'raise', amount })
          }}
        />
      )}
    </footer>
  )
}
