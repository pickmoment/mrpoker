import { canAct, deck, randomInt, seats, type Card, type Engine } from './shared'

export type Side = 'player' | 'banker' | 'tie'
export const sideNames = { player: '플레이어', banker: '뱅커', tie: '타이' }
interface Bet {
  side: Side
  amount: number
}
type Action = { type: 'bet' } & Bet
export interface Baccarat {
  round: number
  chips: number[]
  unit: number
  bets: (Bet | null)[]
  player: Card[]
  banker: Card[]
  pile: Card[]
  nextAt: number
  result: Side | null
  delta: number[]
  road: Side[]
}
export type BaccaratView = Omit<Baccarat, 'pile' | 'nextAt'> & {
  dealing: boolean
  submitted: boolean[]
}
export const pip = (c: Card) => (c.rank >= 10 ? 0 : c.rank)
export const total = (cards: Card[]) => cards.reduce((n, c) => n + pip(c), 0) % 10

// Banco tableau. A null third card means the player stood.
export function bankerDraws(points: number, third: number | null) {
  if (third === null) return points <= 5
  if (points <= 2) return true
  if (points === 3) return third !== 8
  if (points === 4) return third >= 2 && third <= 7
  if (points === 5) return third >= 4 && third <= 7
  return points === 6 && (third === 6 || third === 7)
}

function recipient(s: Baccarat): 'player' | 'banker' | null {
  const p = s.player.length,
    b = s.banker.length
  if (p < 2 || b < 2) return p === b ? 'player' : 'banker'
  if (b === 3) return null
  const player = total(s.player),
    banker = total(s.banker)
  if (p === 2) {
    if (player >= 8 || banker >= 8) return null
    if (player <= 5) return 'player'
  }
  return bankerDraws(banker, p === 3 ? pip(s.player[2]) : null) ? 'banker' : null
}

function deal(s: Baccarat, now: number): Baccarat {
  const side = recipient(s)
  if (!side) {
    const diff = total(s.player) - total(s.banker)
    const result = diff === 0 ? 'tie' : diff > 0 ? 'player' : 'banker'
    const delta = s.bets.map((b) => {
      const { amount, side } = b!
      if (side !== result) return result === 'tie' ? 0 : -amount
      return side === 'player' ? amount : side === 'tie' ? amount * 8 : Math.floor((amount * 95) / 100)
    })
    return {
      ...s,
      result,
      delta,
      nextAt: 0,
      road: [...s.road, result as Side].slice(-12),
      chips: s.chips.map((n, i) => n + delta[i]),
    }
  }
  const pile = s.pile.slice()
  return { ...s, [side]: [...s[side], pile.pop()!], pile, nextAt: now + 480 }
}

export const baccarat: Engine<Baccarat, BaccaratView, Action> = {
  id: 'baccarat',
  min: 2,
  max: 6,
  create(n, rules) {
    return {
      round: 1,
      unit: rules.stake,
      bets: seats(n, () => null),
      chips: seats(n, () => rules.stack),
      player: [],
      banker: [],
      pile: deck(),
      nextAt: 0,
      result: null,
      delta: seats(n, () => 0),
      road: [],
    }
  },
  project(s, seat) {
    return {
      round: s.round,
      unit: s.unit,
      bets: s.bets.map((b, i) => (i === seat || s.nextAt || s.result ? b : null)),
      submitted: s.bets.map(Boolean),
      chips: s.chips,
      player: s.player,
      banker: s.banker,
      result: s.result,
      dealing: !!s.nextAt,
      delta: s.delta,
      road: s.road,
    }
  },
  move(s, seat, a) {
    if (
      !canAct(s.bets, seat) ||
      a?.type !== 'bet' ||
      !['banker', 'player', 'tie'].includes(a.side) ||
      !Number.isSafeInteger(a.amount) ||
      a.amount < 1 ||
      a.amount > s.chips[seat] ||
      (a.amount !== s.chips[seat] && a.amount % s.unit !== 0)
    )
      return s
    const bets = s.bets.map((b, i) => (i === seat ? { amount: a.amount, side: a.side } : b))
    return { ...s, bets, nextAt: bets.every(Boolean) ? Date.now() + 320 : 0 }
  },
  tick: (s, now) => (!s.nextAt || now < s.nextAt ? s : deal(s, now)),
  bot(s, seat) {
    if (!canAct(s.bets, seat)) return null
    const roll = randomInt(12)
    return {
      type: 'bet',
      side: roll < 5 ? 'player' : roll < 11 ? 'banker' : 'tie',
      amount: Math.min(s.chips[seat], s.unit * (1 + randomInt(3))),
    }
  },
  info(s) {
    if (!s.result) return { round: s.round, label: s.nextAt ? '딜러가 카드를 나눕니다' : '베팅 선택' }
    const detail = sideNames[s.result] + ' · ' + total(s.player) + ' : ' + total(s.banker)
    return {
      round: s.round,
      label: detail,
      result: {
        winners: s.delta.flatMap((d, i) => (d > 0 ? [i] : [])),
        scores: s.chips,
        final: s.chips.includes(0),
        detail,
      },
    }
  },
  next(s) {
    if (!s.result || s.chips.includes(0)) return s
    return {
      ...s,
      round: s.round + 1,
      bets: s.bets.map(() => null),
      delta: s.delta.map(() => 0),
      player: [],
      banker: [],
      result: null,
      pile: deck(),
    }
  },
}
