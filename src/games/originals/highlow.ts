import { canAct, deck, leaders, randomInt, seats, rankText, type Card, type Engine } from './shared'

export type Direction = 'high' | 'low' | 'equal'
export const arrows = { high: '하이', low: '로우', equal: '같음' }
interface Prediction {
  direction: Direction
  boost: boolean
}
type Guess = { type: 'guess' } & Prediction
export interface HighLow {
  round: number
  score: number[]
  streaks: number[]
  trail: Card[]
  picks: (Prediction | null)[]
  pile: Card[]
  reveal: Card | null
  delta: number[]
}
export type HighLowView = Omit<HighLow, 'pile'> & { submitted: boolean[] }
export const target = 5
export function compare(first: Card, second: Card): Direction {
  return first.rank < second.rank ? 'high' : first.rank > second.rank ? 'low' : 'equal'
}
function over(s: HighLow) {
  return !s.pile.length || (Math.max(...s.score) >= target && leaders(s.score).length === 1)
}
function resolve(s: HighLow): HighLow {
  const pile = s.pile.slice()
  const reveal = pile.pop()!
  const answer = compare(s.trail.at(-1)!, reveal)
  const streaks = s.streaks.map((n, i) => (s.picks[i]!.direction === answer ? n + 1 : 0))
  const delta = s.picks.map((p, i) => {
    if (p!.direction !== answer) return p!.boost && s.score[i] > 0 ? -1 : 0
    if (answer === 'equal') return 5
    return (p!.boost ? 2 : 1) + Number(streaks[i] >= 3)
  })
  return { ...s, pile, reveal, streaks, delta, score: s.score.map((v, i) => v + delta[i]) }
}

export const highlow: Engine<HighLow, HighLowView, Guess> = {
  id: 'highlow',
  min: 2,
  max: 6,
  create(n) {
    const pile = deck()
    return {
      round: 1,
      score: seats(n, () => 0),
      streaks: seats(n, () => 0),
      trail: [pile.pop()!],
      picks: seats(n, () => null),
      pile,
      reveal: null,
      delta: seats(n, () => 0),
    }
  },
  project(s, seat) {
    return {
      round: s.round,
      score: s.score,
      streaks: s.streaks,
      trail: s.trail,
      reveal: s.reveal,
      delta: s.delta,
      picks: s.picks.map((p, i) => (s.reveal || i === seat ? p : null)),
      submitted: s.picks.map(Boolean),
    }
  },
  move(s, seat, a) {
    if (
      !canAct(s.picks, seat) ||
      a?.type !== 'guess' ||
      !['low', 'high', 'equal'].includes(a.direction) ||
      typeof a.boost !== 'boolean' ||
      (a.boost && (!s.score[seat] || a.direction === 'equal'))
    )
      return s
    const next = {
      ...s,
      picks: s.picks.map((p, i) => (i === seat ? { direction: a.direction, boost: a.boost } : p)),
    }
    return next.picks.every(Boolean) ? resolve(next) : next
  },
  bot(s, seat) {
    if (!canAct(s.picks, seat)) return null
    const rank = s.trail.at(-1)!.rank
    const high = rank === 7 ? randomInt(2) === 1 : rank < 7
    const direction = randomInt(28) === 1 ? 'equal' : high ? 'high' : 'low'
    return {
      type: 'guess',
      direction,
      boost:
        direction !== 'equal' && s.score[seat] > 0 && (Math.abs(rank - 7) >= 4 || randomInt(3) === 0),
    }
  },
  next(s) {
    if (!s.reveal || over(s)) return s
    return {
      ...s,
      round: s.round + 1,
      reveal: null,
      trail: [...s.trail, s.reveal].slice(-6),
      delta: s.delta.map(() => 0),
      picks: s.picks.map(() => null),
    }
  },
  info(s) {
    if (!s.reveal) return { round: s.round, label: '다음 숫자 예측' }
    const last = s.trail.at(-1)!
    const detail = rankText(last) + ' → ' + rankText(s.reveal) + ' · ' + arrows[compare(last, s.reveal)]
    const final = over(s)
    return {
      round: s.round,
      label: detail,
      result: {
        winners: final ? leaders(s.score) : s.delta.flatMap((n, i) => (n > 0 ? [i] : [])),
        scores: s.score,
        final,
        detail,
      },
    }
  },
}
