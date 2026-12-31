import { useState } from 'react'
import { LockKeyhole } from 'lucide-react'
import { Dialog } from '../../../ui/Dialog'
import { PlayPiles } from '../PlayPiles'
import { SUITS } from '../../blackjack/engine/types'
import { Peers, Row, Table, type Props } from '../../originals/common'
import { cardText } from '../../originals/shared'
import { type engine, type View, limitPrice, names, owned, power, value } from './engine'

type Game = Props<typeof engine>
const signed = (n: number) => (n > 0 ? '+' : '') + n
const symbols = (cards: View['hand']) => cards.map((c) => names[c.suit][0]).join('')

function Board({ v, seat, selected }: { v: View; seat: number; selected: number }) {
  const me = v.accounts[seat]
  return (
    <div className="market-board">
      {SUITS.map((suit) => {
        const price = v.prices[suit]
        const trend = price - 5
        const history = v.history.length === 1 ? [5, 5] : v.history.map((p) => p[suit])
        const line = history
          .map((p, i) => (i * 96) / (history.length - 1) + 2 + ',' + (38 - 3 * p))
          .join(' ')
        const amount = me ? owned(me, suit).length : 0
        return (
          <div key={suit} data-picked={v.hand[selected]?.suit === suit} data-trend={Math.sign(trend)}>
            <b>{names[suit]}</b>
            <strong key={price}>
              {price}
              <small>G</small>
            </strong>
            <svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
              <path d="M0 23H100" stroke="#ffffff4a" strokeDasharray="3 4" />
              <polygon points={'2,40 ' + line + ' 98,40'} fill="currentColor" opacity=".1" />
              <polyline
                points={line}
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinejoin="round"
                fill="none"
              />
              <circle cx="98" cy={38 - 3 * price} r="2" fill="currentColor" />
            </svg>
            <span>시초가 대비 {signed(trend)}</span>
            {me && <b className={amount ? 'market-held' : ''}>내 주식 {amount}주</b>}
          </div>
        )
      })}
    </div>
  )
}

function Sell({
  view: v,
  seat,
  send,
  card,
  cancel,
  disabled,
}: Game & { card: number; cancel: () => void }) {
  const me = v.accounts[seat]
  const available = SUITS.filter((s) => owned(me, s).length)
  const [suit, select] = useState(available[0])
  const [count, change] = useState(1)
  const stock = owned(me, suit)
  return (
    <Dialog title="보유 자산 매도" close={cancel}>
      <p>{cardText(v.hand[card])} 한 장을 버리고 팔 종목과 수량을 고르세요. 공개 주식부터 팔립니다.</p>
      <div className="presets market-presets">
        {available.map((s) => (
          <button
            key={s}
            aria-pressed={s === suit}
            onClick={() => {
              select(s)
              change(1)
            }}
          >
            {names[s]}
            <br />
            {owned(me, s).length}주
          </button>
        ))}
      </div>
      <div className="adjust market-quantity">
        <button
          className="icon"
          aria-label="한 주 빼기"
          disabled={count === 1}
          onClick={() => change(count - 1)}
        >
          −
        </button>
        <b>
          {v.prices[suit]}G × {count}주
        </b>
        <button
          className="icon"
          aria-label="한 주 더하기"
          disabled={count === stock.length}
          onClick={() => change(count + 1)}
        >
          +
        </button>
      </div>
      <button
        className="primary"
        disabled={disabled}
        onClick={() => {
          cancel()
          send({ type: 'sell', suit, count, card })
        }}
      >
        {names[suit]} {count}주 매도 · +{v.prices[suit] * count}G
      </button>
    </Dialog>
  )
}
export function Screen(props: Game) {
  const { view: v, seat, send, disabled, profiles } = props
  const me = v.accounts[seat]
  const last = v.round === 6
  const [picked, pick] = useState<{ round: number; index: number }>()
  const [selling, sell] = useState(false)
  const index = last ? 0 : v.turn === seat && picked?.round === v.round ? picked.index : -1
  const card = v.hand[index]
  const active = me && !v.done && (last ? !v.submitted[seat] : seat === v.turn)
  const locked = !active || !card || disabled
  const price = card && v.prices[card.suit]
  const title = v.done ? '거래 마감' : last ? '마감 동시 주문' : '암시장 · ' + v.round + ' / 6'
  function prompt() {
    if (last) {
      if (!me) return '마감 주문을 기다립니다'
      if (active) return '마지막 패로 상승 또는 하락을 고르세요'
      return names[card.suit] + ' ' + signed(v.closing[seat]!) + 'G 주문 확정'
    }
    if (!active) return profiles[v.turn].name + '의 차례'
    if (!card) return '내 차례 · 행동 카드 한 장을 고르세요'
    const shares = owned(me, card.suit).length
    const up = (limitPrice(price + power(card)) - price) * shares
    const down = (limitPrice(price - power(card)) - price) * shares
    return (
      names[card.suit] +
      (shares
        ? ' · 내 자산 ' + signed(up) + 'G / ' + signed(down) + 'G'
        : ' · ' + (price > me.cash ? '매수 자금 부족' : '1주 매수 가능'))
    )
  }
  return (
    <div className="market-table">
      <Table
        title={title}
        players={
          <Peers
            profiles={profiles}
            seat={seat}
            actor={v.lastActor}
            submitted={last && !v.done ? v.submitted : undefined}
            details={v.accounts.map((a, i) =>
              v.done ? (
                '총 ' + value(a, v.prices) + 'G'
              ) : (
                <>
                  {v.turn === i && '▶ '}
                  {a.cash}G {symbols(a.open)}
                </>
              ),
            )}
          />
        }
        buttons={
          me &&
          !v.done && (
            <>
              {!last && (
                <button
                  className="orig-gold"
                  disabled={locked || me.cash < price}
                  onClick={() => send({ type: 'buy', card: index })}
                >
                  매수<small>{card ? price + 'G' : '1주'}</small>
                </button>
              )}
              <button
                className="market-pump"
                disabled={locked}
                onClick={() => send({ type: 'pump', card: index })}
              >
                상승
                <small>
                  {card
                    ? last
                      ? '+' + power(card) + 'G'
                      : '→ ' + limitPrice(price + power(card)) + 'G'
                    : '▲'}
                </small>
              </button>
              <button
                className="orig-red"
                disabled={locked}
                onClick={() => send({ type: 'dump', card: index })}
              >
                하락
                <small>
                  {card
                    ? last
                      ? '−' + power(card) + 'G'
                      : '→ ' + limitPrice(price - power(card)) + 'G'
                    : '▼'}
                </small>
              </button>
              {!last && (
                <button
                  disabled={locked || (!me.open.length && !me.secret.length)}
                  onClick={() => sell(true)}
                >
                  매도<small>종목 선택</small>
                </button>
              )}
            </>
          )
        }
      >
        <div className="market-floor">
          <Board v={v} seat={seat} selected={index} />
          <PlayPiles game="market" names={names} profiles={profiles} seat={seat} plays={v.plays} />
        </div>
        {v.done ? (
          <div className="market-reveal">
            <div>
              <b>참가자</b>
              <b>마감 주문</b>
              <b>보유 자산</b>
              <b>현금</b>
            </div>
            {v.accounts.map((a, i) => (
              <div key={i}>
                <b>{profiles[i].name}</b>
                <span>
                  {cardText(v.revealed[i])} {signed(v.closing[i]!)}
                </span>
                <span>{symbols([...a.open, ...a.secret]) || '—'}</span>
                <span>{a.cash}G</span>
              </div>
            ))}
          </div>
        ) : (
          <>
            {me && (
              <div className="market-balance">
                <span>
                  <LockKeyhole size={13} />
                  비밀 {symbols(me.secret) || '없음'}
                </span>
                <span>현금 {me.cash}G</span>
                <b>총 {value(me, v.prices)}G</b>
              </div>
            )}
            <div className="market-status" aria-live="polite">
              <b>{prompt()}</b>
              <span>
                {last
                  ? '전원 제출 후 같은 종목의 등락을 합산합니다'
                  : (v.lastActor >= 0 ? profiles[v.lastActor].name + ' · ' : '') + v.label}
              </span>
            </div>
            {me && (
              <Row
                cards={v.hand}
                selected={[index]}
                pick={
                  active && !disabled && !last ? (index) => pick({ index, round: v.round }) : undefined
                }
              />
            )}
          </>
        )}
      </Table>
      {selling && active && <Sell {...props} card={index} cancel={() => sell(false)} />}
    </div>
  )
}

