import type { Card } from './rank'

export type Mode = 'holdem' | 'seven' | 'badugi'
export type Action =
  | { type: 'fold' | 'check' | 'call' }
  | { type: 'raise'; to: number }
  | { type: 'draw'; indices: number[] }
export interface Player {
  stack: number
  total: number
  street: number
  hand: Card[]
  folded: boolean
  acted: number | null
  exchanged: number | null
  badge: string
  last: string
  paid: number
  win: boolean
}
export interface Pot {
  amount: number
  winners: number[]
}
export interface State {
  mode: Mode
  round: number
  phase: 'bet' | 'draw' | 'runout' | 'result'
  stage: number
  dealer: number
  turn: number
  base: number
  stake: number
  price: number
  increment: number
  board: Card[]
  deck: Card[]
  discards: Card[]
  players: Player[]
  lastActor: number
  lastAction: string
  at: number
  equities: number[]
  pots: Pot[]
}
export interface Limits {
  toCall: number
  min: number
  max: number
}
export interface View extends Omit<
  State,
  'deck' | 'discards' | 'at' | 'players' | 'increment' | 'base'
> {
  players: Array<Omit<Player, 'hand' | 'acted' | 'exchanged'> & { hand: (Card | null)[] }>
  limits: Limits | null
}
export const titles = {
  holdem: ['프리플랍', '플랍', '턴', '리버'],
  seven: ['3구', '4구', '5구', '6구', '7구'],
  badugi: ['첫 베팅', '아침', '점심', '저녁'],
}
export function nameOf(g: Pick<State, 'mode' | 'phase' | 'stage'>) {
  return g.phase === 'result'
    ? '승부 결과'
    : titles[g.mode][g.stage] + (g.phase === 'draw' ? ' 교환' : '')
}

export function cards(): Card[] {
  return (['S', 'H', 'D', 'C'] as const).flatMap((suit) =>
    Array.from({ length: 13 }, (_, i) => ({ suit, rank: i + 1 })),
  )
}

export function shuffle(deck: Card[]) {
  const random = new Uint16Array(deck.length)
  crypto.getRandomValues(random)
  for (let i = deck.length - 1; i >= 1; i--) {
    const n = i + 1
    while (random[i] >= 65536 - (65536 % n)) crypto.getRandomValues(random.subarray(i, i + 1))
    const j = random[i] % n
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }
  return deck
}
