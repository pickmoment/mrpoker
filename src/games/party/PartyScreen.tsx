import { useState, useEffect, type CSSProperties } from 'react'
import { Bomb, Lightbulb, RotateCcw, RotateCw } from 'lucide-react'
import type { GameProps } from '../../suite/types'
import { portraits } from '../../profile/images'
import { Chips } from '../../table/Chips'
import { CardFace } from '../blackjack/ui/Deck'
import back from '../../art/back.svg'
import { face, JOKER, names, rank, ranks, short, symbols } from './cards'
import { beats, combo, hint } from './bigtwo'
import { playable } from './onecard'
import { adjacent } from './speed'
import { canPass } from './bomb'
import type { Action, View } from './model'
import './party.css'

type Props = GameProps<View, Action>

function CountDown({ deadline }: { deadline: number }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 150)
    return () => window.clearInterval(timer)
  }, [])
  return <b className="pa-timer">{Math.max(0, Math.ceil((deadline - now) / 1000))}초</b>
}

function Seats({ view: v, seat, profiles }: Props) {
  const count = profiles.length
  const home = Math.max(0, seat)
  return (
    <div className="pa-seats">
      {profiles.map((p, i) => {
        const offset = (i - home + count) % count
        const position = !offset
          ? 'home'
          : count < 3
            ? 'top'
            : offset === 1
              ? 'left'
              : offset === count - 1
                ? 'right'
                : 'top'
        const cards = v.sizes[i]
        const active = v.result
          ? v.result.winners.includes(i)
          : v.id === 'speed' || v.turn === i || (v.deadline > 0 && v.declarer === i)
        const info =
          v.id === 'bomb'
            ? v.lives[i]
              ? '♥ ' + v.lives[i] + ' · ' + v.chips[i] + '칩'
              : '탈락'
            : v.id === 'speed'
              ? cards + '장 · 보충 ' + v.stocks[i]
              : v.id === 'onecard' && cards === 1
                ? '원카드!'
                : cards + '장' + (v.accepted.includes(i) ? ' · 믿음' : '')
        return (
          <div
            key={i}
            data-position={position}
            style={{ '--order': offset } as CSSProperties}
            className={'pa-seat' + (active ? ' pa-lit' : '')}
            title={p.name}
          >
            <img alt="" src={portraits[p.avatar]} />
            <div>
              <strong>
                {i + 1}. {seat === i ? '나' : p.name}
              </strong>
              <b key={info}>{info}</b>
            </div>
            {seat !== i && v.id !== 'bomb' && cards > 0 && (
              <span className="pa-fan" aria-hidden="true">
                {Array.from({ length: Math.min(5, cards) }, (_, j) => (
                  <img
                    src={back}
                    alt=""
                    className="card-cover"
                    key={j}
                    style={{ rotate: (j - (Math.min(5, cards) - 1) / 2) * 7 + 'deg' }}
                  />
                ))}
              </span>
            )}
          </div>
        )
      })}
    </div>
  )
}

function Cover() {
  return <img className="card-cover" alt="뒷면" draggable={false} src={back} />
}

function Board({
  view: v,
  chosen,
  target,
  active,
}: {
  view: View
  chosen?: number
  target: (id: number) => void
  active: boolean
}) {
  const bomb = v.id === 'bomb'
  const speed = v.id === 'speed'
  const bluff = v.id === 'bluff'
  const Direction = v.direction === 1 ? RotateCw : RotateCcw
  const pile = v.deadline ? Array<number>(v.declared).fill(-1) : v.table
  return (
    <div className="pa-board">
      {bomb && (
        <div className="pa-prize">
          <Chips pot={v.pot} />
          <strong key={v.pot}>{v.pot}</strong>상금
        </div>
      )}
      {v.id === 'onecard' && (
        <div className="pa-stack">
          <Cover />
          <b>{v.remaining}장</b>
        </div>
      )}
      {bomb && !pile.length && (
        <div className="pa-stack">
          <Cover />
        </div>
      )}
      {!pile.length && !bomb && (
        <div className="pa-empty">
          {bluff ? (
            <>
              <b>{ranks[v.claim]}</b>선언
            </>
          ) : v.first >= 0 ? (
            <>
              <b>{short(v.first)}</b>첫 카드
            </>
          ) : (
            '새 판'
          )}
        </div>
      )}
      {pile.map((id, i) => {
        const valid = active && speed && chosen !== undefined && adjacent(chosen, id)
        return (
          <button
            key={id < 0 ? v.declarer + '-' + i : id}
            className={
              'pa-card pa-deal' + (valid ? ' pa-selected' : '') + (id === JOKER ? ' pa-boom' : '')
            }
            disabled={!valid}
            onClick={() => target(id)}
            style={{ animationDelay: (bluff ? 130 * i : 0) + 'ms' }}
          >
            {id < 0 ? (
              <Cover />
            ) : id === JOKER ? (
              <>
                <Bomb />
                JOKER
              </>
            ) : (
              <CardFace card={face(id)} />
            )}
          </button>
        )
      })}
      {v.id === 'onecard' && (
        <div className="pa-suit">
          <strong className={v.suit % 2 === 0 ? 'pa-red' : ''}>{symbols[v.suit]}</strong>
          <b>
            <Direction size={17} />
            {v.direction === 1 ? '정방향' : '역방향'}
          </b>
        </div>
      )}
      {bomb && (
        <div className={'pa-risk' + (v.remaining <= 3 ? ' pa-risky' : '')}>
          <Bomb />
          <strong>{v.result ? '폭발' : Math.round(100 / v.remaining) + '%'}</strong>
          {v.result ? '조커 등장' : v.remaining + '장 남음'}
        </div>
      )}
    </div>
  )
}

