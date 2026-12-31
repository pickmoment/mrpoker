import type { Rules } from '../../suite/types'
import { rankPoker } from '../poker/rank'
import { canAct, deck, indices, leaders, seats, type Card, type Engine } from './shared'

export interface Survival {
  round: number
  seconds: number
  deadline: number
  maxSwap: number
  hands: Card[][]
  lives: number[]
  requests: (number[] | null)[]
  lost: number[] | null
  remaining: Card[]
}
export type SurvivalView = Omit<Survival, 'remaining' | 'requests'> & {
  submitted: boolean[]
  swaps: number[]
}
type Exchange = { type: 'swap'; cards: number[] }

function deal(lives: number[], seconds: number, round: number): Survival {
  const pile = deck()
  const hands = lives.map((n) => (n > 0 ? pile.splice(0, 5) : []))
  const maxSwap = Math.min(5, Math.floor(pile.length / lives.filter(Boolean).length))
  return {
    round,
    seconds,
    deadline: Date.now() + seconds * 1000,
    maxSwap,
    hands,
    lives,
    remaining: pile,
    requests: lives.map((n) => (n ? null : [])),
    lost: null,
  }
}

function resolve(s: Survival): Survival {
  const pile = s.remaining.slice()
  const hands = s.hands.map((hand, i) =>
    hand.map((c, k) => (s.requests[i]?.includes(k) ? pile.pop()! : c)),
  )
  const values = hands.map((hand) => (hand.length ? rankPoker(hand).value : Infinity))
  const low = Math.min(...values)
  const lost = values.every((v) => v === Infinity || v === low)
    ? []
    : values.flatMap((n, i) => (n === low ? [i] : []))
  return {
    ...s,
    hands,
    lost,
    remaining: [],
    requests: s.requests.map((r) => r ?? []),
    lives: s.lives.map((n, i) => n - Number(lost.includes(i))),
  }
}

export const survival: Engine<Survival, SurvivalView, Exchange> = {
  id: 'survival',
  min: 2,
  max: 8,
  create(count: number, rules: Rules) {
    return deal(
      seats(count, () => rules.lives),
      rules.seconds,
      1,
    )
  },
  project(s, seat) {
    return {
      round: s.round,
      seconds: s.seconds,
      deadline: s.deadline,
      maxSwap: s.maxSwap,
      lives: s.lives,
      lost: s.lost,
      hands: s.hands.map((hand, i) => (s.lost !== null || i === seat ? hand : [])),
      submitted: s.requests.map((r) => r !== null),
      swaps: s.requests.map((r, i) => (i === seat || s.lost !== null ? (r?.length ?? 0) : 0)),
    }
  },
  move(s, seat, a) {
    if (s.lost || !canAct(s.requests, seat) || a?.type !== 'swap' || !indices(a.cards, 5, s.maxSwap))
      return s
    if (Date.now() >= s.deadline) return resolve(s)
    const requests = s.requests.map((r, i) => (i === seat ? a.cards.slice() : r))
    const next = { ...s, requests }
    return requests.every(Boolean) ? resolve(next) : next
  },
  tick: (s, now) => (s.lost === null && now >= s.deadline ? resolve(s) : s),
  bot(s, seat) {
    if (s.lost || !canAct(s.requests, seat)) return null
    const hand = s.hands[seat]
    const made = rankPoker(hand).category
    if (made >= 4) return { type: 'swap', cards: [] }
    const suited = hand.find((c) => hand.filter((x) => x.suit === c.suit).length === 4)?.suit
    const kickers = hand
      .map((c, i) => ({ i, c }))
      .filter(({ c }) =>
        suited ? c.suit !== suited : hand.filter((x) => x.rank === c.rank).length === 1,
      )
      .sort((a, b) => (a.c.rank === 1 ? 14 : a.c.rank) - (b.c.rank === 1 ? 14 : b.c.rank))
    const n = suited || made ? kickers.length : 3
    return { type: 'swap', cards: kickers.slice(0, Math.min(n, s.maxSwap)).map((x) => x.i) }
  },
  info(s) {
    if (!s.lost)
      return {
        round: s.round,
        label: '교환 선택 · ' + s.requests.filter((r, i) => r && s.lives[i]).length + '명 확정',
      }
    const values = s.hands.map((h) => (h.length ? rankPoker(h).value : -1))
    const final = s.lives.filter(Boolean).length === 1
    const winners = leaders(final ? s.lives : values)
    const detail = final
      ? '최후의 생존자'
      : s.lost.length
        ? '최하위 ' + s.lost.length + '명 생명 −1'
        : '전원 동률 · 생명 유지'
    return { round: s.round, label: detail, result: { winners, scores: s.lives, final, detail } }
  },
  next: (s) =>
    s.lost && s.lives.filter(Boolean).length > 1 ? deal(s.lives, s.seconds, s.round + 1) : s,
}
