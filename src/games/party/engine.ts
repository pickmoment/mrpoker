import type { Plugin, Rules } from '../../suite/types'
import { beats, combo, hint } from './bigtwo'
import { acceptAll, bluff, bluffBot } from './bluff'
import { bomb, bombBot, bombNext, primeBomb } from './bomb'
import { compare, deck, short, suit, validPick } from './cards'
import {
  finish,
  nextSeat,
  project,
  remove,
  type Action,
  type State,
  type View,
  type GameId,
} from './model'
import { oneBot, onecard } from './onecard'
import { refreshSpeed, speed, speedBot } from './speed'

export const limits = {
  onecard: [2, 6],
  bluff: [3, 6],
  bigtwo: [2, 4],
  bomb: [2, 6],
  speed: [2, 2],
} as const

export function create(id: GameId, count: number, rules: Rules): State {
  const [min, max] = limits[id]
  if (!Number.isInteger(count) || count < min || count > max) throw Error('참가 인원을 확인하세요.')
  const cards = deck()
  const size = id === 'onecard' || id === 'bluff' ? 7 : id === 'bigtwo' ? 13 : id === 'speed' ? 5 : 0
  const hands = Array.from({ length: count }, () => cards.splice(0, size).sort(compare))
  const s: State = {
    id,
    round: 1,
    rules: { ...rules },
    step: 0,
    turn: 0,
    lastActor: -1,
    label: '카드를 냅니다',
    hands,
    deck: cards,
    discard: [],
    table: [],
    direction: 1,
    suit: -1,
    penalty: 0,
    first: -1,
    passes: 0,
    claim: 11,
    declared: 0,
    declarer: -1,
    accepted: [],
    deadline: 0,
    lives: hands.map(() => rules.lives),
    chips: hands.map(() => rules.stack),
    pot: 0,
    stocks: hands.map(() => []),
    stalled: false,
  }
  switch (id) {
    case 'onecard':
      s.table.push(cards.pop()!)
      s.suit = suit(s.table[0])
      s.label = '같은 무늬나 숫자를 내세요'
      break
    case 'bluff':
      s.label = 'A부터 선언하세요'
      break
    case 'bigtwo':
      s.first = Math.min(...hands.map((h) => h[0]))
      s.turn = hands.findIndex((h) => h[0] === s.first)
      s.label = short(s.first) + '부터 시작'
      break
    case 'bomb':
      primeBomb(s)
      break
    case 'speed':
      s.stocks = hands.map(() => cards.splice(-15))
      s.table = cards.splice(-2)
      s.turn = -1
      s.label = '먼저 내세요!'
      refreshSpeed(s)
  }
  return s
}

function bigtwo(s: State, seat: number, a: Action) {
  if (a.type === 'pass' && s.table.length) {
    s.passes++
    s.turn = nextSeat(s)
    s.label = '패스'
    if (s.passes === s.hands.length - 1) {
      s.discard.push(...s.table)
      s.table = []
      s.passes = 0
      s.label = '새 판 · 자유롭게 제출'
    }
    return true
  }
  if (
    a.type !== 'play' ||
    !validPick(s.hands[seat], a.cards, 1, 5) ||
    !beats(a.cards, s.table, s.first)
  )
    return false
  s.discard.push(...s.table)
  s.table = [...a.cards].sort(compare)
  s.first = -1
  s.passes = 0
  s.turn = nextSeat(s)
  remove(s, seat, s.table)
  s.label = combo(s.table)!.kind
  if (!s.hands[seat].length) finish(s, [seat], s.label + '로 마지막 패 소진')
  return true
}

function canAct(s: State, seat: number) {
  return (
    Number.isInteger(seat) &&
    !!s.hands[seat] &&
    !s.result &&
    (s.id === 'speed' || s.turn === seat || (s.id === 'bluff' && !!s.deadline))
  )
}

export function move(previous: State, seat: number, action: Action): State {
  if (!canAct(previous, seat) || !action || typeof action !== 'object') return previous
  const s = structuredClone(previous)
  const ok = { bigtwo, onecard, bomb, bluff, speed }[s.id](s, seat, action)
  if (!ok) return previous
  s.lastActor = seat
  s.step++
  return s
}

export function bot(s: State, seat: number): Action | null {
  if (!canAct(s, seat)) return null
  switch (s.id) {
    case 'onecard':
      return oneBot(s, seat)
    case 'bluff':
      return bluffBot(s, seat)
    case 'speed':
      return speedBot(s, seat)
    case 'bomb':
      return bombBot(s, seat)
    case 'bigtwo': {
      const cards = hint(s.hands[seat], s.table, s.first)
      return cards.length ? { type: 'play', cards } : { type: 'pass' }
    }
  }
}

export function tick(state: State, now: number) {
  if (!state.deadline || now < state.deadline || state.result) return state
  const s = structuredClone(state)
  acceptAll(s)
  s.step++
  return s
}

export type PartyEngine = Omit<Plugin<State, View, Action>, 'Screen' | 'Help'>
export const engines: PartyEngine[] = (Object.keys(limits) as GameId[]).map((id) => ({
  id,
  min: limits[id][0],
  max: limits[id][1],
  create: (count, rules) => create(id, count, rules),
  move,
  bot,
  tick,
  project,
  info: (s) => ({ round: s.round, label: s.label, result: s.result }),
  next: (s) => (s.id === 'bomb' ? bombNext(s) : s),
}))