function guidance(v: View, selected: number[], canDraw: boolean, chooseSuit: boolean) {
  switch (v.id) {
    case 'speed':
      return v.stalled
        ? '막혔어요! 중앙을 교체하세요'
        : !v.hand.some((c) => v.table.some((t) => adjacent(c, t)))
          ? '지금은 낼 수 없어요 · 상대가 내면 다시 확인하세요'
          : selected.length
            ? '어느 쪽에 놓을까요?'
            : '숫자가 하나 차이 나는 카드를 누르세요'
    case 'bluff':
      return v.deadline ? '선언을 믿을까요?' : ranks[v.claim] + ' 선언 · 1~4장 선택'
    case 'onecard':
      return chooseSuit
        ? '다음 무늬를 골라주세요'
        : v.penalty
          ? 'A · 2로 반격하거나 ' + v.penalty + '장 받기'
          : canDraw
            ? '낼 수 있는 카드가 없어요'
            : '같은 무늬 · 같은 숫자 · 7'
    case 'bigtwo':
      return v.first >= 0
        ? short(v.first) + ' 포함 필수'
        : v.table.length
          ? v.table.length + '장으로 이기거나 패스'
          : '1 · 2 · 3 · 5장 선택'
    case 'bomb':
      return '조커를 피하세요'
  }
}

