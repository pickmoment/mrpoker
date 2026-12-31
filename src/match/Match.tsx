import { useEffect, useState } from 'react'
import { Crown, Skull, RotateCcw, TriangleAlert } from 'lucide-react'
import { Dialog } from '../ui/Dialog'
import { audio } from '../audio'
import { accumulate, emptyStats, restoreStats, type Round, type Stats } from './stats'
import './match.css'
import { Confetti } from './Confetti'

type Panel = 'history' | 'emote' | 'summary' | null
interface MatchProps {
  storageKey: string | null
  round: number
  result: Round | null
  ready: number[]
  seat: number
  players: { name: string; balance: number }[]
  pending: boolean
  danger: boolean
  lastChance: boolean
  exit: () => void
  next: () => void
  emote: (text: string) => void
}

export function useMatch(props: MatchProps) {
  const {
    storageKey,
    round,
    result,
    ready,
    seat,
    players,
    pending,
    danger,
    lastChance,
    exit,
    next,
    emote,
  } = props
  const [stats, setStats] = useState(() => restoreStats(storageKey))
  const [panel, open] = useState<Panel>(null)
  const final = !!result?.final
  const online = !!storageKey
  const accepted = ready.includes(seat)
  const close = () => open(null)

  useEffect(() => {
    if (!round) return
    if (!result && round === 1 && stats.count) setStats(emptyStats())
    else if (result && stats.recent[0]?.round !== round) setStats(accumulate(stats, result))
  }, [result, round, stats])
  useEffect(() => {
    if (!storageKey) return
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(stats))
    } catch {
      /* memory only */
    }
  }, [stats, storageKey])

  useEffect(() => {
    if (!final) {
      open((p) => (p === 'summary' ? null : p))
      return
    }
    const timer = window.setTimeout(() => open('summary'), 1650)
    return () => window.clearTimeout(timer)
  }, [final])
  useEffect(() => {
    if (lastChance) audio.play('heartbeat')
  }, [lastChance])
  const voteCount = ready.length
  const busted = final && result.balance === 0
  const prompt = accepted ? '다른 참가자를 기다리는 중' : voteCount ? '재대결 수락' : '리벤지 매치'
  const overlay = (
    <>
      {result && result.net > 0 && <Confetti />}
      {(lastChance || danger) && !final && (
        <div role="status" className={'danger-lights' + (lastChance ? ' last-chance' : '')}>
          <span>
            <TriangleAlert size={15} />
            {lastChance ? '마지막 승부' : '파산 위기'}
          </span>
        </div>
      )}
      {panel === 'history' && (
        <Dialog title="라운드 기록" close={close}>
          {stats.count === 0 ? (
            <p>라운드가 끝나면 결과가 표시됩니다.</p>
          ) : (
            <>
              <Summary stats={stats} />
              <small>이번 경기의 최근 30판</small>
              {stats.recent.map((r) => (
                <div className="record" key={r.round}>
                  <span>R{r.round}</span>
                  <b>{r.detail}</b>
                  <strong className={r.net < 0 ? 'negative' : ''}>
                    {r.net > 0 ? '승리 +' + r.net : r.net < 0 ? '패배 ' + r.net : '무승부'}
                  </strong>
                </div>
              ))}
            </>
          )}
        </Dialog>
      )}
      {panel === 'emote' && (
        <Dialog title="리액션" close={close}>
          <div className="emotes">
            {['👍', '🤣', '😎', '😱', '🤔', '😏', '🔥', '😭'].map((text) => (
              <button
                key={text}
                onClick={() => {
                  emote(text)
                  close()
                }}
              >
                {text}
              </button>
            ))}
          </div>
        </Dialog>
      )}
      {panel === 'summary' && final && (
        <Dialog title="경기 결산" close={close}>
          <div className={'verdict' + (busted ? ' bankrupt' : '')}>
            {busted ? <Skull /> : <Crown />}
            <strong>{busted ? '파산' : players.length === 2 ? '최종 승리' : '경기 종료'}</strong>
            <span>{busted ? 'BANKRUPT' : 'FINAL SCORE'}</span>
          </div>
          <div className="placements">
            {players
              .map((player, id) => ({ ...player, id }))
              .sort((a, b) => b.balance - a.balance)
              .map((p) => (
                <div key={p.id}>
                  <span>
                    {p.name}
                    {p.id === seat ? ' (나)' : ''}
                  </span>
                  <b>{p.balance ? p.balance.toLocaleString() + ' 칩' : '파산'}</b>
                </div>
              ))}
          </div>
          <Summary stats={stats} />
          <small>역전은 잔액이 200칩 이하로 내려갔다가 1,000칩 이상을 회복한 횟수입니다.</small>
          {online && (
            <small aria-live="polite">
              재대결 동의 {voteCount} / {players.length}명 · 전원이 동의하면 시작합니다.
            </small>
          )}
          <button className="primary" disabled={pending || accepted} onClick={next}>
            <RotateCcw size={18} />
            {prompt}
          </button>
          <button className="secondary" onClick={exit}>
            로비로 돌아가기
          </button>
        </Dialog>
      )}
    </>
  )
  return { open, overlay, advance: () => (final ? open('summary') : next()) }
}

function Summary({ stats: s }: { stats: Stats }) {
  const rate = Math.round((100 * s.wins) / Math.max(1, s.count))
  return (
    <div className="round-summary">
      <span>
        라운드<b>{s.count}</b>
      </span>
      <span>
        승률<b>{rate}%</b>
      </span>
      <span>
        최대 수익<b>+{s.best}</b>
      </span>
      <span>
        역전<b>{s.recoveries}회</b>
      </span>
      <small>
        {s.wins}승 · {s.losses}패 · {s.count - s.losses - s.wins}무
      </small>
    </div>
  )
}
