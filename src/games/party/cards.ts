import type { Card } from '../blackjack/engine'

// Numbering starts with 3♦, the lowest Big Two card. The Joker is used only by Bomb.
export const JOKER = 52
export const suits = ['D', 'C', 'H', 'S'] as const
export const symbols = ['♦', '♣', '♥', '♠']
export const names = ['다이아', '클로버', '하트', '스페이드']
export const ranks = ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2']
export const value = (id: number) => Math.floor(id / 4)
export const suit = (id: number) => id % 4
export const rank = (id: number) => ranks[value(id)]
export const short = (id: number) => (id === JOKER ? '조커' : rank(id) + symbols[suit(id)])
export const face = (id: number): Card => ({ rank: ((value(id) + 2) % 13) + 1, suit: suits[suit(id)] })
export const compare = (a: number, b: number) => a - b
export const isCard = (x: unknown): x is number =>
  typeof x === 'number' && Number.isInteger(x) && x >= 0 && x < 52
export function shuffle(cards: number[]): number[] {
  const bytes = crypto.getRandomValues(new Uint32Array(cards.length))
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor((bytes[i] / 0x100000000) * (i + 1))
    ;[cards[i], cards[j]] = [cards[j], cards[i]]
  }
  return cards
}
export const deck = () => shuffle(Array.from({ length: 52 }, (_, id) => id))
export function validPick(hand: number[], pick: unknown, min: number, max: number): pick is number[] {
  return (
    Array.isArray(pick) &&
    pick.length >= min &&
    pick.length <= max &&
    new Set(pick).size === pick.length &&
    pick.every((c) => isCard(c) && hand.includes(c))
  )
}
