import { useState } from 'react'
import { Castle, Church, Crown, EyeOff, Landmark, ShieldPlus, Swords, Trees } from 'lucide-react'
import { SUITS } from '../../blackjack/engine/types'
import { Table, Peers, Row, type Props } from '../../originals/common'
import { PlayPiles } from '../PlayPiles'
import { cardText, type Card } from '../../originals/shared'
import { engine, effect, handSize, names, placement, rounds, symbols } from './engine'

type Game = Props<typeof engine>
const crests = { S: Castle, H: Church, D: Landmark, C: Trees }
const signed = (n: number) => (n > 0 ? '+' : '') + n

export function Screen(props: Game) {
  return (
    <div className="km">
      <Court key={props.view.round + '-' + props.view.hand.length} {...props} />
    </div>
  )
}

function Court({ view: v, seat, profiles, disabled, send }: Game) {
  const [index, choose] = useState(v.hand.length === 1 ? 0 : -1)
  const [target, aim] = useState<Card['suit']>()
  const card = v.hand[index]
  const done = v.turn < 0
  const active = !done && v.turn === seat && !disabled
  const loyalty = v.loyal[seat]
  const used = v.plots.some((p) => p.actor === seat)
  const support = card && card.suit === target
  const turn = Math.floor(v.played / profiles.length) + 1
  const preview = target && card ? effect(card, target) : 0
  const title = 'KINGMAKER · ' + v.round + '/' + rounds
  const ready = active && !!target && !!card
  const last =
    v.lastActor >= 0 ? profiles[v.lastActor].name + ' · ' + v.label : '왕국의 세력을 겨룹니다'

  function hint() {
    if (!active) return last
    if (!card) return target ? names[target] + '에 쓸 카드를 고르세요' : '손패 한 장과 왕국을 고르세요'
    if (!target) return '같은 무늬는 지원, 다른 무늬는 공격해요'
    const power = v.power[target]
    const change = names[target] + ' 세력 ' + power + ' → ' + (power + preview)
    if (target === loyalty?.suit && !support) return change + ' · 내 왕국을 공격해요!'
    return change + (used ? '' : ' · 공작은 판 끝에 반영')
  }

  return (
    <Table
      title={title}
      players={
        <Peers
          profiles={profiles}
          seat={seat}
          actor={v.lastActor}
          details={v.scores.map((n, i) => (
            <>
              {done && cardText(v.loyal[i]!) + ' +' + v.gains[i] + ' · '}
              {n}점{v.turn === i && <b className="km-turn">차례</b>}
            </>
          ))}
        />
      }
      buttons={
        !done &&
        seat >= 0 && (
          <>
            <button
              className="orig-gold"
              disabled={!ready}
              onClick={() => target && send({ type: 'play', target, index })}
            >
              {ready ? support ? <ShieldPlus /> : <Swords /> : null}
              {ready ? (support ? '지원 ' : '공격 ') + signed(preview) : '공개 행동'}
            </button>
            <button
              disabled={!ready || used}
              onClick={() => target && send({ type: 'plot', target, index })}
            >
              <EyeOff /> {used ? '공작 사용 완료' : '비밀 공작'}
            </button>
          </>
        )
      }
    >
      {done ? (
        <strong className="orig-call">충성 카드와 비밀 공작 공개</strong>
      ) : (
        <div className="km-info">
          {loyalty && (
            <b>
              <EyeOff size={15} /> 내 왕국 {cardText(loyalty)} {names[loyalty.suit]}
            </b>
          )}
          <span>
            {turn}/{handSize}턴 · {v.turn === seat ? '내' : profiles[v.turn].name} 차례
          </span>
        </div>
      )}
      <div className="km-floor">
        <div className="km-realms">
          {SUITS.map((suit) => {
            const Crest = crests[suit]
            const rank = placement(v.power, suit)
            const plots = v.plots.filter((p) => p.target === suit)
            const swing = done ? plots.reduce((sum, p) => sum + effect(p.card!, suit), 0) : 0
            const delta = active && card ? effect(card, suit) : 0
            return (
              <button
                key={suit}
                className="km-realm"
                data-suit={suit}
                disabled={!active}
                aria-pressed={target === suit}
                onClick={() => aim(suit)}
              >
                <Crest className="km-crest" aria-hidden />
                <span>
                  {symbols[suit]} {names[suit]}
                </span>
                <strong key={v.power[suit]}>{v.power[suit]}</strong>
                {delta ? (
                  <small data-support={delta > 0}>
                    {delta > 0 ? '지원 ' : '공격 '}
                    {signed(delta)}
                  </small>
                ) : (
                  <small>
                    {rank === 1 && (v.played > 0 || done) && <Crown size={14} />}
                    {rank}위
                    {!!plots.length && !done && (
                      <>
                        <EyeOff size={13} />
                        {plots.length}
                      </>
                    )}
                  </small>
                )}
                {done && !!v.plots.length && (
                  <span className="km-swing">
                    {plots.length ? '공작 ' + signed(swing) : '공작 없음'}
                  </span>
                )}
              </button>
            )
          })}
        </div>
        <PlayPiles game="kingmaker" names={names} profiles={profiles} seat={seat} plays={v.plays} />
      </div>
      {v.plots.some((p) => p.card) && (
        <div className="km-plots">
          {v.plots
            .filter((p) => p.card)
            .map((p) => (
              <span key={p.actor}>
                <EyeOff size={13} />
                <b>{p.actor === seat ? '나' : profiles[p.actor].name}</b>
                {symbols[p.target]}
                {p.card && ' ' + cardText(p.card) + ' (' + signed(effect(p.card, p.target)) + ')'}
              </span>
            ))}
        </div>
      )}
      {done ? (
        <div className="orig-note">마지막 행동 · {last}</div>
      ) : (
        <>
          <div className="km-prompt" aria-live="polite">
            {hint()}
          </div>
          {seat >= 0 && <Row cards={v.hand} selected={[index]} pick={active ? choose : undefined} />}
        </>
      )}
    </Table>
  )
}

