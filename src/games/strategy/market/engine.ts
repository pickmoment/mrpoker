import { SUITS } from '../../blackjack/engine/types'
import type { Play } from '../plays'
import {
  cardText,
  deck,
  leaders,
  noNext,
  randomInt,
  seats,
  type Card,
  type Engine,
} from '../../originals/shared'

type Suit = Card['suit']
type Prices = Record<Suit, number>
export const names = { S: '♠ 무기', H: '♥ 식량', D: '♦ 보석', C: '♣ 목재' }
export const power = (c: Card) => Math.ceil(c.rank / 5)
export const limitPrice = (n: number) => Math.min(12, Math.max(1, n))

interface Account {
  cash: number
  secret: Card[]
  open: Card[]
}
interface Market {
  round: number
  turn: number
  accounts: Account[]
  hands: Card[][]
  prices: Prices
  history: Prices[]
  plays: Play[]
  closing: (number | null)[]
  lastActor: number
  label: string
  done: boolean
}
export type View = Omit<Market, 'hands'> & {
  hand: Card[]
  revealed: Card[]
  submitted: boolean[]
}
type Action =
  | { type: 'pump' | 'dump' | 'buy'; card: number }
  | { type: 'sell'; card: number; suit: Suit; count: number }

export function owned(account: Account, suit: Suit) {
  return [...account.open, ...account.secret].filter((c) => c.suit === suit)
}
export function value(account: Account, prices: Prices) {
  return [...account.open, ...account.secret].reduce((total, c) => total + prices[c.suit], account.cash)
}
function project(s: Market, seat: number): View {
  const { hands, accounts, closing, ...publicState } = s
  return {
    ...publicState,
    accounts: accounts.map((a, i) => (s.done || i === seat ? a : { ...a, secret: [] })),
    hand: s.done ? [] : (hands[seat] ?? []),
    submitted: closing.map((n) => n !== null),
    closing: closing.map((n, i) => (s.done || seat === i ? n : null)),
    revealed: s.done ? hands.map((h) => h[0]) : [],
  }
}
function active(s: Market, seat: number) {
  return (
    !s.done && Number.isInteger(seat) && s.closing[seat] === null && (s.round === 6 || seat === s.turn)
  )
}
function closeMarket(s: Market, seat: number, change: number): Market {
  const closing = s.closing.map((n, i) => (i === seat ? change : n))
  if (closing.includes(null)) return { ...s, closing, lastActor: seat, label: '마감 주문 확정' }
  // Apply the bounds only once. The order in which players submitted cannot affect prices.
  const prices = { ...s.prices }
  s.hands.forEach(([card], i) => {
    prices[card.suit] += closing[i]!
  })
  for (const suit of SUITS) prices[suit] = limitPrice(prices[suit])
  return {
    ...s,
    prices,
    history: [...s.history, prices],
    plays: [
      ...(s.plays ?? []),
      ...s.hands.map(([card], actor): Play => ({
        kind: 'close',
        actor,
        stage: s.round,
        target: card.suit,
        card,
        change: closing[actor]!,
      })),
    ],
    closing,
    lastActor: -1,
    done: true,
    label: '거래 마감 · 비밀 자산 공개',
  }
}

