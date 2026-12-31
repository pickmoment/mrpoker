import { useEffect, useRef, useState } from 'react'
import { audio } from '../../audio'
import { portraits } from '../../profile/images'
import { Chip, Chips } from '../../table/Chips'
import { Dialog } from '../../ui/Dialog'
import type { GameProps } from '../../suite/types'
import { nameOf, type View, type Action } from './model'
import { denominations, type Card } from './rank'
import { pot, bestHand } from './showdown'
import { Face, Peel } from './Cards'
import { Controls } from './Controls'
import './poker.css'

type Props = GameProps<View, Action>
type Hand = View['players'][number]['hand']

function describe(view: View, hand: Hand) {
  const cards = hand.filter((c): c is Card => !!c)
  if (!cards.length) return
  const rank = bestHand(view, cards)
  const label = rank.category === 0 ? denominations[rank.best[0].rank] + ' 하이' : rank.label
  return { ...rank, label }
}

function Identity({ props, i }: { props: Props; i: number }) {
  const { view, profiles } = props
  const p = view.players[i]
  const profile = profiles[i]
  return (
    <span className={'pk-person' + (view.turn === i || p.win ? ' pk-lit' : '')}>
      <img src={portraits[profile.avatar]} alt="" />
      <span>
        <span>{profile.name}</span>
        <b>
          <Chip />
          {p.stack.toLocaleString()}
        </b>
      </span>
      {p.badge && <small>{p.badge}</small>}
    </span>
  )
}

function status(view: View, i: number) {
  const p = view.players[i]
  if (p.folded) return p.last
  if (p.win) return p.paid + ' 수령'
  if (view.equities.length > 0) return '승률 ' + view.equities[i] + '%'
  if (view.phase === 'result') return describe(view, p.hand)?.label
  if (view.turn === i) return '차례' + (p.street ? ' · ' + p.street : '')
  if (p.last) return p.last
  return p.street ? '베팅 ' + p.street : '대기'
}

function Seats({
  props,
  indices,
  inspect,
}: {
  props: Props
  indices: number[]
  inspect: (index: number) => void
}) {
  const { view, profiles } = props
  return (
    <div className="pk-seats">
      {indices.map((i) => {
        const p = view.players[i]
        return (
          <button
            key={i}
            className={'pk-seat' + (p.folded ? ' pk-folded' : '') + (p.win ? ' pk-win' : '')}
            aria-label={profiles[i].name + ' 패 보기'}
            onClick={() => inspect(i)}
          >
            <Identity props={props} i={i} />
            <span className="pk-hand">
              {p.hand.map((card, j) => (
                <Face key={j + ':' + card?.rank + card?.suit} card={card} />
              ))}
            </span>
            <strong key={p.last} className={'pk-status' + (view.turn === i ? ' pk-lit' : '')}>
              {status(view, i)}
            </strong>
          </button>
        )
      })}
    </div>
  )
}

function Details({ props, index, close }: { props: Props; index: number; close: () => void }) {
  const { view, profiles } = props
  const p = view.players[index]
  const hand = describe(view, p.hand)
  return (
    <Dialog title={profiles[index].name + ' · ' + status(view, index)} close={close}>
      <div className="pk-detail">
        <div className="pk-hand">
          {p.hand.map((c, i) => (
            <Face card={c} key={i} highlight={!!c && hand?.best.includes(c)} />
          ))}
        </div>
        {hand && (
          <strong>
            {p.hand.includes(null) ? '공개 카드 · ' : ''}
            {hand.label}
          </strong>
        )}
        <p>
          보유 칩 {p.stack} · 이번 판 베팅 {p.total}
        </p>
      </div>
    </Dialog>
  )
}

function useSounds(view: View) {
  const last = useRef(view)
  useEffect(() => {
    const prev = last.current
    last.current = view
    if (prev.round !== view.round || view.phase === 'result') return
    if (view.lastActor !== prev.lastActor || view.lastAction !== prev.lastAction) {
      const action = view.lastAction
      if (action === '올인') audio.play('allin')
      else if (action === '체크') audio.play('check')
      else if (action === '폴드') audio.play('fold')
      else if (action.includes('교환')) audio.play('flip')
      else if (action !== '스테이') audio.play('chips')
    }
    if (view.stage !== prev.stage) audio.play(view.phase === 'runout' ? 'heartbeat' : 'deal')
  }, [view])
}