export function Help() {
  return (
    <div className="rules">
      <b>내 왕국을 1위로 만드세요</b>
      <p>
        ♠ 제국, ♥ 성국, ♦ 공화국, ♣ 연방이 세력 0에서 출발합니다. 매 판 네 무늬의 A와 2 중 한 장을
        비밀리에 받아요. 그 무늬가 내 왕국입니다. 같은 편은 최대 두 명이고 지지자가 없는 왕국도 있어요.
      </p>
      <b>손패 한 장과 왕국을 고르세요</b>
      <p>
        각자 5장을 받아 차례로 한 장씩 씁니다. 무늬가 같으면 숫자만큼 지원하고, 다르면 그만큼
        공격합니다. J는 11, Q는 12, K는 13입니다. 세력은 0 아래로도 내려갑니다.
      </p>
      <b>한 판에 한 번, 비밀 공작</b>
      <p>
        왕국 아래에는 그곳에 사용한 패가 쌓입니다. 금색 테두리는 직전 행동입니다. 패를 누르면 이번 판의
        지원과 공격, 공작을 모두 볼 수 있어요.
      </p>
      <p>
        공개 행동 대신 카드를 뒤집어 놓을 수 있어요. 누가 어느 왕국에 공작을 걸었는지만 보입니다. 모두
        다섯 장을 쓰면 공작을 동시에 뒤집고 세력에 반영해요. 예를 들어 성국의 ♥K는 +13, ♣K는 −13입니다.
      </p>
      <p>
        친구 대전에서는 상단 리액션으로 지원이나 공격을 제안할 수 있어요. 약속은 지키지 않아도 됩니다.
      </p>
      <b>세 판의 승점을 합산합니다</b>
      <p>
        내 왕국이 1위면 5점, 2위는 3점, 3위는 1점, 4위는 0점입니다. 공동 1위가 둘이면 다음은 3위예요. 매
        판 선이 한 자리씩 이동하고 충성 카드를 다시 받습니다. 누적 동점은 공동 우승입니다.
      </p>
    </div>
  )
}
