import type { Card } from '../blackjack/engine/types'
import type { Plugin } from '../../suite/types'
export type { Card }
export type Engine<S, V, A> = Omit<Plugin<S, V, A>, 'Screen' | 'Help'>

export function randomInt(n: number) {
  const limit = Math.floor(65536 / n) * n
  const x = new Uint16Array(1)
  do crypto.getRandomValues(x)
  while (x[0] >= limit)
  return x[0] % n
}

export function deck(): Card[] {
  const cards: Card[] = []
  for (const suit of ['S', 'H', 'D', 'C'] as const)
    for (let rank = 1; rank <= 13; rank++) cards.push({ suit, rank })
  for (let i = cards.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[cards[i], cards[j]] = [cards[j], cards[i]]
  }
  return cards
}

export function seats<T>(n: number, fn: (seat: number) => T): T[] {
  return Array.from({ length: n }, (_, i) => fn(i))
}

export function leaders(values: number[]): number[] {
  const best = Math.max(...values)
  return values.flatMap((x, i) => (x === best ? [i] : []))
}

export function canAct<T>(list: (T | null)[], seat: number) {
  return Number.isInteger(seat) && seat >= 0 && list[seat] === null
}

export function indices(value: unknown, len: number, limit: number): value is number[] {
  return (
    Array.isArray(value) &&
    value.length <= limit &&
    new Set(value).size === value.length &&
    value.every((i) => Number.isInteger(i) && i >= 0 && i < len)
  )
}

export const rankText = (c: Card) =>
  ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'][c.rank]
export const cardText = (c: Card) => rankText(c) + { H: '♥', D: '♦', S: '♠', C: '♣' }[c.suit]
export function noNext(): never {
  throw new Error('경기가 끝났습니다. 새 경기를 시작하세요.')
}
