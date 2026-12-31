export const INITIAL_STACK = 1_000
export const MIN_BET = 50
export const MAX_PLAYERS = 6
export const SUITS = ['S', 'H', 'D', 'C'] as const
export const DECKS = 6

export interface Card {
  rank: number
  suit: (typeof SUITS)[number]
}

export type Outcome = 'blackjack' | 'win' | 'lose' | 'push' | 'bust'

export interface Hand {
  cards: Card[]
  bet: number
  done: boolean
  outcome: Outcome | null
}

export interface Player {
  /** Available chips, excluding committed stakes until settlement. */
  stack: number
  /** Opening bet. After a split or double, see each hand's actual bet. */
  bet: number
  hands: Hand[]
  /** Combined profit/loss across hands at settlement. */
  net: number
}

export interface Game {
  round: number
  phase: 'betting' | 'playing' | 'dealer' | 'result'
  /** Both indices are -1 outside the playing phase. */
  turn: number
  hand: number
  dealer: Card[]
  players: Player[]
}

export type Action = { type: 'bet'; amount: number } | { type: 'hit' | 'stand' | 'double' | 'split' }

export interface LegalActions {
  bet: boolean
  minBet: number
  maxBet: number
  hit: boolean
  stand: boolean
  double: boolean
  split: boolean
}

/** Tests can inject a repeatable random fraction in [0, 1). */
export type Random = () => number