export function PartyScreen(props: Props) {
  const { view: v, seat, disabled, send, profiles } = props
  const [pick, setPick] = useState<{ step: number; cards: number[] }>({ step: -1, cards: [] })
  const select = (cards: number[]) => setPick({ step: v.step, cards })
  const chosen = pick.step === v.step ? pick.cards : []
  const [card] = chosen
  const speed = v.id === 'speed',
    big = v.id === 'bigtwo',
    one = v.id === 'onecard',
    bomb = v.id === 'bomb'
  const deciding = !!v.deadline
  const spectator = seat < 0
  const acting =
    !spectator &&
    !v.result &&
    (speed || v.turn === seat || (deciding && seat !== v.declarer && !v.accepted.includes(seat)))
  const active = acting && !disabled
  const chooseSuit = one && rank(card) === '7'
  const canDraw = one && (v.penalty > 0 || !v.hand.some((c) => playable(v, c)))
  const limit = one || speed ? 1 : big ? 5 : 4
  const submit = (action: Action) => {
    if (!active) return
    select([])
    send(action)
  }
  function legal(id: number) {
    if (one) return playable(v, id)
    if (speed) return v.table.some((t) => adjacent(id, t))
    return !deciding && (chosen.length < limit || chosen.includes(id))
  }
  function toggle(id: number) {
    if (chosen.includes(id)) return select(chosen.filter((c) => c !== id))
    if (speed) {
      const targets = v.table.filter((t) => adjacent(id, t))
      if (targets.length === 1) return submit({ type: 'play', cards: [id], target: targets[0] })
    }
    select(limit === 1 ? [id] : [...chosen, id])
  }
  const name = (i: number) => profiles[i]?.name ?? ''
  const headline = v.result
    ? v.result.winners.map(name).join(' · ') + ' 승리'
    : deciding
      ? name(v.declarer) + '의 선언'
      : speed
        ? '동시 플레이'
        : (v.turn === seat ? '내' : name(v.turn)) + ' 차례'
  const recommended = big && acting ? hint(v.hand, v.table, v.first) : []
  const lines =
    big && !recommended.length
      ? '더 강한 패가 없어요 · 패스하세요'
      : guidance(v, chosen, canDraw, chooseSuit)
  const waiting = deciding ? '다른 사람의 선택을 기다리는 중' : '다음 차례를 기다리는 중'
  const count = chosen.length
  return (
    <section className={'table pa-table pa-' + v.id}>
      <div className="rail">
        <div className="inlay" />
      </div>
      <div className="pa-layout">
        <Seats {...props} />
        <div className="pa-stage">
          <strong className="pa-head">
            {headline}
            {deciding && <CountDown deadline={v.deadline} />}
          </strong>
          <Board
            view={v}
            chosen={card}
            active={active}
            target={(target) => submit({ type: 'play', cards: [card], target })}
          />
          <div className="pa-label" role="status">
            <span key={v.label}>{v.label}</span>
            {v.id === 'bluff' && <b>중앙 {v.pile}장</b>}
          </div>
        </div>
        {!spectator && !bomb && v.hand.length > 0 && (
          <div className="pa-scroll">
            <div className="pa-hand" style={{ '--n': Math.max(1, v.hand.length - 1) } as CSSProperties}>
              {v.hand.map((c) => (
                <button
                  key={c}
                  disabled={!active || !legal(c)}
                  aria-pressed={chosen.includes(c)}
                  onClick={() => toggle(c)}
                  className={
                    'pa-card' +
                    (chosen.includes(c) ? ' pa-selected' : '') +
                    (acting && !legal(c) ? ' pa-dim' : '')
                  }
                >
                  <CardFace card={face(c)} />
                </button>
              ))}
            </div>
          </div>
        )}
        {!v.result && !spectator && (
          <div className="pa-bar">
            <div className="pa-prompt">
              {acting ? lines : bomb && !v.lives[seat] ? '탈락 · 관전 중' : waiting}
            </div>
            {acting && (
              <div className="pa-actions">
                {one &&
                  (chooseSuit ? (
                    symbols.map((symbol, suit) => (
                      <button
                        key={symbol}
                        disabled={!active}
                        aria-label={names[suit]}
                        className={'action check' + (suit % 2 === 0 ? ' pa-red' : '')}
                        onClick={() => submit({ type: 'play', cards: chosen, suit })}
                      >
                        {symbol} {names[suit]}
                      </button>
                    ))
                  ) : (
                    <>
                      <button
                        className="action check"
                        disabled={!active || !canDraw}
                        onClick={() => submit({ type: 'draw' })}
                      >
                        {v.remaining + v.pile
                          ? Math.min(v.penalty || 1, v.remaining + v.pile) + '장 받기'
                          : '패스'}
                      </button>
                      <button
                        className="action raise"
                        disabled={!active || !count}
                        onClick={() => submit({ type: 'play', cards: chosen })}
                      >
                        카드 내기
                      </button>
                    </>
                  ))}
                {big && (
                  <>
                    <button
                      className="action check"
                      disabled={!active || !v.table.length}
                      onClick={() => submit({ type: 'pass' })}
                    >
                      패스
                    </button>
                    <button
                      className="action check"
                      disabled={!active || !recommended.length}
                      onClick={() => select(recommended)}
                    >
                      <Lightbulb />
                      추천
                    </button>
                    <button
                      className="action raise"
                      disabled={!active || !beats(chosen, v.table, v.first)}
                      onClick={() => submit({ type: 'play', cards: chosen })}
                    >
                      {combo(chosen)?.kind ?? '카드'} 내기
                    </button>
                  </>
                )}
                {bomb && (
                  <>
                    <button
                      className="action check"
                      disabled={!active || !canPass(v.lives, v.chips[seat], v.passes, v.rules.stake)}
                      onClick={() => submit({ type: 'pass' })}
                    >
                      패스 −{v.rules.stake}
                    </button>
                    <button
                      className="action raise"
                      disabled={!active}
                      onClick={() => submit({ type: 'draw' })}
                    >
                      <Bomb />한 장 뽑기
                    </button>
                  </>
                )}
                {v.id === 'bluff' &&
                  (deciding ? (
                    <>
                      <button
                        className="action check"
                        disabled={!active}
                        onClick={() => submit({ type: 'accept', deadline: v.deadline })}
                      >
                        믿기
                      </button>
                      <button
                        className="action fold"
                        disabled={!active}
                        onClick={() => submit({ type: 'challenge', deadline: v.deadline })}
                      >
                        뻥!
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        className="action check"
                        disabled={!active || !count}
                        onClick={() => select([])}
                      >
                        선택 해제
                      </button>
                      <button
                        className="action raise"
                        disabled={!active || !count}
                        onClick={() => submit({ type: 'play', cards: chosen })}
                      >
                        {ranks[v.claim]} {count ? count + '장 ' : ''}선언
                      </button>
                    </>
                  ))}
                {speed && v.stalled && (
                  <button
                    className="action raise"
                    disabled={!active}
                    onClick={() => submit({ type: 'flip' })}
                  >
                    교체
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
