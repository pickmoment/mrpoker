import {
  after,
  callName,
  partner,
  score,
  short,
  strain,
  suit,
  suits,
  target,
  team,
  winningIndex,
  type Table,
} from './rules'

export const suitOrder = [3, 2, 1, 0]
export const trumpName = (bid: number) => {
  const s = strain(bid)
  return s === 4
    ? '으뜸패 없음'
    : '으뜸패 ' + suits[s] + ' ' + ['클로버', '다이아', '하트', '스페이드'][s]
}

// All scenarios assume the selected call ends the auction after three passes.
export function preview(v: Table, call: number) {
  const bid = call > 0 ? call : v.bid
  const side = team(call > 0 ? v.turn : v.bidder)
  const mult = call > 0 ? 1 : call < 0 ? v.multiplier * 2 : v.multiplier
  const vul = v.vulnerable[side]
  const goal = target(bid)
  return {
    bid,
    side,
    mult,
    vul,
    goal,
    made: score(bid, mult, vul, goal),
    down: -score(bid, mult, vul, goal - 1),
  }
}

export function trickReason(cards: number[], trump: number) {
  const win = cards[winningIndex(cards, trump)]
  const led = suit(cards[0])
  if (suit(win) !== led) {
    const bestLed = cards[winningIndex(cards, 4)]
    const multiple = cards.filter((c) => suit(c) === trump).length > 1
    return multiple
      ? '으뜸패 중 ' + short(win) + ' 최고'
      : '으뜸패 ' + short(win) + ' > ' + short(bestLed)
  }
  return (led === trump ? '으뜸패 ' : '첫 무늬 ') + suits[led] + ' 중 ' + short(win) + ' 최고'
}

// Count only played cards, including the unfinished trick. Unplayed dummy cards still count.
export function cardTracker(v: Pick<Table, 'table' | 'history'>) {
  const played = new Set([...v.history.flatMap((t) => t.cards), ...v.table])
  return suitOrder.map((s) => {
    const cards = Array.from({ length: 13 }, (_, i) => s * 13 + 12 - i)
    return { s, cards, played, left: cards.filter((c) => !played.has(c)).length }
  })
}

export function partnerNote(v: Table, seat: number) {
  if (seat < 0) return ''
  const calls = v.calls.filter((_, i) => after(v.dealer, i) === partner(seat))
  if (!calls.length) return '파트너가 아직 선언하지 않았어요.'
  const last = calls[calls.length - 1]
  const label = '파트너 ' + callName(last) + ' · '
  if (!last) return label + '이번 차례를 넘겼어요.'
  if (last < 0)
    return (
      label + (last === -1 ? '상대 계약에 두 배로 도전했어요.' : '우리 계약의 배수를 네 배로 올렸어요.')
    )
  const s = strain(last)
  return (
    label + (s === 4 ? '으뜸패 없이 ' : suits[s] + ' 으뜸패로 ') + target(last) + '트릭을 제안했어요.'
  )
}
