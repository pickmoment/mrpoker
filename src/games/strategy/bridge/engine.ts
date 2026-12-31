import type { Profile } from '../../../profile'
import type { Rules } from '../../../suite/types'
import { deck } from '../../party/cards'
import { recommend, type Action } from './guide'
import {
  after,
  canCall,
  callName,
  contract,
  controller,
  info,
  legalCards,
  partner,
  revealed,
  short,
  strain,
  team,
  winningIndex,
  type Table,
} from './rules'

export interface State extends Table {
  hands: number[][]
  count: number
  botAt: number
}
export interface View extends Table {
  hands: number[][]
}
function auction(s: State, bid: number): State {
  const calls = [...s.calls, bid]
  const next: State = { ...s, calls, turn: after(s.turn), lastActor: s.turn, label: callName(bid) }
  if (bid > 0) return { ...next, bid, bidder: s.turn, multiplier: 1 }
  if (bid < 0) return { ...next, multiplier: s.multiplier * 2 }
  if (calls.length < 4 || calls.slice(-3).some(Boolean)) return next
  if (!s.bid) return { ...next, phase: 'done', turn: -1, label: '전원 패스' }
  const first = calls.findIndex(
    (b, i) => b > 0 && strain(b) === strain(s.bid) && team(after(s.dealer, i)) === team(s.bidder),
  )
  const declarer = after(s.dealer, first)
  return {
    ...next,
    phase: 'play',
    declarer,
    turn: after(declarer),
    label: '패스 · ' + contract(s) + ' 계약',
  }
}
function create(count: number, rules: Rules, practice = false): State {
  if (!Number.isInteger(count) || count < 2 || count > 4)
    throw Error('브릿지는 2~4명이 참여할 수 있어요.')
  const cards = deck()
  const hands = [0, 1, 2, 3].map(() => cards.splice(0, 13).sort((a, b) => b - a))
  const board = Math.floor(Math.random() * 16)
  const dealer = after(0, board)
  const vul = (board + Math.floor(board / 4)) % 4
  const classic = rules.bridge === 1
  let s: State = {
    count,
    hands,
    classic,
    dealer,
    vulnerable: [classic && !!(vul & 1), classic && !!(vul & 2)],
    training: practice,
    phase: 'auction',
    calls: [],
    bid: 0,
    bidder: -1,
    multiplier: 1,
    declarer: -1,
    turn: dealer,
    lastActor: -1,
    label: '비딩 시작',
    table: [],
    history: [],
    tricks: [0, 0],
    botAt: Date.now() + 1100,
  }
  if (!classic) {
    while (s.phase === 'auction') {
      const { action } = recommend(s, s.hands[s.turn])
      if (action.type !== 'call') throw Error('비딩 오류')
      s = auction(s, action.bid)
    }
    s.label = '자동 비딩 · ' + contract(s) + ' 계약'
    s.lastActor = -1
  }
  return s
}
function project(s: State, seat: number): View {
  const { hands, count, botAt, ...table } = s
  const dummy = partner(s.declarer)
  const open = revealed(s)
  return {
    ...table,
    hands: hands.map((hand, i) =>
      i === seat || (open && (i === dummy || (s.training && seat === 0 && s.declarer === 1 && i === 1)))
        ? hand
        : [],
    ),
  }
}
function move(s: State, seat: number, action: Action): State {
  if (!action || seat < 0 || controller(s) !== seat) return s
  const botAt = Date.now() + 950
  if (s.phase === 'auction') {
    if (action.type !== 'call' || !canCall(s, action.bid)) return s
    return { ...auction(s, action.bid), botAt }
  }
  const actor = s.turn
  if (
    s.phase !== 'play' ||
    action.type !== 'play' ||
    !legalCards(s.hands[actor], s.table).includes(action.card)
  )
    return s
  const hands = s.hands.map((h, i) => (i === actor ? h.filter((c) => c !== action.card) : h))
  const table = [...s.table, action.card]
  const next = {
    ...s,
    hands,
    table,
    turn: after(actor),
    lastActor: actor,
    label: short(action.card),
    botAt,
  }
  if (table.length < 4) return next
  const lead = after(actor)
  const winner = after(lead, winningIndex(table, strain(s.bid)))
  const history = [...s.history, { lead, cards: table, winner }]
  const tricks = [...s.tricks]
  tricks[team(winner)]++
  const done = history.length === 13
  return {
    ...next,
    table: [],
    tricks,
    history,
    turn: done ? -1 : winner,
    phase: done ? 'done' : 'play',
    label: next.label + ' · ' + history.length + '트릭 ' + (team(winner) ? 'B팀' : 'A팀') + ' 획득',
    botAt: botAt + 500,
  }
}
function bot(s: State, seat: number) {
  if (seat < 0 || controller(s) !== seat) return null
  return recommend(s, s.hands[s.turn]).action
}
function tick(s: State, now: number) {
  const seat = controller(s)
  if (seat < s.count || now < s.botAt) return s
  const action = bot(s, seat)
  return action ? move(s, seat, action) : s
}
const computers: Profile[] = [
  { name: 'AI루비', avatar: 'rabbit' },
  { name: 'AI팬더', avatar: 'panda' },
]
export const engine = {
  id: 'bridge' as const,
  min: 2,
  max: 4,
  computers,
  create,
  project,
  move,
  info,
  bot,
  tick,
  next: (s: State) => s,
}
