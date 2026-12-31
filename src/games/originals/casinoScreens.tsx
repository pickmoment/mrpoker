import { useState } from 'react'
import { ArrowDown, ArrowRight, ArrowUp, Equal, Flame } from 'lucide-react'
import { arrows, compare, highlow, target, type Direction } from './highlow'
import { baccarat, sideNames, total, type Side } from './baccarat'
import { Amount, Peers, Row, Table, useCue, type Props } from './common'
import { cardText } from './shared'

export function HighLowScreen(props: Props<typeof highlow>) {
  return <Forecast key={props.view.round} {...props} />
}
function Forecast({ view: v, seat, profiles, send, disabled }: Props<typeof highlow>) {
  const [boost, setBoost] = useState(false)
  const last = v.trail.at(-1)!
  const active = seat >= 0 && !v.submitted[seat]
  const mine = v.picks[seat]
  const answer = v.reveal ? compare(last, v.reveal) : null
  useCue(v.reveal?.rank, 'flip')
  function decide(direction: Direction) {
    send({ type: 'guess', direction, boost: direction !== 'equal' && boost })
  }
  const peers = (
    <Peers
      profiles={profiles}
      seat={seat}
      submitted={!answer ? v.submitted : undefined}
      details={v.score.map((score, i) => (
        <>
          {score}점{' '}
          {answer
            ? arrows[v.picks[i]!.direction] + (v.delta[i] > 0 ? ' +' : ' ') + v.delta[i]
            : v.streaks[i]
              ? '· ' + v.streaks[i] + '연속'
              : ''}
        </>
      ))}
    />
  )
  return (
    <Table
      title="HIGH / LOW"
      players={peers}
      buttons={
        active && (
          <>
            <button disabled={disabled} className="orig-blue" onClick={() => decide('low')}>
              <ArrowDown />
              로우
            </button>
            <button disabled={disabled} onClick={() => decide('equal')}>
              <Equal />
              같음
            </button>
            <button disabled={disabled} className="orig-red" onClick={() => decide('high')}>
              <ArrowUp />
              하이
            </button>
          </>
        )
      }
    >
      <div className="orig-status">
        {answer
          ? arrows[answer] + '!'
          : mine
            ? arrows[mine.direction] + ' 선택 완료'
            : seat === -1
              ? '예측 진행 중'
              : '다음 카드가 더 높을까요?'}
      </div>
      <div className="orig-pair">
        <Row cards={[last]} />
        <ArrowRight size={32} />
        <Row cards={v.reveal ? [v.reveal] : []} slots={1} faceDown />
      </div>
      <div className="orig-note">A가 가장 낮고 K가 가장 높아요 · 목표 {target}점</div>
      {v.trail.length > 1 && (
        <div className="orig-trail">
          {v.trail.map((c, i) => (
            <span key={i}>{cardText(c)}</span>
          ))}
        </div>
      )}
      {active &&
        (v.score[seat] > 0 ? (
          <button
            className="orig-boost"
            aria-pressed={boost}
            disabled={disabled}
            onClick={() => setBoost(!boost)}
          >
            <Flame size={18} /> 승부수 · 적중 +2 / 실패 −1
          </button>
        ) : (
          <span className="orig-note">1점부터 승부수 가능 · 같은 숫자 적중 +5</span>
        ))}
      {answer && seat >= 0 && (
        <strong className="orig-call">
          {v.delta[seat] > 0 ? '+' : ''}
          {v.delta[seat]}점 · {v.streaks[seat]}연속 적중
        </strong>
      )}
    </Table>
  )
}

export function BaccaratScreen(props: Props<typeof baccarat>) {
  return <Betting key={props.view.round} {...props} />
}
function Betting({ view: v, seat, profiles, disabled, send }: Props<typeof baccarat>) {
  const [side, choose] = useState<Side>('player')
  const stack = v.chips[seat] || 0
  const min = Math.min(v.unit, stack)
  const [amount, change] = useState(min)
  const active = seat >= 0 && !v.submitted[seat]
  const bet = v.bets[seat]
  const count = v.player.length + v.banker.length
  useCue(count || undefined, 'deal')
  const wager = side === 'tie' ? 8 : side === 'player' ? 1 : 0.95
  const sides = ['player', 'tie', 'banker'] as const
  const peers = (
    <Peers
      profiles={profiles}
      seat={seat}
      submitted={v.dealing || v.result ? undefined : v.submitted}
      details={v.chips.map((n, i) =>
        v.result
          ? n + ' (' + (v.delta[i] > 0 ? '+' : '') + v.delta[i] + ')'
          : v.dealing
            ? sideNames[v.bets[i]!.side] + ' ' + v.bets[i]!.amount
            : n + '칩',
      )}
    />
  )
  return (
    <Table
      title="BACCARAT"
      players={peers}
      buttons={
        active && (
          <button
            disabled={disabled}
            className="orig-gold"
            onClick={() => send({ type: 'bet', amount, side })}
          >
            {sideNames[side]}에 {amount.toLocaleString()}칩 베팅
          </button>
        )
      }
    >
      <div className="orig-baccarat">
        {(['player', 'banker'] as const).map((team) => (
          <div className={'orig-' + team + (v.result === team ? ' orig-wins' : '')} key={team}>
            <b>
              {sideNames[team]} {v[team].length ? total(v[team]) : '–'}
            </b>
            <Row cards={v[team]} slots={2} faceDown />
          </div>
        ))}
      </div>
      {active ? (
        <>
          <div className="orig-sides">
            {sides.map((name, i) => (
              <button
                className={'orig-' + name}
                key={name}
                aria-pressed={name === side}
                onClick={() => choose(name)}
                disabled={disabled}
              >
                {sideNames[name]}
                <b>{['1 : 1', '8 : 1', '0.95 : 1'][i]}</b>
              </button>
            ))}
          </div>
          <Amount min={min} max={stack} step={v.unit} amount={amount} change={change} label="베팅" />
          <span className="orig-note">적중 시 순이익 +{Math.floor(amount * wager)}칩</span>
        </>
      ) : (
        <>
          <div className="orig-call">
            {v.result
              ? sideNames[v.result] + (v.result === 'tie' ? '!' : ' 승리')
              : v.dealing
                ? '딜링 중'
                : '베팅 대기 중'}
          </div>
          {bet && (
            <div className="orig-status">
              {sideNames[bet.side]} · {bet.amount}칩{' '}
              {v.result &&
                (v.delta[seat] === 0 ? '반환' : (v.delta[seat] > 0 ? ' +' : ' ') + v.delta[seat])}
            </div>
          )}
        </>
      )}
      {!!v.road.length && (
        <div className="orig-trail">
          {v.road.map((x, i) => (
            <span key={i} title={sideNames[x]} className={'orig-' + x}>
              {x[0].toUpperCase()}
            </span>
          ))}
        </div>
      )}
    </Table>
  )
}
