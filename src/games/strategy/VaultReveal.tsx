import { useEffect, useState, type CSSProperties } from 'react'
import { Crown, LockKeyhole, Coins, History, Trophy } from 'lucide-react'
import { audio } from '../../audio'
import { portraits } from '../../profile/images'
import { Peers, Row, Table, type Props } from '../originals/common'
import { cardText } from '../originals/shared'
import { spotlightMs, vaultResults, rounds, type vault, type Reveal } from './simultaneous'
import './vaultReveal.css'

type Game = Props<typeof vault>
const names = { S: '스페이드', H: '하트', D: '다이아', C: '클로버' }
type Prize = ReturnType<typeof vaultResults>[number]

function Spotlight({
  prize,
  entry,
  profiles,
  seat,
  paid,
}: {
  prize: Prize
  entry: Reveal
  profiles: Game['profiles']
  seat: number
  paid: boolean
}) {
  const { target, bids, winner, reward } = prize
  if (winner === undefined) return null
  const gap = (i: number) => Math.abs(entry.cards[i].rank - target.rank)
  const tie = bids.some((i) => i !== winner && gap(i) === gap(winner))
  const reason =
    bids.length === 1
      ? '단독 성공'
      : tie
        ? '같은 차이 · 낮은 패 승리'
        : bids.length + '명 경합 · 가장 가까운 패'
  const column = entry.safes.findIndex((s) => s.target.suit === target.suit)
  return (
    <section
      className="vault-focus"
      data-mine={paid && winner === seat}
      style={{ '--origin': column * 25 + 12.5 + '%' } as CSSProperties}
    >
      <div className="vault-title">
        <b>{cardText(target)}</b> {names[target.suit]} 금고
        <span>
          <Coins size={17} />
          {reward}점
        </span>
      </div>
      <div className="vault-contest">
        {bids.map((i) => {
          const won = paid && i === winner
          return (
            <div key={i} className="vault-bid" data-win={won} data-lost={paid && !won}>
              <Row cards={[entry.cards[i]]} />
              {won && (
                <>
                  <Crown className="vault-crown" fill="currentColor" aria-label="금고 승자" />
                  <div className="vault-sparks" aria-hidden>
                    {Array.from({ length: 16 }, (_, j) => (
                      <i key={j} style={{ '--angle': j * 22.5 + 'deg' } as CSSProperties} />
                    ))}
                  </div>
                </>
              )}
              <div className="vault-player">
                <img src={portraits[profiles[i].avatar]} alt="" />
                <b>{i === seat ? '나' : profiles[i].name}</b>
              </div>
              <strong>{won ? '+' + reward + '점' : '차이 ' + gap(i)}</strong>
            </div>
          )
        })}
      </div>
      <div className="vault-verdict" role="status">
        {paid ? (
          <>
            <b>{winner === seat ? '내가 열었어요!' : profiles[winner].name + ' 승리!'}</b> {reason}
          </>
        ) : (
          '제출 카드 공개'
        )}
      </div>
    </section>
  )
}
export function VaultReveal({
  entry,
  profiles,
  seat,
  view,
  openLog,
  tools,
}: Pick<Game, 'profiles' | 'seat' | 'view' | 'tools'> & { entry: Reveal; openLog: () => void }) {
  const prizes = vaultResults(entry)
  const queue = prizes.filter((p) => p.winner !== undefined)
  // Replays have a short, fixed frame time. Show all four outcomes immediately.
  const live = !!tools
  const [stage, setStage] = useState(live ? 0 : queue.length * 2)
  const index = Math.floor(stage / 2)
  const current = queue[index]
  const paid = stage % 2 === 1
  const finished = !current
  const mine = queue.findIndex((p) => p.winner === seat)
  useEffect(() => {
    if (!live) return
    const timers: number[] = []
    for (let i = 0; i < queue.length; i++) {
      timers.push(
        window.setTimeout(() => {
          setStage(i * 2)
          audio.play(i === mine ? 'unlock' : 'flip')
        }, i * spotlightMs),
      )
      timers.push(
        window.setTimeout(
          () => {
            setStage(i * 2 + 1)
            if (i !== mine) audio.play('chips')
          },
          i * spotlightMs + 500,
        ),
      )
    }
    timers.push(window.setTimeout(() => setStage(queue.length * 2), queue.length * spotlightMs))
    return () => timers.forEach((t) => clearTimeout(t))
  }, [queue.length, mine, live])
  const opened = queue.slice(0, index + Number(paid))
  const details = view.scores.map((score, i) => {
    const gained = entry.gains[i]
    return !gained || !opened.some((p) => p.winner === i)
      ? score - gained + '점'
      : score + '점 (+' + gained + ')'
  })
  return (
    <div className="secret-table vault-show">
      <Table
        title={'VAULT · ' + view.round + ' / ' + rounds.vault}
        players={<Peers seat={seat} profiles={profiles} details={details} />}
        buttons={
          <>
            <button className="secret-history" onClick={openLog}>
              <History size={18} />
              대결 기록
            </button>
            <strong>
              {finished
                ? view.round === rounds.vault
                  ? '최종 공개'
                  : '다음 대결 준비 중…'
                : '금고 공개 ' + (index + 1) + ' / ' + queue.length}
            </strong>
          </>
        }
      >
        <div className="vault-track">
          {prizes.map((p) => {
            const { target, reward, winner } = p
            const won = winner !== undefined && opened.includes(p)
            return (
              <div
                key={target.suit}
                className="vault-stop"
                data-active={p === current}
                data-open={won}
                data-mine={won && winner === seat}
                data-idle={winner === undefined}
              >
                <div className="secret-dial">
                  <b data-suit={target.suit}>{cardText(target)}</b>
                </div>
                {won ? (
                  <div className="vault-owner" title={profiles[winner].name}>
                    <img src={portraits[profiles[winner].avatar]} alt="" />
                    <b>{winner === seat ? '나' : profiles[winner].name}</b>
                    <strong>
                      {cardText(entry.cards[winner])} · +{reward}점
                    </strong>
                  </div>
                ) : (
                  <div className="vault-lock">
                    <LockKeyhole size={18} />
                    {winner === undefined ? '유지' : reward + '점'}
                  </div>
                )}
              </div>
            )
          })}
        </div>
        {current ? (
          <Spotlight
            key={current.target.suit}
            prize={current}
            paid={paid}
            entry={entry}
            profiles={profiles}
            seat={seat}
          />
        ) : (
          <div className="vault-summary" role="status">
            {mine >= 0 || seat < 0 ? <Trophy fill="currentColor" /> : <LockKeyhole />}
            {seat < 0
              ? '금고 ' + queue.length + '개 개방'
              : mine >= 0
                ? names[entry.cards[seat].suit] + ' 금고 획득 · +' + entry.gains[seat] + '점'
                : '이번 대결 0점'}
          </div>
        )}
      </Table>
    </div>
  )
}
