import { compare, suit, value } from './cards'

export interface Combo {
  kind: string
  power: number
}
/** Within a category, four ranks or trip rank decide quads/full house.
 * Straight high card decides straights; a flush compares its highest card.
 * There is only one copy of each suit+rank in the game. */
export function combo(cards: number[]): Combo | null {
  const sorted = [...cards].sort(compare)
  const high = sorted[sorted.length - 1]
  const values = sorted.map(value)
  const distinct = Array.from(new Set(values))
  if (sorted.length >= 1 && sorted.length <= 3 && distinct.length === 1) {
    return { kind: ['', '싱글', '페어', '트리플'][sorted.length], power: high }
  }
  if (sorted.length !== 5) return null
  const flush = sorted.every((c) => suit(c) === suit(high))
  const straight = distinct.length === 5 && values[4] === values[0] + 4 && values[4] !== 12
  if (straight && flush) return { kind: '스트레이트 플러시', power: 400 + high }
  if (distinct.length === 2) {
    const middle = values[2]
    const four = values.filter((v) => v === middle).length === 4
    return { kind: four ? '포카드' : '풀하우스', power: (four ? 300 : 200) + middle }
  }
  if (flush) return { kind: '플러시', power: 100 + high }
  if (straight) return { kind: '스트레이트', power: high }
  return null
}

export function beats(cards: number[], table: number[], first: number) {
  if (first >= 0 && !cards.includes(first)) return false
  const c = combo(cards)
  if (!c) return false
  return !table.length || (cards.length === table.length && c.power > (combo(table)?.power ?? Infinity))
}

// 13-card hand => at most 1,287 five-card candidates.
export function hint(hand: number[], table: number[], first: number) {
  const sorted = [...hand].sort(compare)
  for (const n of table.length ? [table.length] : [5, 3, 2, 1]) {
    const choice: number[] = []
    let best: number[] = []
    let level = Infinity
    const search = (pos: number) => {
      if (choice.length === n) {
        const power = combo(choice)?.power
        if (power !== undefined && power < level && beats(choice, table, first)) {
          best = [...choice]
          level = power
        }
        return
      }
      for (let i = pos; i <= sorted.length - n + choice.length; i++) {
        choice.push(sorted[i])
        search(i + 1)
        choice.pop()
      }
    }
    search(0)
    if (best.length) return best
  }
  return []
}
