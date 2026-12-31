import { useState } from 'react'
import { ArrowRight, History, LockKeyhole, Coins } from 'lucide-react'
import { Dialog } from '../../ui/Dialog'
import { SUITS } from '../blackjack/engine/types'
import { Row, Peers, Table, type Props } from '../originals/common'
import { cardText, rankText, type Card } from '../originals/shared'
import { beats, rounds, symbol, type Reveal, type vault, type View } from './simultaneous'
import { VaultReveal } from './VaultReveal'

type Game = Props<typeof vault>
function explanation(entry: Reveal, i: number) {
  const card = entry.cards[i]
  const safe = entry.safes.find((s) => s.target.suit === card.suit)
  if (safe) {
    if (entry.cards.filter((c) => c.suit === card.suit).length === 1) return '단독 성공'
    const distance = Math.abs(safe.target.rank - card.rank)
    const tied = entry.cards.some(
      (c) =>
        c.suit === card.suit &&
        c.rank !== card.rank &&
        Math.abs(safe.target.rank - c.rank) === distance,
    )
    return cardText(safe.target) + '와 ' + distance + ' 차이' + (tied ? ' · 낮은 패 우선' : '')
  }
  const wins = entry.cards.filter((other) => beats(card, other))
  const draw = entry.cards.find((other) => other !== card && !beats(card, other) && !beats(other, card))
  return (
    [
      wins.length ? wins.map(cardText).join(' · ') + '에 승리' : '',
      draw ? cardText(draw) + '와 무승부' : '',
    ]
      .filter(Boolean)
      .join(' · ') || '패배'
  )
}
function Recap({ entry, profiles }: { entry: Reveal; profiles: Game['profiles'] }) {
  return (
    <div className="secret-recap">
      {entry.cards.map((card, i) => (
        <div key={i}>
          <b>{profiles[i].name}</b>
          <span>{cardText(card)}</span>
          <small>{explanation(entry, i)}</small>
          <strong>+{entry.gains[i]}</strong>
        </div>
      ))}
    </div>
  )
}
function SafeBoard({ safes, chosen }: { safes: View['safes']; chosen?: Card }) {
  return (
    <div className="secret-safes">
      {safes.map(({ target, reward }) => (
        <div key={target.suit} className="secret-safe" data-target={target.suit === chosen?.suit}>
          <div className="secret-dial">
            <b data-suit={target.suit}>{cardText(target)}</b>
          </div>
          <strong>
            <Coins size={17} />
            {reward}점
          </strong>
        </div>
      ))}
    </div>
  )
}
function Chain({ chosen }: { chosen?: Card }) {
  const suits = SUITS.map((_, i) => SUITS[(i + (chosen ? SUITS.indexOf(chosen.suit) : 0)) % 4])
  return (
    <div className="secret-chain">
      {suits.map((s, i) => (
        <div key={s} data-suit={s}>
          <b>{symbol[s]}</b>
          {chosen ? (
            <span>
              {
                [
                  chosen.rank === 1 ? '승리 불가' : rankText(chosen) + ' 미만에 승',
                  '항상 승리',
                  chosen.rank === 13 ? '승리 불가' : rankText(chosen) + ' 초과에 승',
                  '항상 패배',
                ][i]
              }
            </span>
          ) : (
            <span>{['스페이드', '하트', '다이아', '클로버'][i]}</span>
          )}
          {i < 3 && <ArrowRight size={20} />}
        </div>
      ))}
    </div>
  )
}
function hint(v: View, card?: Card) {
  if (v.mode === 'predator') {
    if (!card) return '화살표 방향으로 승리 · ♣는 ♠를 이겨요'
    const i = SUITS.indexOf(card.suit)
    return (
      cardText(card) +
      ' · ' +
      symbol[SUITS[(i + 1) % 4]] +
      '에 승리, ' +
      symbol[SUITS[(i + 3) % 4]] +
      '에 패배'
    )
  }
  if (!card) return '같은 무늬의 금고에 가장 가까운 수를 내세요'
  const safe = v.safes[SUITS.indexOf(card.suit)]
  return (
    cardText(card) +
    ' → ' +
    cardText(safe.target) +
    ' 금고 · 차이 ' +
    Math.abs(card.rank - safe.target.rank) +
    ' · 성공 시 +' +
    safe.reward +
    '점'
  )
}
export function SecretScreen(props: Game) {
  const [history, show] = useState(false)
  const { view: v, profiles } = props
  return (
    <>
      <Exchange key={v.round} {...props} openLog={() => show(true)} />
      {history && (
        <Dialog title="대결 기록" close={() => show(false)}>
          {v.log
            .slice()
            .reverse()
            .map((entry, i) => (
              <div className="secret-entry" key={v.log.length - i}>
                <b>{v.log.length - i}라운드</b>
                <Recap entry={entry} profiles={profiles} />
              </div>
            ))}
        </Dialog>
      )}
    </>
  )
}
function Exchange({
  view: v,
  seat,
  profiles,
  send,
  disabled,
  tools,
  openLog,
}: Game & { openLog: () => void }) {
  const [picked, pick] = useState<number>()
  const current = v.choice ?? picked
  const card = current === undefined ? undefined : v.hand[current]
  const vaultMode = v.mode === 'vault'
  const entry = v.revealing ? v.log.at(-1) : undefined
  const canPick = !disabled && !entry && seat >= 0 && !v.submitted[seat]
  const end = !!entry && v.round === rounds[v.mode]
  if (vaultMode && entry) return <VaultReveal {...{ entry, profiles, seat, view: v, openLog, tools }} />
  return (
    <div className="secret-table">
      <Table
        title={(vaultMode ? 'VAULT' : 'PREDATOR') + ' · ' + v.round + ' / ' + rounds[v.mode]}
        players={
          <Peers
            seat={seat}
            profiles={profiles}
            submitted={entry ? undefined : v.submitted}
            details={v.scores.map((n, i) => n + '점' + (entry ? '  (+' + entry.gains[i] + ')' : ''))}
          />
        }
        buttons={
          <>
            <button className="secret-history" disabled={!v.log.length} onClick={openLog}>
              <History size={18} />
              대결 기록
            </button>
            {seat >= 0 && !entry && (
              <button
                className="orig-gold"
                disabled={!canPick || !card}
                onClick={() =>
                  current !== undefined && send({ type: 'submit', round: v.round, index: current })
                }
              >
                <LockKeyhole size={18} />
                {v.submitted[seat] ? '제출 완료' : '비밀 제출'}
              </button>
            )}
            {entry && <strong role="status">{end ? '최종 공개' : '다음 대결 준비 중…'}</strong>}
          </>
        }
      >
        {entry ? (
          <>
            <div className="secret-reveal">
              {entry.cards.map((c, i) => (
                <div key={i}>
                  <b>{profiles[i].name}</b>
                  <Row cards={[c]} />
                  <strong>+{entry.gains[i]}점</strong>
                  <small>{explanation(entry, i)}</small>
                </div>
              ))}
            </div>
            <div className="orig-call">
              {seat < 0
                ? '동시 공개'
                : entry.gains[seat]
                  ? '이번 대결 +' + entry.gains[seat] + '점'
                  : '이번 대결 0점'}
            </div>
          </>
        ) : (
          <>
            {vaultMode ? <SafeBoard safes={v.safes} chosen={card} /> : <Chain chosen={card} />}
            <div className="secret-tip" aria-live="polite">
              <b>{hint(v, card)}</b>
              <span>
                {v.choice !== null
                  ? '모두 제출하면 동시에 공개합니다'
                  : vaultMode
                    ? '단독이면 성공 · 차이가 같으면 낮은 카드 우선'
                    : '같은 무늬는 높은 수 · 마주 보는 무늬는 낮은 수가 승리'}
              </span>
            </div>
            {seat >= 0 && (
              <div className="secret-hand" data-mode={v.mode}>
                <Row
                  cards={v.hand}
                  pick={canPick ? pick : undefined}
                  selected={current === undefined ? [] : [current]}
                />
              </div>
            )}
          </>
        )}
      </Table>
    </div>
  )
}
export function VaultHelp() {
  return (
    <div className="rules">
      <b>네 금고 중 하나를 몰래 노리세요</b>
      <p>
        무늬별 7로 금고를 열고 각자 12장씩 받습니다. 매번 한 장을 비밀 제출하고 모두 모이면 동시에
        공개합니다. 카드 무늬가 금고를 정합니다.
      </p>
      <b>기준 숫자에 가장 가까우면 성공</b>
      <p>
        혼자면 무조건 성공합니다. 차이가 같으면 낮은 수가 이깁니다. 기준이 7이면 8보다 6이 앞섭니다. A는
        1, J·Q·K는 11·12·13입니다.
      </p>
      <b>기존 보상은 내 점수로, 제출한 카드는 다음 금고로</b>
      <p>
        성공하면 기존 금고의 카드를 장당 1점으로 가져갑니다. 이번에 그 금고에 낸 카드 수가 새 보상이고
        승자의 수가 새 기준입니다. 아무도 선택하지 않은 금고는 그대로 유지됩니다.
      </p>
      <p>12번 겨룬 뒤 남은 금고는 제외하고 최고점이 우승합니다. 동점은 공동 1위입니다.</p>
    </div>
  )
}
export function PredatorHelp() {
  return (
    <div className="rules">
      <b>한 장으로 모든 상대와 겨루세요</b>
      <p>
        8장씩 받아 매번 한 장을 비밀 제출합니다. 전원이 내면 함께 공개합니다. 상대 한 명을 이길 때마다
        1점을 얻습니다.
      </p>
      <b>♠ → ♥ → ♦ → ♣ → ♠</b>
      <p>바로 다음 무늬를 숫자와 관계없이 이깁니다. 2♠도 K♥를 잡지만, A♣에 집니다.</p>
      <p>
        같은 무늬끼리는 높은 수가 이깁니다. 마주 보는 ♠와 ♦, ♥와 ♣끼리는 낮은 수가 이기고 숫자가 같으면
        둘 다 0점입니다. A는 1이고 K는 13입니다.
      </p>
      <p>8번 겨룬 뒤 누적 점수가 가장 높은 사람이 우승합니다. 동점이면 함께 우승합니다.</p>
    </div>
  )
}
