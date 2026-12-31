import type { Card } from '../blackjack/engine/types'
export type { Card }

export const pokerLabels = [
  '하이 카드',
  '원 페어',
  '투 페어',
  '트리플',
  '스트레이트',
  '플러시',
  '풀하우스',
  '포카드',
  '스트레이트 플러시',
]
export const denominations = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A']

export interface Rank {
  value: number
  category: number
  best: Card[]
  label: string
}

const high = (card: Card) => (card.rank === 1 ? 14 : card.rank)
function pack(category: number, keys: number[]) {
  // One base-15 digit per rank ensures a kicker never wins over the preceding rank.
  let n = category
  for (let i = 0; i < 5; i++) n = n * 15 + (keys[i] ?? 0)
  return n
}

function straight(sorted: Card[]) {
  const run: Card[] = []
  for (const card of sorted) {
    const prev = run[run.length - 1]
    if (prev && prev.rank === card.rank) continue
    if (prev && high(prev) !== high(card) + 1) run.length = 0
    run.push(card)
    if (run.length === 5) return run
  }
  if (run.length === 4 && run[3].rank === 2 && sorted[0].rank === 1) return [...run, sorted[0]]
}

function result(category: number, best: Card[]): Rank {
  return {
    category,
    best,
    value: pack(category, best.map(high)),
    label: category === 8 && best[0].rank === 1 ? '로열 스트레이트 플러시' : pokerLabels[category],
  }
}

/** Best five of five to seven cards. Partial hands support private hints and stud lead order. */
export function rankPoker(cards: readonly Card[]): Rank {
  const sorted = [...cards].sort((a, b) => high(b) - high(a))
  const groups = new Map<number, Card[]>()
  const suits = new Map<string, Card[]>()
  let flush: Card[] | undefined
  for (const card of sorted) {
    const rank = groups.get(card.rank)
    if (rank) rank.push(card)
    else groups.set(card.rank, [card])
    const suit = suits.get(card.suit)
    if (suit) {
      suit.push(card)
      if (suit.length >= 5) flush = suit
    } else suits.set(card.suit, [card])
  }
  if (flush) {
    const run = straight(flush)
    if (run) return result(8, run)
  }
  const byCount = [...groups.values()].sort((a, b) => b.length - a.length)
  const most = byCount[0]?.length
  const second = byCount[1]?.length ?? 0
  if (most === 4)
    return result(7, [
      ...byCount[0],
      ...sorted.filter((c) => c.rank !== byCount[0][0].rank).slice(0, 1),
    ])
  if (most === 3 && second >= 2) return result(6, [...byCount[0], ...byCount[1].slice(0, 2)])
  if (flush) return result(5, flush.slice(0, 5))
  const run = cards.length >= 5 && straight(sorted)
  if (run) return result(4, run)
  if (most === 2 && second === 2) {
    const pairs = [...byCount[0], ...byCount[1]]
    return result(2, [...pairs, ...sorted.filter((card) => !pairs.includes(card)).slice(0, 1)])
  }
  return result(most === 3 ? 3 : most === 2 ? 1 : 0, byCount.flat().slice(0, 5))
}

/** Maximise number of distinct suits AND ranks, then minimise high-to-low ranks. Ace is low. */
export function rankBadugi(cards: readonly Card[]): Rank {
  let best: Card[] = []
  let value = 0
  for (let mask = 1; mask < 1 << cards.length; mask++) {
    const keep = cards.filter((_, i) => mask & (1 << i))
    if (
      keep.length < best.length ||
      new Set(keep.map((c) => c.suit)).size !== keep.length ||
      new Set(keep.map((c) => c.rank)).size !== keep.length
    )
      continue
    keep.sort((a, b) => b.rank - a.rank)
    const v = pack(
      keep.length,
      keep.map((c) => 14 - c.rank),
    )
    if (v > value) {
      value = v
      best = keep
    }
  }
  const title = ['', '한 장', '투베이스', '베이스', '메이드'][best.length]
  return {
    value,
    category: best.length,
    best,
    label: best.length
      ? best.length === 4 && best[0].rank === 4
        ? '골프'
        : denominations[best[0].rank] + ' ' + title
      : '대기',
  }
}
