import type { RoundInfo } from '../../../suite/types'

// Room order pairs partners together. Play proceeds clockwise from the bottom seat.
const clockwise = [0, 2, 1, 3]
export const after = (seat: number, steps = 1) => clockwise[(clockwise.indexOf(seat) + steps) % 4]
export const team = (seat: number) => (seat < 2 ? 0 : 1)
export const teamName = (seat: number) => (team(seat) ? 'B팀' : 'A팀')
export const partner = (seat: number) => seat ^ 1
export const suits = ['♣', '♦', '♥', '♠', 'NT']
export const suit = (c: number) => Math.floor(c / 13)
export const rank = (c: number) => (c % 13) + 2
export const face = (c: number) => ['J', 'Q', 'K', 'A'][rank(c) - 11] ?? String(rank(c))
export const short = (c: number) => suits[suit(c)] + face(c)
// Bids 1..35 run from 1♣ to 7NT. Pass, double and redouble are 0, -1 and -2.
export const strain = (bid: number) => (bid - 1) % 5
export const level = (bid: number) => Math.ceil(bid / 5)
export const target = (bid: number) => 6 + level(bid)
export const callName = (bid: number) =>
  bid > 0 ? level(bid) + suits[strain(bid)] : ['패스', '더블', '리더블'][-bid]

export interface Trick {
  lead: number
  cards: number[]
  winner: number
}
export interface Table {
  classic: boolean
  vulnerable: boolean[]
  dealer: number
  calls: number[]
  bid: number
  bidder: number
  multiplier: number
  declarer: number
  phase: 'auction' | 'play' | 'done'
  turn: number
  lastActor: number
  label: string
  table: number[]
  history: Trick[]
  tricks: number[]
  // In solo practice the human can play both hands if their AI partner declares.
  training: boolean
}
export const contract = (v: Table) =>
  callName(v.bid) + (v.multiplier === 1 ? '' : v.multiplier === 2 ? ' X' : ' XX')
export const revealed = (v: Table) => !!(v.table.length || v.history.length)
export function controller(v: Table) {
  if (v.phase === 'done') return -1
  if (v.phase === 'play' && team(v.turn) === team(v.declarer))
    return v.training && v.declarer === 1 ? 0 : v.declarer
  return v.turn
}
export function canCall(v: Table, call: number) {
  if (v.phase !== 'auction' || !Number.isInteger(call)) return false
  if (call === 0 || (call > v.bid && call <= 35)) return true
  if (!v.bid) return false
  const own = team(v.turn) === team(v.bidder)
  return (call === -1 && !own && v.multiplier === 1) || (call === -2 && own && v.multiplier === 2)
}
export function legalCards(hand: number[], table: number[]) {
  if (!table.length) return hand
  const matching = hand.filter((c) => suit(c) === suit(table[0]))
  return matching.length ? matching : hand
}
export function winningIndex(cards: number[], trump: number) {
  const strength = (c: number) =>
    rank(c) + (suit(c) === trump ? 30 : suit(c) === suit(cards[0]) ? 15 : 0)
  return cards.reduce((best, c, i) => (strength(c) > strength(cards[best]) ? i : best), 0)
}

// Duplicate bridge score from the declaring side. A negative score goes to the defenders.
export function score(bid: number, mult: number, vul: boolean, tricks: number) {
  const extra = tricks - target(bid)
  if (extra < 0) {
    if (mult === 1) return extra * (vul ? 100 : 50)
    const down = -extra
    const penalty = vul
      ? down * 300 - 100
      : 100 + Math.min(2, down - 1) * 200 + Math.max(0, down - 3) * 300
    return -penalty * (mult / 2)
  }
  const unit = strain(bid) < 2 ? 20 : 30
  const base = (level(bid) * unit + (strain(bid) === 4 ? 10 : 0)) * mult
  const bonus = base >= 100 ? (vul ? 500 : 300) : 50
  const slam = level(bid) === 7 ? (vul ? 1500 : 1000) : level(bid) === 6 ? (vul ? 750 : 500) : 0
  const over = extra * (mult === 1 ? unit : mult * (vul ? 100 : 50))
  return base + bonus + slam + over + (mult === 1 ? 0 : mult * 25)
}
export function info(v: Table): RoundInfo {
  const round = 1,
    label = v.label
  if (v.phase !== 'done') return { round, label }
  if (!v.bid)
    return {
      round,
      label,
      result: { winners: [], scores: [0, 0, 0, 0], final: true, detail: '전원 패스 · 무승부' },
    }
  const side = team(v.declarer),
    took = v.tricks[side]
  const made = took >= target(v.bid)
  const points = v.classic ? Math.abs(score(v.bid, v.multiplier, v.vulnerable[side], took)) : 1
  const won = (i: number) => (team(i) === side) === made
  const detail =
    teamName(v.declarer) +
    ' ' +
    contract(v) +
    ' · ' +
    took +
    '/' +
    target(v.bid) +
    '트릭 ' +
    (made ? '달성' : '실패') +
    ' · ' +
    (won(0) ? 'A팀' : 'B팀') +
    ' +' +
    points +
    '점'
  return {
    round,
    label,
    result: {
      winners: won(0) ? [0, 1] : [2, 3],
      scores: [0, 1, 2, 3].map((i) => (won(i) ? points : 0)),
      final: true,
      detail,
    },
  }
}
