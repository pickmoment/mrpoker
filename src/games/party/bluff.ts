import { compare, ranks, validPick, value } from './cards'
import { finish, nextSeat, remove, type Action, type State } from './model'

function clearClaim(s: State) {
  s.deadline = 0
  s.accepted = []
  s.claim = (s.claim + 1) % 13
  s.declared = 0
}

export function acceptAll(s: State) {
  const owner = s.declarer
  clearClaim(s)
  if (!s.hands[owner].length) finish(s, [owner], '마지막 선언이 통과됐습니다')
  else {
    s.turn = nextSeat(s, owner)
    s.label = '선언 통과 · 다음은 ' + ranks[s.claim]
  }
}

export function bluff(s: State, seat: number, a: Action) {
  if (s.deadline) {
    if (a.type !== 'accept' && a.type !== 'challenge') return false
    if (Date.now() >= s.deadline || (a.deadline !== undefined && a.deadline !== s.deadline))
      return false
    if (seat === s.declarer || s.accepted.includes(seat)) return false
    if (a.type === 'accept') {
      s.accepted.push(seat)
      if (s.accepted.length === s.hands.length - 1) acceptAll(s)
      return true
    }
    const owner = s.declarer
    s.table = s.discard.slice(-s.declared)
    const caught = s.table.some((c) => value(c) !== s.claim)
    const loser = caught ? owner : seat
    s.label =
      (caught ? '뻥 적중!' : '진실입니다!') +
      ' · ' +
      (loser + 1) +
      '번이 ' +
      s.discard.length +
      '장 획득'
    s.hands[loser].push(...s.discard.splice(0))
    s.hands[loser].sort(compare)
    // Hold the reveal until the next declaration; never include earlier face-down cards.
    s.turn = caught ? seat : owner
    clearClaim(s)
    if (!s.hands[owner].length) finish(s, [owner], '마지막 선언은 진실이었습니다')
    return true
  }
  if (a.type !== 'play' || !validPick(s.hands[seat], a.cards, 1, 4)) return false
  remove(s, seat, a.cards)
  s.table = []
  s.declarer = seat
  s.declared = a.cards.length
  s.accepted = []
  s.discard.push(...a.cards)
  s.turn = -1
  s.deadline = Date.now() + s.rules.seconds * 1000
  s.label = ranks[s.claim] + ' ' + s.declared + '장 선언'
  return true
}

export function bluffBot(s: State, seat: number): Action | null {
  const hand = s.hands[seat]
  const same = hand.filter((c) => value(c) === s.claim)
  if (s.deadline) {
    if (seat === s.declarer || s.accepted.includes(seat)) return null
    const impossible = same.length + s.declared > 4
    const closing = s.hands[s.declarer].length === 0
    // Avoid automatic challenges on the last card. The last bluff should be
    // winnable, and early bots should not swamp all other seats at large tables.
    const chance =
      ((closing ? 0.46 : 0.026) + same.length * 0.012 + (s.declared - 1) * 0.008) / (s.hands.length - 1)
    return { type: impossible || Math.random() < chance ? 'challenge' : 'accept' }
  }
  // Play honest groups when possible. Otherwise drop cards that will be useful last.
  const sorted = [...hand].sort(
    (a, b) => ((value(b) - s.claim + 13) % 13) - ((value(a) - s.claim + 13) % 13),
  )
  const cards = same.length ? same : sorted.slice(0, Math.random() < 0.45 ? 2 : 1)
  return { type: 'play', cards }
}