export function Help() {
  return (
    <div className="rules">
      <b>6라운드 후 가장 부유한 사람이 승리합니다</b>
      <p>
        현금 15G와 비밀 주식 2주, 행동 카드 6장으로 시작합니다. ♠ 무기, ♥ 식량, ♦ 보석, ♣ 목재는 모두
        5G로 출발합니다. 주가는 1~12G 사이에서 움직입니다.
      </p>
      <b>1~5라운드 · 한 장으로 한 번 거래</b>
      <p>매 라운드 첫 사람이 한 자리씩 바뀝니다. 내 차례에 행동 카드를 한 장 고르세요.</p>
      <p>
        종목 아래에 최근 행동이 쌓입니다. 금색 테두리가 방금 나온 패입니다. 패를 누르면 해당 종목의 전체
        거래를 확인할 수 있어요. 매도는 버린 카드의 무늬와 관계없이 판 종목에 쌓입니다.
      </p>
      <dl>
        <dt>매수</dt>
        <dd>현재가를 내고 카드를 같은 무늬의 공개 주식 1주로 바꿉니다.</dd>
        <dt>상승</dt>
        <dd>카드 무늬의 주가를 올립니다. A~5는 1G, 6~10은 2G, J·Q·K는 3G입니다.</dd>
        <dt>하락</dt>
        <dd>상승과 같은 폭으로 주가를 내립니다. 시세는 모두가 공유합니다.</dd>
        <dt>매도</dt>
        <dd>
          선택한 카드를 버리고 원하는 한 종목을 여러 주까지 팔 수 있습니다. 공개 주식부터 팔며 매매로
          시세가 바뀌지는 않습니다.
        </dd>
      </dl>
      <b>6라운드 · 동시 마감</b>
      <p>
        마지막 한 장으로 상승 또는 하락을 몰래 고르세요. 모두 제출하면 종목별 변동을 합산한 뒤 가격
        한도를 적용합니다. 비밀 주식을 공개하고 현금과 주식 평가액을 합칩니다. 최고액이 같으면 공동
        우승입니다.
      </p>
    </div>
  )
}
