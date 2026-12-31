import { useState } from 'react'
import type { Profile } from '../../../profile'
import { Dialog } from '../../../ui/Dialog'
import { cardTracker, partnerNote, suitOrder, trickReason, trumpName } from './analysis'
import {
  after,
  callName,
  contract,
  face,
  scoreParts,
  short,
  strain,
  suit,
  suits,
  target,
  team,
  teamName,
} from './rules'
import type { View } from './engine'
import { points } from './guide'

type Context = { view: View; seat: number; profiles: Profile[] }

export function ResultDetails({ view: v }: { view: View }) {
  if (!v.bid) return <p>첫 비딩에서 네 명이 모두 패스해 점수 없이 끝났어요.</p>
  const side = team(v.declarer)
  const took = v.tricks[side]
  const goal = target(v.bid)
  const vul = v.vulnerable[side]
  const parts = v.classic ? scoreParts(v.bid, v.multiplier, vul, took) : []
  return (
    <div className="br-breakdown">
      <b>
        {teamName(v.declarer)} 공격 · {goal}트릭 목표 · {took}트릭 획득
      </b>
      {v.classic && (
        <small>
          {vul ? '취약' : '비취약'} · {contract(v)} ·{' '}
          {took >= goal ? '공격 득점' : '미달 벌점은 수비 팀이 획득'}
        </small>
      )}
      {parts.map(({ label, points }) => (
        <div key={label}>
          <span>{label}</span>
          <b>+{Math.abs(points)}점</b>
        </div>
      ))}
      <div>
        <span>
          {v.classic ? '합계' : '간편 모드 승리'} · {(took >= goal ? side : 1 - side) ? 'B팀' : 'A팀'}
        </span>
        <b>+{v.classic ? Math.abs(parts.reduce((n, p) => n + p.points, 0)) : 1}점</b>
      </div>
    </div>
  )
}

