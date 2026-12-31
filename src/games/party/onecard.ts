import { compare, rank, shuffle, suit, symbols, validPick } from './cards'
import { finish, nextSeat, remove, type Action, type Public, type State } from './model'

export function playable(state: Public, c: number) {
  const r = rank(c)
  if (state.penalty) return r === '2' || r === 'A'
  return r === '7' || suit(c) === state.suit || r === rank(state.table[0])
}

export function onecard(s: State, seat: number, a: Action) {
  const hand = s.hands[seat]
  if (a.type === 'draw') {
    if (!s.penalty && hand.some((c) => playable(s, c))) return false
    const due = s.penalty || 1
    let count = 0
    while (count < due) {
      if (!s.deck.length) s.deck = shuffle(s.discard.splice(0))
      const drawn = s.deck.pop()
      if (drawn === undefined) break
      hand.push(drawn)
      count++
    }
    hand.sort(compare)
    s.label = count ? count + '장 받기' : '남은 카드 없음 · 패스'
    s.penalty = 0
    s.passes = count ? 0 : s.passes + 1
    s.turn = nextSeat(s)
    if (s.passes >= s.hands.length) {
      const sizes = s.hands.map((h) => h.length)
      finish(
        s,
        sizes.flatMap((n, i) => (n === Math.min(...sizes) ? [i] : [])),
        '교착 · 가장 적은 패 승리',
      )
    }
    return true
  }
  if (a.type !== 'play' || !validPick(hand, a.cards, 1, 1)) return false
  const [card] = a.cards
  if (!playable(s, card)) return false
  const r = rank(card)
  if (r === '7' && !(Number.isInteger(a.suit) && a.suit! >= 0 && a.suit! < 4)) return false
  s.suit = r === '7' ? a.suit! : suit(card)
  s.discard.push(...s.table)
  s.table = [card]
  s.passes = 0
  remove(s, seat, [card])
  s.label = '카드 제출'
  if (r === 'A' || r === '2') {
    s.penalty += r === 'A' ? 3 : 2
    s.label = '공격 +' + s.penalty
  } else if (r === '7') s.label = '무늬 변경 ' + symbols[s.suit]
  else if (r === 'Q') {
    s.direction *= -1
    s.label = '진행 방향 반전'
  } else if (r === 'J') {
    s.turn = nextSeat(s)
    s.label = '한 명 건너뛰기'
  } else if (r === 'K') s.label = '한 번 더'
  if (r !== 'K') s.turn = nextSeat(s)
  if (s.hands[seat].length === 1) s.label = '원카드! · ' + s.label
  if (!s.hands[seat].length) finish(s, [seat], '모든 카드를 냈습니다')
  return true
}

export function oneBot(s: State, seat: number): Action {
  const hand = s.hands[seat]
  const choices = hand.filter((c) => playable(s, c))
  if (!choices.length) return { type: 'draw' }
  const cost = (c: number) =>
    ['K', 'A', '2', 'J', 'Q'].includes(rank(c)) ? 0 : rank(c) === '7' ? 2 : 1
  const card = choices.sort((a, b) => cost(a) - cost(b))[0]
  const freq = [0, 0, 0, 0]
  for (const c of hand) if (c !== card) freq[suit(c)]++
  return { type: 'play', cards: [card], suit: freq.indexOf(Math.max(...freq)) }
}
