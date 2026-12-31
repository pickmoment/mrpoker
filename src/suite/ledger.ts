import type { Frame } from './desk'
import type { PluginId } from './types'
import type { Profile } from '../profile'

export interface Step {
  view: unknown
  label: string
}
export interface Clip {
  id: string
  game: PluginId
  seat: number
  players: Profile[]
  steps: Step[]
}
export type Verdict = 'win' | 'tie' | 'lose'
export const text = { win: '승리', tie: '무승부', lose: '패배' }
export const chipGames = ['indian', 'blackjack', 'holdem', 'seven', 'badugi', 'baccarat']
export const partyHands = ['onecard', 'bluff', 'bigtwo', 'speed']
export interface Summary {
  id: string
  match: string
  game: PluginId
  round: number
  verdict: Verdict
  detail: string
  online: boolean
  at: number
  streak: number
  stopped: string
  gain: number
  score: number
}
export interface Counts {
  win: number
  tie: number
  lose: number
  best: number
  streak: number
  record: number
  recoveries: number
}
export interface Ledger {
  rounds: Summary[]
  games: Partial<Record<PluginId, Counts>>
  friends: Record<string, Counts>
  current: { id: string; runs: number[]; stats: Counts; low: boolean }
}
export const empty = (): Counts => ({
  win: 0,
  tie: 0,
  lose: 0,
  best: 0,
  streak: 0,
  record: 0,
  recoveries: 0,
})
export const freshBook = (): Ledger => ({
  rounds: [],
  games: {},
  friends: {},
  current: { id: '', runs: [], stats: empty(), low: false },
})
function count(stats: Counts, verdict: Verdict, gain: number) {
  stats[verdict]++
  stats.best = Math.max(stats.best, gain)
  stats.streak = verdict === 'win' ? stats.streak + 1 : 0
  stats.record = Math.max(stats.record, stats.streak)
}
export function gain(frame: Frame, i: number) {
  const { game, view, info } = frame
  if (game === 'indian') {
    const { winner, bets } = (view as { game: { winner: number | null; bets: number[] } }).game
    return winner === null ? 0 : winner === i ? bets[1 - i] : -bets[i]
  }
  if (game === 'blackjack') return (view as { players: { net: number }[] }).players[i].net
  if (game === 'baccarat') return (view as { delta: number[] }).delta[i]
  if (chipGames.includes(game)) {
    const { paid, total } = (view as { players: { paid: number; total: number }[] }).players[i]
    return paid - total
  }
  return info?.result?.winners.includes(i) ? 1 : 0
}
export function eliminated(f: Frame, i: number) {
  if (i < 0) return true
  if (['holdem', 'seven', 'badugi'].includes(f.game))
    return !(f.view as { players: { hand: unknown[] }[] }).players[i].hand.length
  if (f.game === 'survival') return !(f.view as { hands: unknown[][] }).hands[i].length
  if (f.game === 'bomb') {
    const { lives, lastActor } = f.view as { lives: number[]; lastActor: number }
    return !lives[i] && !(f.info?.result && lastActor === i)
  }
  return false
}
export function verdict(frame: Frame, i: number): Verdict {
  const result = frame.info!.result!
  if (chipGames.includes(frame.game)) {
    const net = gain(frame, i)
    return net === 0 ? 'tie' : net > 0 ? 'win' : 'lose'
  }
  if (frame.game === 'highlow' && !result.final) return result.winners.includes(i) ? 'win' : 'lose'
  if (frame.game === 'survival' && !(frame.view as { lost: number[] }).lost.length) return 'tie'
  if (result.winners.length === frame.players.length || !result.winners.length) return 'tie'
  return result.winners.includes(i) ? 'win' : 'lose'
}
export const keyOf = (frame: Frame) => frame.match + '-' + frame.info?.round + '-' + frame.seat
export function account(book: Ledger, f: Frame, online: boolean) {
  const { players, match, seat, game, info } = f
  if (!info?.result || eliminated(f, seat)) return
  const id = keyOf(f)
  const prior = book.rounds.find((r) => r.id === id)
  if (prior) return prior
  const results = players.map((_, i) => verdict(f, i))
  const mine = results[seat]
  const net = chipGames.includes(game) ? gain(f, seat) : 0
  const score = info.result.scores[seat]
  if (book.current.id !== match) book.current = { id: match, runs: [], stats: empty(), low: false }
  const current = book.current
  const stopped = players
    .filter(
      (_, i) => !eliminated(f, i) && mine === 'win' && results[i] === 'lose' && current.runs[i] >= 3,
    )
    .map((p) => p.name)
    .join(', ')
  current.runs = results.map((r, i) => (r === 'win' ? (current.runs[i] ?? 0) + 1 : 0))
  const stats = (book.games[game] ??= empty())
  count(stats, mine, net)
  count(current.stats, mine, net)
  if (chipGames.includes(game)) {
    if (current.low && score >= f.rules.stack) {
      current.stats.recoveries++
      stats.recoveries++
      current.low = false
    }
    if (score <= f.rules.stack / 5) current.low = true
  }
  if (online)
    players.forEach((p, i) => {
      if (i === seat || eliminated(f, i)) return
      if (i >= (f.humans ?? players.length) || (game === 'bridge' && (i ^ 1) === seat)) return
      const friend = (book.friends['@' + p.name] ??= empty())
      const diff = chipGames.includes(game)
        ? net - gain(f, i)
        : Number(mine === 'win') - Number(results[i] === 'win')
      count(friend, diff > 0 ? 'win' : diff < 0 ? 'lose' : 'tie', net)
    })
  const round: Summary = {
    id,
    game,
    match,
    online,
    round: info.round,
    verdict: mine,
    detail: info.result.detail,
    at: Date.now(),
    streak: current.stats.streak,
    stopped,
    gain: net,
    score,
  }
  book.rounds = [round, ...book.rounds].slice(0, 100)
  return round
}
const key = 'poker.records.3'
let memory = freshBook(),
  clips: Clip[] = []
function read<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback
  } catch {
    return fallback
  }
}
export function readBook() {
  const data = read(key, memory)
  return Array.isArray(data.rounds) && data.games && data.friends && data.current ? data : freshBook()
}
export function readClips() {
  const data = read(key + '.clips', clips)
  return Array.isArray(data) ? data : []
}
export function saveResult(f: Frame, online: boolean, steps: Step[]) {
  const book = readBook()
  const round = account(book, f, online)
  if (!round) return
  memory = book
  try {
    localStorage.setItem(key, JSON.stringify(book))
  } catch {
    /* memory only */
  }
  if (steps.length > 1) {
    const clip = { game: f.game, id: round.id, players: f.players, seat: f.seat, steps }
    clips = [clip, ...readClips().filter((c) => c.id !== clip.id)].slice(0, 8)
    while (clips.length) {
      try {
        const raw = JSON.stringify(clips)
        if (raw.length < 1100000) {
          localStorage.setItem(key + '.clips', raw)
          break
        }
      } catch {
        /* release oldest replay */
      }
      clips.pop()
    }
  }
  return round
}
