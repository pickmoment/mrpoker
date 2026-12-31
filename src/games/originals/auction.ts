import { rankPoker } from '../poker/rank'
import { canAct, deck, leaders, noNext, randomInt, seats, type Card, type Engine } from './shared'

export interface Auction {
  lot: number
  balance: number[]
  hands: Card[][]
  sale: Card
  pile: Card[]
  bids: (number | null)[]
  winner: number
  closeAt: number
  done: boolean
}
export type AuctionView = Omit<Auction, 'pile' | 'bids' | 'closeAt'> & {
  bids: (number | null)[]
  submitted: boolean[]
}
type Bid = { type: 'bid'; amount: number }
export function priority(s: Auction | AuctionView) {
  return (s.lot - 1) % s.balance.length
}

function award(s: Auction, now: number): Auction {
  const start = priority(s)
  const order = s.balance
    .map((_, i) => (start + i) % s.balance.length)
    .filter((i) => s.hands[i].length < 5)
  const winner = order.reduce((best, i) => (s.bids[i]! > s.bids[best]! ? i : best))
  const hands = s.hands.map((hand, i) => (i === winner ? [...hand, s.sale] : hand))
  const balance = s.balance.map((n, i) => (i === winner ? n - s.bids[i]! : n))
  return { ...s, winner, hands, balance, closeAt: now + 1350, done: hands.every((h) => h.length === 5) }
}

function nextLot(s: Auction, now: number): Auction {
  const pile = s.pile.slice()
  const pending = s.hands.filter((h) => h.length < 5).length
  // Uncontested last lots are free. Existing full hands never participate.
  const bids = s.hands.map((h, i) => (h.length === 5 || pending === 1 || !s.balance[i] ? 0 : null))
  const next = { ...s, pile, sale: pile.pop()!, lot: s.lot + 1, bids, winner: -1 }
  return bids.includes(null) ? next : award(next, now)
}

export const auction: Engine<Auction, AuctionView, Bid> = {
  id: 'auction',
  min: 2,
  max: 6,
  create(n, rules) {
    const pile = deck()
    return {
      lot: 1,
      balance: seats(n, () => rules.stack),
      hands: seats(n, () => []),
      sale: pile.pop()!,
      pile,
      bids: seats(n, () => null),
      winner: -1,
      closeAt: 0,
      done: false,
    }
  },
  project(s, seat) {
    return {
      lot: s.lot,
      balance: s.balance,
      hands: s.hands,
      sale: s.sale,
      winner: s.winner,
      done: s.done,
      submitted: s.bids.map((b) => b !== null),
      bids: s.bids.map((b, i) => (s.winner >= 0 || i === seat ? b : null)),
    }
  },
  move(s, seat, a) {
    if (
      s.winner >= 0 ||
      !canAct(s.bids, seat) ||
      a?.type !== 'bid' ||
      !Number.isSafeInteger(a.amount) ||
      a.amount < 0 ||
      a.amount > s.balance[seat]
    )
      return s
    const next = { ...s, bids: s.bids.map((n, i) => (i === seat ? a.amount : n)) }
    return next.bids.includes(null) ? next : award(next, Date.now())
  },
  tick: (s, now) => (s.done || s.winner < 0 || now < s.closeAt ? s : nextLot(s, now)),
  bot(s, seat) {
    if (!canAct(s.bids, seat)) return null
    const hand = s.hands[seat]
    const pair = hand.some((c) => c.rank === s.sale.rank)
    const suited = hand.length >= 2 && hand.every((c) => c.suit === s.sale.suit)
    const premium = s.sale.rank === 1 || s.sale.rank > 10
    const weight = pair || suited ? 1.6 : premium ? 1 : 0.45
    const value = (s.balance[seat] / (5 - hand.length)) * weight * (0.5 + randomInt(100) / 100)
    return { type: 'bid', amount: Math.min(s.balance[seat], Math.floor(value)) }
  },
  info(s) {
    if (!s.done)
      return {
        round: 1,
        label: s.lot + '번째 카드 · ' + (s.winner < 0 ? '비공개 입찰' : s.bids[s.winner] + '칩 낙찰'),
      }
    const ranks = s.hands.map((h) => rankPoker(h))
    const top = leaders(ranks.map((r) => r.value))
    const winners = leaders(s.balance.map((b, i) => (top.includes(i) ? b : -1)))
    const detail = '낙찰 완료 · ' + ranks[winners[0]].label
    // Dense placement score reflects hand strength first, then savings.
    const scores = ranks.map(
      (r, i) =>
        1 +
        ranks.filter(
          (other, j) =>
            r.value > other.value || (r.value === other.value && s.balance[i] > s.balance[j]),
        ).length,
    )
    return { round: 1, label: detail, result: { winners, scores, final: true, detail } }
  },
  next: noNext,
}