export function CallTable({
  view: v,
  seat,
  profiles,
  compact = false,
}: Context & { compact?: boolean }) {
  const rows = Math.ceil((v.calls.length + (v.phase === 'auction' ? 1 : 0)) / 4)
  const start = compact ? Math.max(0, rows - 3) : 0
  const order = [0, 1, 2, 3].map((n) => after(v.dealer, n))
  const bottom = Math.max(0, seat)
  const position = (i: number) =>
    ['아래', '왼쪽', '위쪽', '오른쪽'].find((_, pos) => after(bottom, pos) === i)
  return (
    <table className="br-calls" data-compact={compact} aria-label="딜러부터 시계 방향 비딩">
      <thead>
        <tr>
          {order.map((i) => (
            <th key={i} data-ally={team(i) === team(bottom)} title={profiles[i].name}>
              {i === seat ? '나' : compact ? position(i) : profiles[i].name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {Array.from({ length: rows - start }, (_, n) => (
          <tr key={n}>
            {order.map((i, j) => {
              const index = (n + start) * 4 + j
              const bid = v.calls[index]
              const current = index === v.calls.length && v.phase === 'auction'
              return (
                <td key={i} data-current={current} data-pass={bid === 0}>
                  {current
                    ? '…'
                    : bid == null
                      ? ''
                      : compact && bid < 0
                        ? bid === -1
                          ? 'X'
                          : 'XX'
                        : callName(bid)}
                </td>
              )
            })}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function HandStats({ hand }: { hand: number[] }) {
  return (
    <div className="br-stats">
      <b>{points(hand)} HCP</b>
      {suitOrder.map((s) => (
        <span key={s}>
          {suits[s]} {hand.filter((c) => suit(c) === s).length}장
        </span>
      ))}
    </div>
  )
}

export function Tracker({ view: v, compact = false }: { view: View; compact?: boolean }) {
  const stats = cardTracker(v)
  if (compact)
    return (
      <div className="br-stats br-remaining" aria-label="무늬별 남은 카드">
        <b>남은 패</b>
        {stats.map(({ s, left }) => (
          <span key={s} data-trump={strain(v.bid) === s}>
            {suits[s]} {left}장
          </span>
        ))}
      </div>
    )
  return (
    <div className="br-tracker">
      <p>숫자는 아직 나오지 않은 카드 수예요. 낸 카드만 지우고 더미의 남은 패도 포함해요.</p>
      {stats.map(({ s, cards, left, played }) => (
        <div key={s}>
          <b>
            {suits[s]} {left}장
          </b>
          <progress value={left} max={13} aria-label={suits[s] + ' 남은 장수'} />
          <div>
            {cards.map((c) => (
              <span
                key={c}
                data-played={played.has(c)}
                aria-label={short(c) + (played.has(c) ? ' 사용' : ' 남음')}
              >
                {face(c)}
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

export function HistoryPanel({ close, ...ctx }: Context & { close: () => void }) {
  const { view: v, seat, profiles } = ctx
  const [tab, select] = useState(v.phase === 'auction' ? 1 : 0)
  return (
    <Dialog title="브릿지 기록" close={close}>
      <div className="br-tabs">
        {['트릭', '비딩', '남은 패'].map((label, i) => (
          <button key={i} aria-pressed={i === tab} onClick={() => select(i)}>
            {label}
          </button>
        ))}
      </div>
      {tab === 0 && (
        <>
          {v.bid > 0 && (
            <p>
              {contract(v)} · {trumpName(v.bid)}
            </p>
          )}
          {!v.history.length && <p>첫 트릭이 끝나면 승리한 카드와 이유가 표시됩니다.</p>}
          {[...v.history].reverse().map(({ lead, cards, winner }, i) => (
            <div className="br-record" key={v.history.length - i}>
              <b>
                {v.history.length - i}트릭 · {teamName(winner)} {profiles[winner].name} 승리
              </b>
              <div>
                {cards.map((c, j) => (
                  <span key={c} data-won={after(lead, j) === winner}>
                    {short(c)}
                    <small>{profiles[after(lead, j)].name}</small>
                  </span>
                ))}
              </div>
              <small>{trickReason(cards, strain(v.bid))} · 왼쪽부터 낸 순서</small>
            </div>
          ))}
        </>
      )}
      {tab === 1 && (
        <>
          <p>
            {v.classic ? '직접 비딩' : '자동 비딩'} · {profiles[v.dealer].name}부터 시계 방향
          </p>
          <CallTable {...ctx} />
          <p>{partnerNote(v, seat)}</p>
        </>
      )}
      {tab === 2 && <Tracker view={v} />}
    </Dialog>
  )
}

const lessons = [
  {
    title: '마주 보는 두 명이 한 팀',
    text: '네 명이 한 장씩 낸 네 장을 한 트릭이라고 해요. 13트릭을 나눠 가지며, 이긴 사람이 다음 트릭을 시작합니다.',
    question: '첫 무늬가 ♥이고 내 손에 ♥가 있다면?',
    choices: ['♥ 내기', '아무 패 내기'],
    correct: 0,
    why: '첫 무늬의 카드가 없을 때만 다른 무늬를 낼 수 있어요.',
  },
  {
    title: '계약을 읽는 법',
    text: '간편 모드는 자동으로, 정통 모드는 비딩으로 계약을 정해요. 4♠는 스페이드를 으뜸패로 삼아 6 + 4 = 10트릭 이상 따겠다는 뜻이에요.',
    question: '4♠ 계약을 막으려면 수비는 몇 트릭이 필요할까요?',
    choices: ['3트릭', '4트릭'],
    correct: 1,
    why: '수비가 4트릭을 따면 공격은 최대 9트릭만 딸 수 있어요.',
  },
  {
    title: '으뜸패와 첫 무늬',
    text: '첫 무늬에서 가장 높은 패가 이겨요. 으뜸패가 나오면 으뜸패 중 가장 높은 카드가 이깁니다. NT는 으뜸패가 없어요.',
    question: '♠가 으뜸패이고 ♥A 다음에 ♠2가 나왔어요. 지금은 누가 앞설까요?',
    choices: ['♥A', '♠2'],
    correct: 1,
    why: '으뜸패는 숫자가 낮아도 다른 무늬보다 강해요.',
  },
  {
    title: '선언자와 더미',
    text: '공격 팀에서 계약 무늬를 처음 부른 사람이 선언자예요. 첫 카드가 나오면 선언자의 파트너인 더미가 손패를 공개해요.',
    question: '친구 대전에서 더미 패는 누가 내나요?',
    choices: ['선언자', '더미 본인'],
    correct: 0,
    why: '선언자가 두 패를 맡아요. 혼자 연습할 때는 내가 더미여도 직접 플레이해요.',
  },
]
export function Tutorial({ close }: { close: () => void }) {
  const [index, go] = useState(0)
  const [answer, select] = useState<number>()
  const lesson = lessons[index]
  return (
    <Dialog title={'브릿지 첫걸음 · ' + (index + 1) + ' / ' + lessons.length} close={close}>
      <div className="br-lesson">
        <b>{lesson.title}</b>
        <p>{lesson.text}</p>
        <strong>{lesson.question}</strong>
        <div className="br-tabs">
          {lesson.choices.map((label, i) => (
            <button key={i} aria-pressed={answer === i} onClick={() => select(i)}>
              {label}
            </button>
          ))}
        </div>
        {answer !== undefined && (
          <p role="status">
            {answer === lesson.correct ? '정답이에요. ' : '다시 골라 보세요. '}
            {lesson.why}
          </p>
        )}
        <button
          className="primary"
          disabled={answer !== lesson.correct}
          onClick={() => {
            if (index === lessons.length - 1) close()
            else {
              go(index + 1)
              select(undefined)
            }
          }}
        >
          {index === lessons.length - 1 ? '완료' : '다음 단계'}
        </button>
      </div>
    </Dialog>
  )
}
