import { useState } from 'react'
import { History, Lightbulb } from 'lucide-react'
import { portraits } from '../../../profile/images'
import { Dialog } from '../../../ui/Dialog'
import type { GameProps } from '../../../suite/types'
import { CardFace } from '../../blackjack/ui/Deck'
import type { View } from './engine'
import { points, recommend, type Action } from './guide'
import {
  after,
  canCall,
  callName,
  contract,
  controller,
  face,
  info,
  legalCards,
  level,
  partner,
  rank,
  revealed,
  short,
  suit,
  suits,
  target,
  team,
  teamName,
} from './rules'

type Props = GameProps<View, Action>

function Bidding({ view: v, send, active }: Props & { active: boolean }) {
  const [selected, choose] = useState(Math.min(7, level(v.bid + 1)))
  const call = (bid: number) => send({ type: 'call', bid })
  return (
    <div className="br-auction">
      <div>
        {[1, 2, 3, 4, 5, 6, 7].map((n) => (
          <button
            key={n}
            aria-pressed={n === selected}
            disabled={!active || n * 5 <= v.bid}
            onClick={() => choose(n)}
          >
            {n}
          </button>
        ))}
        <button className="br-pass" disabled={!active} onClick={() => call(0)}>
          패스
        </button>
      </div>
      <div>
        {suits.map((s, i) => {
          const bid = (selected - 1) * 5 + i + 1
          return (
            <button key={s} disabled={!active || !canCall(v, bid)} onClick={() => call(bid)}>
              {selected}
              <span data-red={i === 1 || i === 2}>{s}</span>
            </button>
          )
        })}
        {[-1, -2]
          .filter((b) => canCall(v, b))
          .map((b) => (
            <button className="br-pass" key={b} disabled={!active} onClick={() => call(b)}>
              {callName(b)}
            </button>
          ))}
      </div>
    </div>
  )
}

function HistoryPanel({ view: v, profiles, close }: Props & { close: () => void }) {
  const name = (i: number) => profiles[i].name
  return (
    <Dialog title="트릭과 비딩 기록" close={close}>
      {!v.history.length && <p>아직 끝난 트릭이 없어요.</p>}
      {[...v.history].reverse().map(({ lead, cards, winner }, i) => (
        <div className="br-record" key={i}>
          <b>
            {v.history.length - i}트릭 · {teamName(winner)} {name(winner)} 승리
          </b>
          <div>
            {cards.map((c, j) => (
              <span key={c} data-won={after(lead, j) === winner}>
                {short(c)}
                <small>{name(after(lead, j))}</small>
              </span>
            ))}
          </div>
        </div>
      ))}
      <h3>{v.classic ? '비딩' : '자동 비딩'}</h3>
      {v.calls.map((b, i) => (
        <div className="record" key={i}>
          <span>
            {teamName(after(v.dealer, i))} · {name(after(v.dealer, i))}
          </span>
          <b>{callName(b)}</b>
        </div>
      ))}
    </Dialog>
  )
}

