import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Crown, Flame, ShieldOff } from 'lucide-react'
import { audio } from '../audio'
import { Confetti } from '../match/Confetti'
import { Dialog } from '../ui/Dialog'
import { isAllIn, type Game } from '../game'
import type { Frame } from './desk'
import type { View as SecretView } from '../games/strategy/simultaneous'
import {
  chipGames,
  eliminated,
  keyOf,
  partyHands,
  saveResult,
  text,
  verdict,
  type Step,
  type Summary,
} from './ledger'

interface Props {
  frame: Frame
  details?: ReactNode
  online: boolean
  shown: boolean
  reveal: () => void
  dismiss: () => void
  advance: () => void
  exit: () => void
  change?: () => void
}
function status({ game, view, seat }: Frame) {
  if (game === 'indian') {
    const { game: g } = view as { game: Game }
    return {
      balance: g.stacks[seat],
      danger: g.phase === 'reveal' && g.stacks.includes(0) && g.folded === null,
    }
  }
  if (chipGames.includes(game)) {
    const v = view as { players?: { stack: number }[]; chips?: number[]; phase?: string }
    const balance = v.players?.[seat]?.stack ?? v.chips?.[seat]
    return { balance, danger: balance === 0 && (v.phase === 'dealer' || v.phase === 'runout') }
  }
  return {}
}
function cue(f: Frame, first: boolean) {
  const { view, game, seat } = f
  if (first) {
    audio.play('deal')
    return
  }
  if (['holdem', 'seven', 'badugi', 'auction', 'duel', 'survival'].includes(game)) return
  if (game === 'vault' || game === 'predator') {
    const v = view as SecretView
    if (game === 'vault' && v.revealing) return // Each opened safe has its own cue.
    audio.play(v.revealing ? 'flip' : v.submitted.some(Boolean) ? 'check' : 'deal')
    return
  }
  if (game === 'market' && /매수|매도/.test(f.info!.label)) {
    audio.play('chips')
    return
  }
  if (game === 'indian') {
    const g = (view as { game: Game }).game
    const k = g.last?.action.type
    if (k)
      audio.play(
        isAllIn(g) ? 'allin' : k === 'raise' || k === 'call' ? 'chips' : k,
        g.last?.seat === seat ? -0.4 : 0.4,
      )
    if (g.phase === 'reveal' && g.folded === null) audio.play('heartbeat')
  } else {
    if (game === 'blackjack') {
      const v = view as { phase: string; players: { stack: number }[] }
      audio.play(
        v.phase === 'dealer'
          ? 'flip'
          : v.phase === 'betting'
            ? 'chips'
            : v.players[seat]?.stack === 0
              ? 'allin'
              : 'deal',
      )
      return
    }
    const v = view as { phase?: string; turn?: number; lastAction?: string }
    const msg = v.lastAction ?? f.info!.label
    if (msg.includes('올인')) audio.play('allin')
    else if (v.phase === 'runout' || v.phase === 'dealer' || game === 'baccarat') audio.play('flip')
    else if (/베팅|레이즈|콜|낙찰/.test(msg)) audio.play('chips')
    else if (msg.includes('폴드')) audio.play('fold')
    else audio.play(v.turn === seat ? 'notify' : 'deal')
  }
}
export function Outcome({
  frame,
  details,
  online,
  shown,
  reveal,
  dismiss,
  advance,
  exit,
  change,
}: Props) {
  const { seat, game, info, players, ready } = frame
  const result = info?.result
  const watching = seat < 0
  const out = eliminated(frame, seat)
  const id = keyOf(frame)
  // These games settle only once, after several numbered rounds.
  const secret = game === 'vault' || game === 'predator'
  const clipId = secret || game === 'market' ? frame.match + '-' + seat : id
  const trail = useRef<{ id: string; steps: Step[] }>({ id: '', steps: [] })
  const [summary, save] = useState<Summary>()
  const [celebrate, show] = useState(false)
  const { balance, danger } = status(frame)
  const revealRef = useRef(reveal)
  revealRef.current = reveal
  useEffect(() => {
    const first = trail.current.id !== clipId
    if (first) {
      trail.current = { id: clipId, steps: [] }
      show(false)
      save(undefined)
    }
    const steps = trail.current.steps
    // Keep the deal and reveal for every exchange, skipping intermediate ready checks.
    const choice = secret ? (frame.view as SecretView) : undefined
    if (first || !choice || choice.revealing || !choice.submitted.some(Boolean))
      steps.push({ view: frame.view, label: info!.label })
    if (steps.length > (game === 'bridge' ? 90 : 45)) steps.splice(1, 1)
    if (!result) {
      cue(frame, first)
      return
    }
    const openings = game === 'vault' ? (info!.result?.revealMs ?? 0) : 0
    if (!openings) audio.play('flip')
    if (watching) return
    if (out) {
      const t = setTimeout(() => revealRef.current(), 1850)
      return () => clearTimeout(t)
    }
    const round = saveResult(frame, online, steps)
    save(round)
    const win = setTimeout(() => {
      const v = verdict(frame, seat)
      audio.play(v)
      show(v === 'win')
    }, openings + 380)
    const modal = setTimeout(
      () => revealRef.current(),
      openings + (secret || game === 'market' || game === 'kingmaker' ? 3400 : 1850),
    )
    return () => {
      clearTimeout(win)
      clearTimeout(modal)
    }
  }, [id, frame.step])
  if (!result)
    return !out && balance !== undefined && balance <= frame.rules.stack / 5 ? (
      <div className={'danger-lights' + (danger ? ' last-chance' : '')}>
        <span>{danger ? '마지막 승부' : balance === 0 ? '올인' : '잔액 주의 · ' + balance}</span>
      </div>
    ) : null
  const title = result.final ? '경기 결산' : '라운드 결과'
  const bust = chipGames.includes(game) && result.scores[seat] === 0
  const voted = ready.includes(seat)
  const summaryText = watching
    ? '관전'
    : out
      ? '탈락 · 관전 중'
      : bust
        ? '파산'
        : text[verdict(frame, seat)]
  return (
    <>
      {celebrate && <Confetti />}
      {summary?.id === id && (summary.streak >= 3 || summary.stopped) && (
        <div key={id} className="suite-streak">
          <Flame />
          {summary.stopped ? summary.stopped + ' 연승 저지!' : summary.streak + '연승!'}
        </div>
      )}
      {shown && (
        <Dialog title={title} close={dismiss}>
          <div className={'verdict' + (bust ? ' bankrupt' : '')}>
            {bust ? <ShieldOff /> : celebrate ? <Crown /> : null}
            <strong>
              {summaryText}
              {summary?.gain ? '  ' + (summary.gain > 0 ? '+' : '') + summary.gain + '칩' : ''}
            </strong>
          </div>
          <p className="suite-detail">{result.detail}</p>
          {details}
          <div className="placements">
            {players.map((p, i) => {
              const points = result.scores[i],
                won = result.winners.includes(i)
              return (
                <div key={i}>
                  <span>
                    {won ? '♛ ' : ''}
                    {game === 'bridge' && (i < 2 ? 'A팀 · ' : 'B팀 · ')}
                    {p.name}
                    {seat === i ? ' (나)' : ''}
                  </span>
                  <b>
                    {partyHands.includes(game)
                      ? won
                        ? '승리'
                        : '남은 카드 ' + Math.abs(points) + '장'
                      : chipGames.includes(game)
                        ? points
                          ? points.toLocaleString() + '칩'
                          : '파산'
                        : ['survival', 'bomb'].includes(game)
                          ? '생명 ' + points
                          : points + (game === 'market' ? 'G' : '점')}
                  </b>
                </div>
              )
            })}
          </div>
          {!watching && (
            <button className="primary" disabled={!!frame.pause || voted} onClick={advance}>
              {!result.final
                ? '다음 라운드'
                : online
                  ? (voted ? '친구 동의 대기' : '재대결 신청') +
                    ' · ' +
                    ready.length +
                    '/' +
                    (frame.humans ?? players.length)
                  : '다시 도전'}
            </button>
          )}
          {change && (
            <button className="secondary" onClick={change}>
              같은 방에서 게임 변경
            </button>
          )}
          {result.final && (
            <button className="secondary" onClick={exit}>
              로비로 돌아가기
            </button>
          )}
        </Dialog>
      )}
    </>
  )
}