function Table(props: Props) {
  const { view, seat, profiles, disabled } = props
  const [inspect, setInspect] = useState<number | null>(null)
  const [selected, setSelected] = useState<number[]>([])
  const [uncovered, setUncovered] = useState(false)
  const me = view.players[seat]
  const result = view.phase === 'result'
  const peel =
    me && view.mode === 'seven' && me.hand.length === 7 && !result && !uncovered
      ? () => {
          audio.play('flip')
          setUncovered(true)
        }
      : undefined
  const myHand = me ? (peel ? me.hand.slice(0, -1) : me.hand) : []
  const rank = describe(view, myHand)
  const drawing = seat >= 0 && view.turn === seat && !disabled && view.phase === 'draw'
  const others = view.players
    .map((_, i) => (seat + 1 + i) % view.players.length)
    .filter((i) => i !== seat)
  const top = me ? others : others.slice(0, Math.ceil(others.length / 2))
  const total = pot(view.players)
  const low = me && !result && !me.folded && me.stack > 0 && me.stack <= view.stake * 2
  const active = seat >= 0 && view.turn === seat
  const exchange = (i: number) =>
    setSelected((old) => (old.includes(i) ? old.filter((n) => n !== i) : [...old, i]))
  function inspectPot() {
    setInspect(-1)
  }
  useSounds(view)
  return (
    <div className={'pk-shell pk-' + view.mode}>
      <section className="table pk-surface">
        <div className="rail">
          <div className="inlay" />
        </div>
        <div className="pk-layout">
          <Seats props={props} indices={top} inspect={setInspect} />
          <div className="pk-middle">
            <div className="pk-stage">
              <span>R{view.round}</span>
              <b key={view.stage}>{nameOf(view)}</b>
              <span>기본 {view.stake}</span>
            </div>
            <button className="pk-pot" aria-label={'팟 ' + total + ' 내역'} onClick={inspectPot}>
              <Chips pot={total} />
              <span key={total}>{total.toLocaleString()}</span>
              <small>{result ? '정산 보기' : '팟 보기'}</small>
            </button>
            {view.mode === 'holdem' && (
              <div className="pk-hand pk-board">
                {Array.from({ length: 5 }, (_, i) =>
                  view.board[i] ? (
                    <Face
                      key={i}
                      card={view.board[i]}
                      highlight={!me?.folded && rank?.best.includes(view.board[i])}
                    />
                  ) : (
                    <span key={i} className="pk-space" />
                  ),
                )}
              </div>
            )}
            {view.phase === 'runout' && <b className="pk-flare">ALL IN</b>}
          </div>
          {!me ? (
            <Seats props={props} indices={others.slice(top.length)} inspect={setInspect} />
          ) : (
            <div className={'pk-self' + (me.folded ? ' pk-folded' : '') + (me.win ? ' pk-win' : '')}>
              <strong className="pk-rank" key={rank?.label}>
                {peel ? '7구를 끌어 확인하세요' : (rank?.label ?? '탈락 · 관전 중')}
              </strong>
              <div className="pk-hand">
                {me.hand.map((card, i) => {
                  const k = i + ':' + card?.rank + card?.suit
                  if (i === 6 && peel && card) return <Peel key={k} card={card} reveal={peel} />
                  const face = (
                    <Face
                      key={k}
                      card={card}
                      highlight={
                        !drawing &&
                        !!card &&
                        rank?.best.includes(card) &&
                        (view.mode === 'badugi' || myHand.length + view.board.length > 5)
                      }
                    />
                  )
                  if (drawing)
                    return (
                      <button
                        key={k}
                        className="pk-pick"
                        aria-pressed={selected.includes(i)}
                        onClick={() => exchange(i)}
                      >
                        {face}
                      </button>
                    )
                  return face
                })}
              </div>
              <div className="pk-myinfo">
                <Identity props={props} i={seat} />
                <span className="pk-mybet">
                  <strong className={active ? 'pk-lit' : ''}>
                    {active ? '내 차례' : status(view, seat)}
                  </strong>
                  {low ? (
                    <small className="pk-low">칩 부족 주의</small>
                  ) : (
                    <small>{result ? '순수익 ' + (me.paid - me.total) : '총 베팅 ' + me.total}</small>
                  )}
                </span>
              </div>
            </div>
          )}
        </div>
      </section>
      <Controls props={props} selected={selected} clear={() => setSelected([])} peel={peel} />
      {inspect !== null &&
        (inspect >= 0 ? (
          <Details props={props} index={inspect} close={() => setInspect(null)} />
        ) : (
          <Dialog title={'팟 · ' + total.toLocaleString()} close={() => setInspect(null)}>
            <div className="pk-ledger">
              {view.pots.map((p, i) => (
                <strong key={i}>
                  {i ? '사이드 팟 ' + i : '메인 팟'} · {p.amount} →{' '}
                  {p.winners.map((n) => profiles[n].name).join(', ')}
                </strong>
              ))}
              <div>
                <span>플레이어</span>
                <span>총 베팅</span>
                <span>{result ? '수령액' : '현재 베팅'}</span>
              </div>
              {view.players.map((p, i) => (
                <div key={i}>
                  <span>{profiles[i].name}</span>
                  <b>{p.total}</b>
                  <b>{result ? p.paid : p.street}</b>
                </div>
              ))}
              {result && <p>수령액에는 상대가 맞추지 않은 베팅의 반환분도 포함됩니다.</p>}
            </div>
          </Dialog>
        ))}
    </div>
  )
}

export function Screen(props: Props) {
  return (
    <Table
      {...props}
      key={[
        props.view.mode,
        props.seat,
        props.view.round,
        props.view.mode === 'badugi' ? props.view.stage : '',
      ].join('-')}
    />
  )
}