function move(s: Market, seat: number, a: Action): Market {
  if (!active(s, seat) || !Number.isInteger(a?.card)) return s
  const card = s.hands[seat][a.card]
  if (!card) return s
  const change = a.type === 'pump' ? power(card) : a.type === 'dump' ? -power(card) : 0
  if (s.round === 6) return change ? closeMarket(s, seat, change) : s

  const me = { ...s.accounts[seat] }
  const prices = { ...s.prices }
  const price = prices[card.suit]
  const base = { actor: seat, stage: s.round, card, target: card.suit }
  let play: Play
  let label = cardText(card) + ' · '
  switch (a.type) {
    case 'buy':
      if (price > me.cash) return s
      me.cash -= price
      me.open = [...me.open, card]
      play = { ...base, kind: 'buy', price }
      label += names[card.suit] + ' 1주 매수 −' + price + 'G'
      break
    case 'sell': {
      if (!SUITS.includes(a.suit) || !Number.isInteger(a.count) || a.count < 1) return s
      // Sell face-up shares first so an identical transaction keeps private cards concealed.
      const sold = owned(me, a.suit).slice(0, a.count)
      if (sold.length !== a.count) return s
      const revenue = prices[a.suit] * a.count
      me.open = me.open.filter((c) => !sold.includes(c))
      me.secret = me.secret.filter((c) => !sold.includes(c))
      me.cash += revenue
      play = { ...base, kind: 'sell', target: a.suit, price: prices[a.suit], sold }
      label =
        names[a.suit] +
        ' ' +
        sold.length +
        '주 매도 +' +
        revenue +
        'G · ' +
        sold.map(cardText).join(' ')
      break
    }
    case 'pump':
    case 'dump':
      prices[card.suit] = limitPrice(price + change)
      play = { ...base, kind: a.type, before: price, after: prices[card.suit] }
      label +=
        names[card.suit] + (change > 0 ? ' 상승 ' : ' 하락 ') + price + ' → ' + prices[card.suit] + 'G'
      break
    default:
      return s
  }
  const n = s.hands.length
  const next = (seat + 1) % n
  const start = next === (s.round - 1) % n
  const round = start ? s.round + 1 : s.round
  return {
    ...s,
    prices,
    history: [...s.history, prices],
    plays: [...(s.plays ?? []), play],
    round,
    label,
    lastActor: seat,
    turn: round === 6 ? -1 : start ? (next + 1) % n : next,
    hands: s.hands.map((hand, i) => (i === seat ? hand.filter((_, j) => j !== a.card) : hand)),
    accounts: s.accounts.map((acc, i) => (i === seat ? me : acc)),
  }
}

// Evaluate known holdings only. Buy cheap shares before playing stronger cards of that suit,
// and lock in profits when exposed shares have little upside left.
function choose(v: View, seat: number): Action {
  const me = v.accounts[seat]
  const choices: { action: Action; score: number }[] = []
  function consider(action: Action, score: number) {
    choices.push({ action, score: score + randomInt(80) / 100 })
  }
  for (const suit of SUITS) {
    const price = v.prices[suit]
    const ours = owned(me, suit).length
    const rival = Math.max(...v.accounts.map((p, i) => (i === seat ? 0 : owned(p, suit).length)))
    const supply = v.hand.reduce((n, c) => n + (c.suit === suit ? power(c) : 0), 0)
    v.hand.forEach((c, card) => {
      if (c.suit !== suit) return
      const up = v.round === 6 ? power(c) : Math.min(12 - price, power(c))
      const down = v.round === 6 ? power(c) : Math.min(price - 1, power(c))
      const edge = ours - Math.max(0.35, rival * 0.8)
      consider({ type: 'pump', card }, up * edge)
      consider({ type: 'dump', card }, -down * edge)
      if (v.round !== 6 && price <= me.cash) {
        const future = Math.min(12 - price, supply - power(c))
        consider({ type: 'buy', card }, future * 1.25 + (5 - price) * 0.25 - power(c) * 0.2)
      }
    })
    if (v.round !== 6 && ours && price >= 8) {
      const cost = v.hand.map((c) => power(c) * (1 + owned(me, c.suit).length))
      const card = cost.indexOf(Math.min(...cost))
      consider({ type: 'sell', card, suit, count: ours }, ours * (price - 7) * 0.65 - supply * 0.6)
    }
  }
  return choices.reduce((a, b) => (a.score > b.score ? a : b)).action
}

export const engine: Engine<Market, View, Action> = {
  id: 'market',
  min: 3,
  max: 5,
  create(n) {
    const pile = deck()
    const prices = { S: 5, H: 5, D: 5, C: 5 }
    return {
      round: 1,
      turn: 0,
      prices,
      history: [prices],
      plays: [],
      done: false,
      lastActor: -1,
      label: '시장 개장 · 전 종목 5G',
      accounts: seats(n, () => ({ cash: 15, open: [], secret: pile.splice(0, 2) })),
      hands: seats(n, () => pile.splice(0, 6)),
      closing: seats(n, () => null),
    }
  },
  project,
  move,
  bot(s, seat) {
    return active(s, seat) ? choose(project(s, seat), seat) : null
  },
  info(s) {
    const { round, label } = s
    if (!s.done) return { round, label }
    const scores = s.accounts.map((a) => value(a, s.prices))
    const winners = leaders(scores)
    return {
      round,
      label,
      result: {
        winners,
        scores,
        final: true,
        detail: '거래 마감 · 최고 총자산 ' + Math.max(...scores) + 'G',
      },
    }
  },
  next: noNext,
}