export function Screen(props: Props) {
  const { view: v, profiles, seat, disabled, send } = props
  const [history, show] = useState(false)
  const [hints, hint] = useState(!v.classic)
  const auction = v.phase === 'auction',
    done = v.phase === 'done'
  const active = !disabled && seat >= 0 && controller(v) === seat
  const bottom = Math.max(0, seat)
  const dummy = partner(v.declarer)
  const training = v.training && v.declarer === 1 && seat === 0
  const topHand = training ? 1 : dummy
  const advice = active && hints ? recommend(v, v.hands[v.turn]) : null
  const suggestion = advice?.action
  const last = v.history.at(-1)
  const previous = !v.table.length && last
  const cards = previous ? previous.cards : v.table
  const lead = previous ? previous.lead : after(v.turn, 4 - v.table.length)
  const own = team(bottom)
  const side = team(v.declarer)
  const need = (own === side ? target(v.bid) : 14 - target(v.bid)) - v.tricks[own]
  const vulnerable = v.vulnerable
    .map((on, i) => (on ? (i ? 'B팀' : 'A팀') : ''))
    .filter(Boolean)
    .join('·')
  const name = (i: number) => (i === seat ? '나' : profiles[i].name)
  function hand(i: number) {
    const selectable = active && i === v.turn && !auction
    const allowed = selectable ? legalCards(v.hands[i], v.table) : []
    return (
      <div className="br-hand" data-waiting={active && !auction && !selectable}>
        {v.hands[i].map((c) => {
          const can = allowed.includes(c)
          return (
            <button
              key={c}
              disabled={!can}
              data-dim={selectable && !can}
              data-hint={can && suggestion?.type === 'play' && suggestion.card === c}
              aria-label={short(c) + ' 내기'}
              data-red={[1, 2].includes(suit(c))}
              onClick={() => send({ type: 'play', card: c })}
            >
              {face(c)}
              <span>{suits[suit(c)]}</span>
            </button>
          )
        })}
      </div>
    )
  }
  const prompt = done
    ? info(v).result!.detail
    : active
      ? auction
        ? '단계를 고르고 무늬를 눌러 선언하세요'
        : (v.turn === seat ? '내 패' : training ? '위쪽 선언자 패' : '위쪽 더미 패') +
          '에서 ' +
          (v.table.length ? '한 장 내세요' : '먼저 한 장 내세요')
      : seat === dummy && !training
        ? '내 패는 더미예요 · ' + name(v.declarer) + ' 님이 대신 냅니다'
        : name(v.turn) + (v.turn === dummy ? ' (더미)' : '') + ' 차례'
  return (
    <div className="br-root" data-side={own}>
      <div className="br-bar">
        <div>
          <small>
            {v.classic ? '정통' : '간편'} · {auction ? '비딩' : '계약'}
          </small>
          <strong>{v.bid ? teamName(v.bidder) + ' ' + contract(v) : '선언 대기'}</strong>
        </div>
        <div className="br-score">
          {auction ? (
            <>
              <strong>{seat >= 0 ? points(v.hands[seat]) + ' HCP' : '관전'}</strong>
              <small>취약 · {vulnerable || '없음'}</small>
            </>
          ) : (
            <>
              <strong>
                <span>A팀 {v.tricks[0]}</span> : <span>B팀 {v.tricks[1]}</span>
              </strong>
              {v.bid > 0 && (
                <small>
                  {target(v.bid)}트릭 계약
                  {seat >= 0 && !done
                    ? need <= 0
                      ? ' · 우리 팀 승리 확정'
                      : need > 13 - v.history.length
                        ? ' · 상대 팀 승리 확정'
                        : ' · 우리 팀 ' + need + '승 필요'
                    : ''}
                </small>
              )}
            </>
          )}
        </div>
        <button onClick={() => show(true)}>
          <History size={16} />
          기록
        </button>
      </div>
      {revealed(v) && !done && topHand !== seat && v.hands[topHand].length > 0 && (
        <div className="br-dummy">
          <b>
            {training ? '선언자' : '더미'} · {name(topHand)}
          </b>
          {hand(topHand)}
        </div>
      )}
      <section className="table br-felt">
        <div className="rail">
          <div className="inlay" />
        </div>
        <div className="br-layout">
          {[0, 1, 2, 3].map((pos) => {
            const i = after(bottom, pos)
            const lastCall = v.calls.reduce((last, _, n) => (after(v.dealer, n) === i ? n : last), -1)
            const role = auction
              ? lastCall >= 0
                ? callName(v.calls[lastCall])
                : i === v.dealer
                  ? '딜러'
                  : '대기'
              : i === dummy
                ? '더미'
                : i === v.declarer
                  ? '선언자'
                  : v.bid
                    ? '수비'
                    : '패스'
            return (
              <div
                key={i}
                className={'br-person br-pos' + pos}
                data-active={i === v.turn}
                data-ally={team(i) === own}
              >
                <img src={portraits[profiles[i].avatar]} alt="" />
                <div>
                  <b>{name(i)}</b>
                  <small>
                    {teamName(i)} · {role}
                  </small>
                </div>
              </div>
            )
          })}
          <div className="br-center">
            {cards.length === 0 ? (
              <div className="br-message">
                <small>{auction ? '비딩' : v.bid ? '첫 트릭' : '전원 패스'}</small>
                <strong>{v.bid ? contract(v) : '♠ ♥ ♦ ♣'}</strong>
                <small>{v.bid ? target(v.bid) + '트릭 목표' : '브릿지'}</small>
              </div>
            ) : (
              <div className="br-pile">
                {cards.map((c, j) => {
                  const i = after(lead, j)
                  const pos = [0, 1, 2, 3].find((n) => after(bottom, n) === i)
                  return (
                    <div
                      key={c}
                      className={'br-play br-pos' + pos}
                      data-won={!!previous && i === previous.winner}
                    >
                      <CardFace
                        card={{
                          rank: rank(c) === 14 ? 1 : rank(c),
                          suit: (['C', 'D', 'H', 'S'] as const)[suit(c)],
                        }}
                      />
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </section>
      <div className="br-controls">
        <div className="br-notice">
          <div aria-live="polite">
            <b>
              {previous && !done
                ? '직전 ' + v.history.length + '트릭 · ' + name(previous.winner) + ' 승리'
                : v.table.length
                  ? '첫 무늬 ' + suits[suit(v.table[0])]
                  : auction
                    ? '비딩'
                    : ''}
            </b>
            <strong>{prompt}</strong>
            {advice && suggestion && (
              <small>
                추천 {suggestion.type === 'call' ? callName(suggestion.bid) : short(suggestion.card)} ·{' '}
                {advice.reason}
              </small>
            )}
          </div>
          {seat >= 0 && !done && (
            <button aria-pressed={hints} onClick={() => hint(!hints)}>
              <Lightbulb size={16} />
              힌트
            </button>
          )}
        </div>
        {seat >= 0 && !done && (
          <>
            {auction && <Bidding key={v.calls.length} {...props} active={active} />}
            {hand(seat)}
          </>
        )}
      </div>
      {history && <HistoryPanel {...props} close={() => show(false)} />}
    </div>
  )
}

export function Help() {
  return (
    <div className="rules">
      <b>마주 앉은 두 명이 한 팀</b>
      <p>
        13장씩 받고 시계 방향으로 한 장씩 냅니다. 네 장이 한 트릭이에요. 13트릭 중 계약한 수 이상을 따면
        선언 팀이, 막으면 수비 팀이 이깁니다.
      </p>
      <b>간편 · 자동 비딩</b>
      <p>
        계약과 으뜸패가 자동으로 정해지고 이긴 팀이 1점을 얻어요. 4♠라면 스페이드가 으뜸패이고, 목표는 6
        + 4 = 10트릭입니다. 수비는 4트릭이면 이겨요.
      </p>
      <b>정통 · 직접 비딩</b>
      <p>
        1~7단계를 고른 뒤 무늬를 눌러 선언하세요. 같은 단계는 ♣ → ♦ → ♥ → ♠ → NT 순으로 높아요. NT는
        으뜸패가 없어요. A 4점, K 3점, Q 2점, J 1점의 합이 패의 힘(HCP)입니다.
      </p>
      <p>
        상대의 계약에는 더블, 더블에는 계약 팀이 리더블로 점수를 높일 수 있어요. 더 높은 선언은 배수를
        초기화합니다. 선언 후 연속 세 번 패스하면 계약 확정, 처음부터 네 명이 패스하면 무승부예요.
      </p>
      <b>첫 카드와 더미</b>
      <p>
        계약 팀에서 해당 무늬를 처음 부른 사람이 선언자예요. 그 왼쪽이 첫 카드를 내면 선언자의
        파트너(더미)가 패를 공개해요. 선언자가 두 패를 번갈아 조작합니다. 혼자 연습할 때는 내가 더미여도
        두 패를 맡아요.
      </p>
      <p>
        첫 무늬가 있으면 반드시 따라 내고, 없으면 아무 카드나 내세요. 으뜸패가 있으면 그중 가장 높은
        카드, 없으면 첫 무늬 중 가장 높은 카드가 이겨요. A가 가장 높고 2가 가장 낮아요. 이긴 사람이 다음
        트릭을 시작해요.
      </p>
      <b>정통 점수 · 듀플리케이트 한 판</b>
      <p>
        딜러와 취약 팀은 16개 보드 조건 중 하나로 정합니다. 계약 점수는 단계당 ♣♦ 20점, ♥♠ 30점, NT는
        처음 40점 이후 30점이에요. 더블은 2배, 리더블은 4배예요.
      </p>
      <p>
        계약 점수 100점 미만은 50점, 이상은 300점(취약 500점) 보너스가 붙어요. 추가 트릭과 슬램도
        보너스가 있어요. 실패하면 미달 트릭당 수비가 50점(취약 100점)을 얻고 더블과 리더블이면 벌점이
        커집니다.
      </p>
    </div>
  )
}
