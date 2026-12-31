import { compare, shuffle, value, validPick } from './cards'
import { finish, remove, type Action, type State } from './model'

export const adjacent = (card: number, target: number) => {
  const gap = Math.abs(value(card) - value(target))
  return gap === 1 || gap === 12
}
export function refreshSpeed(s: State) {
  s.stalled = !s.hands.some((hand) => hand.some((c) => s.table.some((top) => adjacent(c, top))))
  if (s.stalled) s.label = '둘 다 막혔습니다 · 새 카드 공개'
}

export function speed(s: State, seat: number, a: Action) {
  if (a.type === 'flip' && s.stalled) {
    if (!s.deck.length) s.deck = shuffle(s.discard.splice(0))
    s.discard.push(...s.table)
    s.table = s.deck.splice(-2)
    s.label = '중앙 패 교체!'
    refreshSpeed(s)
    return true
  }
  if (a.type !== 'play' || !validPick(s.hands[seat], a.cards, 1, 1)) return false
  const c = a.cards[0]
  // Refer to the exact covered card so a late move cannot land on a new pile.
  const index = s.table.findIndex((t) => t === a.target && adjacent(c, t))
  if (index < 0) return false
  s.discard.push(s.table[index])
  s.table[index] = c
  remove(s, seat, [c])
  const refill = s.stocks[seat].pop()
  if (refill !== undefined) s.hands[seat].push(refill)
  s.hands[seat].sort(compare)
  s.label = seat + 1 + '번 제출!'
  if (!s.hands[seat].length) finish(s, [seat], '손패와 보충 패 소진!')
  else refreshSpeed(s)
  return true
}
export function speedBot(s: State, seat: number): Action | null {
  if (s.stalled) return { type: 'flip' }
  for (const c of s.hands[seat]) {
    const target = s.table.find((t) => adjacent(c, t))
    if (target !== undefined) return { type: 'play', cards: [c], target }
  }
  return null
}
