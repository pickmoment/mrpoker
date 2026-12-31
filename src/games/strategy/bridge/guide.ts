import {
  after,
  level,
  strain,
  team,
  suits,
  rank,
  suit,
  winningIndex,
  legalCards,
  canCall,
  type Table,
} from './rules'

export type Action = { type: 'call'; bid: number } | { type: 'play'; card: number }
type Suggestion = { action: Action; reason: string }
export const points = (hand: number[]) => hand.reduce((n, c) => n + Math.max(0, rank(c) - 10), 0)

// Both hints and bots only use the acting hand and the public record.
export function recommend(v: Table, hand: number[]): Suggestion {
  if (v.phase === 'auction') {
    const hcp = points(hand)
    const counts = [0, 1, 2, 3].map((s) => hand.filter((c) => suit(c) === s).length)
    const long = counts.lastIndexOf(Math.max(...counts))
    const balanced =
      Math.min(...counts) >= 2 && Math.max(...counts) <= 5 && counts.filter((n) => n === 2).length <= 1
    const call = (bid: number, reason: string): Suggestion => ({
      action: { type: 'call', bid },
      reason: hcp + ' HCP · ' + reason,
    })
    const own = v.bid && team(v.bidder) === team(v.turn)
    const alreadyBid = v.calls.some((b, i) => b > 0 && after(v.dealer, i) === v.turn)
    if (own && !alreadyBid) {
      const s = strain(v.bid)
      const fit = s < 4 && counts[s] >= 3
      const game = s === 4 ? 3 : s >= 2 ? 4 : 5
      const strong = hcp >= (s === 4 ? 10 : s >= 2 ? 13 : 16)
      const raise = (strong ? game - 1 : 1) * 5 + s + 1
      if ((fit || s === 4) && hcp >= 7 && canCall(v, raise))
        return call(
          raise,
          fit
            ? '파트너가 부른 ' + suits[s] + '가 ' + counts[s] + '장이에요.'
            : '파트너의 균형 잡힌 패에 힘을 보태요.',
        )
      if (!fit && s !== 4 && hcp >= 9 && balanced && v.bid < 5)
        return call(5, '무늬가 고르게 분포해 있어요.')
    }
    if (!own && !alreadyBid) {
      if (balanced && hcp >= 15 && !v.bid)
        return call(hcp >= 20 ? 10 : 5, '강하고 고른 패라 으뜸패 없이 시작해요.')
      if (!v.bid && (hcp >= 12 || (!v.classic && v.calls.length === 3)))
        return call(long + 1, suits[long] + '가 ' + counts[long] + '장으로 가장 길어요.')
      const bid = long + 1 + (strain(v.bid) >= long ? 5 : 0)
      if (v.bid && counts[long] >= 5 && hcp >= 13 && canCall(v, bid))
        return call(bid, '긴 ' + suits[long] + ' 무늬로 경쟁할 만해요.')
      if (hcp >= 16 && level(v.bid) >= 3 && canCall(v, -1))
        return call(-1, '높은 계약을 막을 만한 강한 패예요.')
    }
    return call(
      0,
      own ? '파트너의 계약을 더 높이기엔 부담이 커요.' : '더 높은 목표를 걸기엔 부담이 커요.',
    )
  }
  const trump = strain(v.bid)
  const playable = [...legalCards(hand, v.table)].sort(
    (a, b) => (Number(suit(a) === trump) - Number(suit(b) === trump)) * 15 + rank(a) - rank(b),
  )
  const play = (card: number, reason: string): Suggestion => ({
    action: { type: 'play', card },
    reason,
  })
  if (playable.length === 1) return play(playable[0], '낼 수 있는 카드가 한 장뿐이에요.')
  if (!v.table.length) {
    const ace = playable.find((c) => rank(c) === 14)
    return ace !== undefined
      ? play(ace, '가장 높은 A로 선공을 이어가 봐요.')
      : play(playable[0], '높은 카드를 아끼고 낮은 패로 시작해요.')
  }
  const lead = after(v.turn, 4 - v.table.length)
  if (team(after(lead, winningIndex(v.table, trump))) === team(v.turn))
    return play(playable[0], '파트너가 앞서고 있어 높은 패를 아껴요.')
  const winner = playable.find((c) => winningIndex([...v.table, c], trump) === v.table.length)
  return winner !== undefined
    ? play(winner, '지금 앞설 수 있는 가장 작은 패예요.')
    : play(playable[0], '이기기 어려우니 낮은 패를 버려요.')
}
