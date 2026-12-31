import { rankPoker } from '../poker/rank'
import {
  canAct,
  deck,
  indices,
  leaders,
  noNext,
  randomInt,
  seats,
  type Card,
  type Engine,
} from './shared'

export interface Duel {
  hands: Card[][]
  choices: (number[] | null)[]
  opened: number
  revealAt: number
  extra: Card[][]
  points: number[]
  done: boolean
}
export type DuelView = Omit<Duel, 'hands' | 'choices' | 'revealAt'> & {
  submitted: boolean[]
  mine: Card[]
  rows: Card[][][]
}
type Choose = { type: 'choose'; cards: number[] }

function halves(cards: Card[], picked: number[]) {
  return [cards.filter((_, i) => picked.includes(i)), cards.filter((_, i) => !picked.includes(i))]
}

// Compare the two lanes independently. Aim to keep the weaker hand competitive.
export function suggest(cards: Card[]) {
  let best: number[] = []
  let score = -1
  for (let mask = 1; mask < 512; mask++) {
    const idx = cards.flatMap((_, i) => (mask & (1 << i) ? [i] : []))
    if (idx.length !== 5) continue
    const [a, b] = halves(cards, idx).map((h) => rankPoker(h).value)
    const value = Math.min(a, b) + Math.max(a, b) * 0.32
    if (value > score) {
      score = value
      best = idx
    }
  }
  return best
}

function reveal(s: Duel, now: number): Duel {
  const lanes = s.hands.map((h, i) => halves(h, s.choices[i]!)[s.opened])
  const score = lanes.map((hand) => rankPoker(hand).value)
  const top = leaders(score)
  const points = s.points.map((n, i) => n + Number(top.length === 1 && top[0] === i))
  const opened = s.opened + 1
  const done = opened === 2 && points[0] !== points[1]
  return { ...s, opened, done, points, revealAt: now + 1900 }
}

export const duel: Engine<Duel, DuelView, Choose> = {
  id: 'duel',
  min: 2,
  max: 2,
  create() {
    const pile = deck()
    return {
      hands: [pile.slice(0, 10), pile.slice(10, 20)],
      choices: [null, null],
      opened: 0,
      revealAt: 0,
      extra: [],
      points: [0, 0],
      done: false,
    }
  },
  project(s, seat) {
    const own = s.hands[seat]
    const rows = s.hands.map((h, i) =>
      s.choices[i] ? halves(h, s.choices[i]!).slice(0, i === seat ? 2 : s.opened) : [],
    )
    return {
      mine: own && !s.choices[seat] ? own : [],
      rows,
      submitted: s.choices.map(Boolean),
      done: s.done,
      points: s.points,
      extra: s.extra,
      opened: s.opened,
    }
  },
  move(s, seat, a) {
    if (
      !canAct(s.choices, seat) ||
      a?.type !== 'choose' ||
      !indices(a.cards, 10, 5) ||
      a.cards.length !== 5
    )
      return s
    const choices = s.choices.map((v, i) => (i === seat ? a.cards.slice() : v))
    const next = { ...s, choices }
    return choices.every(Boolean) ? reveal(next, Date.now()) : next
  },
  tick(s, now) {
    if (s.done || !s.opened || now < s.revealAt) return s
    if (s.opened === 1) return reveal(s, now)
    const fresh = deck().filter(
      (c) => !s.hands.flat().some((x) => x.rank === c.rank && x.suit === c.suit),
    )
    const extra = [fresh.slice(0, 5), fresh.slice(5, 10)]
    const top = leaders(extra.map((h) => rankPoker(h).value))
    return {
      ...s,
      extra,
      done: true,
      points: s.points.map((n, i) => n + Number(top.length === 1 && top[0] === i)),
    }
  },
  bot(s, seat) {
    if (!canAct(s.choices, seat)) return null
    const cards = suggest(s.hands[seat])
    return {
      type: 'choose',
      cards: randomInt(2) ? cards : seats(10, (i) => i).filter((i) => !cards.includes(i)),
    }
  },
  info(s) {
    const detail = (s.extra.length ? '연장전 · ' : '') + s.points.join(' : ')
    if (s.done)
      return {
        round: 1,
        label: detail,
        result: { winners: leaders(s.points), scores: s.points, final: true, detail },
      }
    return {
      round: 1,
      label: s.opened === 2 ? '연장전 준비' : s.opened === 1 ? '첫 번째 패 공개' : '두 패 나누기',
    }
  },
  next: noNext,
}
