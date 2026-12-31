import { useState } from 'react'
import { ChevronRight, Crown } from 'lucide-react'
import { pot } from './showdown'
import type { GameProps } from '../../suite/types'
import type { View, Action, Limits } from './model'

type Props = GameProps<View, Action>

function Betting({ view, seat, send, limits }: { limits: Limits } & Props) {
  const { min, max, toCall } = limits
  const [amount, setAmount] = useState(min)
  const allIn = toCall === view.players[seat].stack
  const title = view.price ? '레이즈' : '베팅'
  const preset = (fraction: number) =>
    setAmount(
      Math.min(max, Math.max(min, view.price + Math.round((pot(view.players) + toCall) * fraction))),
    )
  return (
    <>
      {max > min && (
        <div className="pk-range">
          <button onClick={() => setAmount(min)}>최소</button>
          <button onClick={() => preset(0.5)}>½ 팟</button>
          <button onClick={() => preset(1)}>팟</button>
          <input
            type="range"
            min={min}
            max={max}
            value={amount}
            onChange={(e) => setAmount(Number(e.target.value))}
            aria-label={title + ' 금액'}
          />
          <button onClick={() => setAmount(max)}>올인</button>
        </div>
      )}
      <div className="pk-buttons">
        <button className="pk-fold" onClick={() => send({ type: 'fold' })}>
          폴드
        </button>
        <button className="pk-check" onClick={() => send({ type: toCall ? 'call' : 'check' })}>
          {toCall ? (allIn ? '올인 콜 ' : '콜 ') + toCall : '체크'}
        </button>
        {max > 0 && (
          <button
            className={amount === max ? 'pk-allin' : 'pk-submit'}
            onClick={() => send({ type: 'raise', to: amount })}
          >
            {amount === max ? '올인' : title} {amount}
          </button>
        )}
      </div>
    </>
  )
}

export function Controls({
  props,
  selected,
  clear,
  peel,
}: {
  props: Props
  selected: number[]
  clear: () => void
  peel?: () => void
}) {
  const { view, seat, profiles, disabled } = props
  const me = view.players[seat]
  const active = seat >= 0 && seat === view.turn && !disabled
  const other =
    view.phase === 'result'
      ? '정산 완료'
      : view.phase === 'runout'
        ? '올인 · 남은 카드 공개'
        : (profiles[view.turn]?.name ?? '상대') + ' 차례'
  const prefix = !me || !me.hand.length ? '관전 중 · ' : me.folded ? '폴드 · ' : ''
  return (
    <div className="pk-controls" data-active={active}>
      {!active ? (
        view.phase === 'result' ? (
          <>
            <strong role="status">
              <Crown />
              {view.players.flatMap((p, i) => (p.win ? [profiles[i].name] : [])).join(' · ')} 승리
            </strong>
            {props.tools && (
              <button className="pk-summary" onClick={props.tools.summary}>
                결산 보기 <ChevronRight />
              </button>
            )}
          </>
        ) : (
          <strong role="status">
            {prefix}
            {other}
          </strong>
        )
      ) : peel ? (
        <div className="pk-buttons">
          <button className="pk-submit" onClick={peel}>
            7구 펼치기
          </button>
        </div>
      ) : view.phase === 'draw' ? (
        <>
          <strong>교환할 카드를 눌러 선택하세요</strong>
          <div className="pk-buttons">
            <button className="pk-fold" disabled={!selected.length} onClick={clear}>
              선택 취소
            </button>
            <button
              className="pk-submit"
              onClick={() => props.send({ type: 'draw', indices: selected })}
            >
              {selected.length ? selected.length + '장 교환' : '스테이'}
            </button>
          </div>
        </>
      ) : view.limits ? (
        <>
          <div className="pk-context">
            <strong>내 차례</strong>
            <span>
              {view.limits.toCall
                ? '콜 후 팟 ' + (pot(view.players) + view.limits.toCall).toLocaleString()
                : '체크 가능'}
            </span>
          </div>
          <Betting {...props} limits={view.limits} key={view.stage + '-' + view.price} />
        </>
      ) : null}
    </div>
  )
}
