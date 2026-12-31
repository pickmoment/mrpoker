import type { Rules, RoundInfo } from '../../suite/types'
import {
  cards,
  shuffle,
  nameOf,
  titles,
  type Action,
  type Player,
  type State,
  type Mode,
  type View,
  type Limits,
} from './model'
import { rankPoker, rankBadugi } from './rank'
import { bestHand, pot, equity, settle } from './showdown'

function cycle(g: State, after: number, predicate: (p: Player) => boolean) {
  for (let offset = 1; offset <= g.players.length; offset++) {
    const i = (after + offset) % g.players.length
    if (predicate(g.players[i])) return i
  }
  return -1
}
const live = (p: Player) => !p.folded
const funded = (p: Player) => live(p) && p.stack > 0

function charge(p: Player, chips: number) {
  const paid = Math.min(chips, p.stack)
  p.stack -= paid
  p.total += paid
  p.street += paid
}

function open(mode: Mode, stacks: number[], base: number, round: number, previous: number) {
  const stake = Math.min(
    stacks.reduce((a, b) => a + b, 0),
    base * 2 ** Math.floor((round - 1) / 5),
  )
  const g: State = {
    mode,
    stage: 0,
    phase: 'bet',
    stake,
    base,
    increment: stake,
    round,
    price: 0,
    dealer: 0,
    turn: -1,
    board: [],
    deck: shuffle(cards()),
    discards: [],
    at: 0,
    equities: [],
    pots: [],
    lastActor: -1,
    lastAction: '딜',
    players: stacks.map((stack) => ({
      stack,
      folded: stack === 0,
      total: 0,
      street: 0,
      hand: [],
      badge: '',
      acted: null,
      exchanged: null,
      last: stack ? '' : '탈락',
      paid: 0,
      win: false,
    })),
  }
  g.dealer = cycle(g, previous, live)
  const alive = g.players.filter(live)
  const size = mode === 'holdem' ? 2 : mode === 'badugi' ? 4 : 3
  for (let k = 0; k < size; k++) for (const p of alive) p.hand.push(g.deck.pop()!)
  g.players[g.dealer].badge = 'D'
  const half = Math.floor(stake / 2)
  if (mode === 'seven') {
    // Stud: two down, one up. Lowest door card posts the bring-in.
    for (const p of alive) {
      charge(p, Math.max(1, Math.floor(stake / 5)))
      p.street = 0
    }
    const low = (p: Player) => {
      const c = p.hand[2]
      return (c.rank === 1 ? 14 : c.rank) * 4 + 'CDHS'.indexOf(c.suit)
    }
    const bring = alive.reduce((a, b) => (low(a) < low(b) ? a : b))
    charge(bring, half)
    bring.badge = 'BI'
    g.price = bring.street
    continuePlay(g, g.players.indexOf(bring))
  } else {
    const sb = alive.length === 2 ? g.dealer : cycle(g, g.dealer, live)
    const bb = cycle(g, sb, live)
    g.players[sb].badge = sb === g.dealer ? 'D · SB' : 'SB'
    g.players[bb].badge = 'BB'
    charge(g.players[sb], half)
    charge(g.players[bb], stake)
    g.price = stake
    continuePlay(g, bb)
  }
  return g
}

export function create(mode: Mode, count: number, rules: Rules) {
  if (!Number.isInteger(count) || count < 2 || count > (mode === 'holdem' ? 6 : 5))
    throw new Error('인원 오류')
  return open(mode, Array(count).fill(rules.stack), rules.stake, 1, -1)
}
export function next(g: State) {
  if (g.phase !== 'result' || g.players.filter((p) => p.stack > 0).length < 2) return g
  return open(
    g.mode,
    g.players.map((p) => p.stack),
    g.base,
    g.round + 1,
    g.dealer,
  )
}

function nextStage(g: State) {
  const drawing = g.mode === 'badugi' && g.phase === 'draw'
  if (!drawing) g.stage++
  for (const p of g.players) {
    p.street = 0
    p.acted = null
    if (!drawing) p.exchanged = null
    if (!p.folded) p.last = p.stack ? '' : '올인'
  }
  g.price = 0
  g.increment = g.stake
  if (g.mode === 'badugi' && !drawing) {
    g.phase = 'draw'
    g.turn = cycle(g, g.dealer, live)
    return
  }
  g.phase = 'bet'
  if (g.mode === 'holdem') {
    g.board.push(...g.deck.splice(-(g.stage === 1 ? 3 : 1)))
  } else if (g.mode === 'seven') {
    for (const p of g.players.filter(live)) p.hand.push(g.deck.pop()!)
  }
  let start = g.dealer
  if (g.mode === 'seven' && g.players.some(funded)) {
    const strength = g.players.map((p) => (funded(p) ? rankPoker(p.hand.slice(2, 6)).value : -1))
    start = (strength.indexOf(Math.max(...strength)) + strength.length - 1) % strength.length
  }
  continuePlay(g, start)
}

function runout(g: State) {
  g.turn = -1
  g.phase = 'runout'
  g.at = Date.now() + (g.stage === titles[g.mode].length - 1 ? 1900 : 1250)
  g.equities = g.mode === 'holdem' ? equity(g) : []
}

function continuePlay(g: State, after: number) {
  if (g.players.filter(live).length === 1) return settle(g)
  const actors = g.players.filter(funded)
  if (actors.length < 2) {
    // The sole covering stack may call/fold only the amount actually matched by others.
    g.price = Math.max(...g.players.filter(live).map((p) => p.street))
  }
  const seat = cycle(
    g,
    after,
    (p) => funded(p) && (p.street < g.price || (actors.length > 1 && p.acted === null)),
  )
  if (seat >= 0) {
    g.turn = seat
    return
  }
  if (actors.length < 2 && g.mode !== 'badugi') return runout(g)
  if (g.stage === titles[g.mode].length - 1) return settle(g)
  nextStage(g)
}

export function tick(g: State, now: number) {
  if (g.phase !== 'runout' || g.at > now) return g
  const updated = structuredClone(g)
  if (g.stage === titles[g.mode].length - 1) settle(updated)
  else nextStage(updated)
  return updated
}

export function limits(g: State, seat: number): Limits | null {
  if (g.phase !== 'bet' || g.turn !== seat || seat < 0) return null
  const p = g.players[seat]
  const toCall = Math.min(p.stack, g.price - p.street)
  const canReopen = p.acted === null || g.price - p.acted >= g.increment
  const hasCover = g.players.some(
    (other) => other !== p && funded(other) && other.street + other.stack > g.price,
  )
  const max = canReopen && hasCover && p.stack > toCall ? p.stack + p.street : 0
  return { toCall, min: Math.min(max, g.price < g.stake ? g.stake : g.price + g.increment), max }
}

function exchange(g: State, p: Player, indices: number[]) {
  const removed = indices.map((i) => p.hand[i])
  for (const i of indices) {
    if (!g.deck.length) {
      g.deck = shuffle(g.discards)
      g.discards = []
    }
    p.hand[i] = g.deck.pop()!
  }
  g.discards.push(...removed)
  p.exchanged = indices.length
  p.last = indices.length ? indices.length + '장 교환' : '스테이'
  const seat = cycle(g, g.turn, (other) => live(other) && other.exchanged === null)
  if (seat >= 0) g.turn = seat
  else nextStage(g)
}

export function move(g: State, seat: number, action: Action): State {
  if (!Number.isInteger(seat) || seat < 0 || g.turn !== seat || !action || typeof action !== 'object')
    return g
  const n = structuredClone(g)
  const p = n.players[seat]
  if (action.type === 'draw') {
    const a = action.indices
    if (
      n.phase !== 'draw' ||
      !Array.isArray(a) ||
      a.length > 4 ||
      new Set(a).size !== a.length ||
      a.some((i) => !Number.isInteger(i) || i < 0 || i >= 4)
    )
      return g
    exchange(n, p, a)
    n.lastAction = a.length ? a.length + '장 교환' : '스테이'
  } else {
    const bet = limits(g, seat)
    if (!bet) return g
    switch (action.type) {
      case 'check':
        if (bet.toCall) return g
        p.last = '체크'
        break
      case 'fold':
        p.folded = true
        p.last = '폴드'
        break
      case 'call':
        if (!bet.toCall) return g
        charge(p, bet.toCall)
        p.last = p.stack ? '콜 ' + bet.toCall : '올인'
        break
      case 'raise': {
        const to = action.to
        if (!bet.max || !Number.isSafeInteger(to) || to < bet.min || to > bet.max) return g
        charge(p, to - p.street)
        if (to >= n.stake && n.price < n.stake) n.increment = to
        else n.increment = Math.max(n.increment, to - n.price)
        p.last = !p.stack ? '올인' : (n.price ? '레이즈 ' : '베팅 ') + to
        n.price = to
        break
      }
      default:
        return g
    }
    p.acted = n.price
    n.lastAction = p.last
    continuePlay(n, seat)
  }
  n.lastActor = seat
  return n
}

export function project(g: State, seat: number): View {
  const reveal = g.players.filter(live).length > 1
  const players = g.players.map((p, i) => {
    const open =
      seat === i ||
      (!p.folded && ((g.phase === 'result' && reveal) || (g.phase === 'runout' && g.mode === 'holdem')))
    const hand = p.hand.map((c, j) => (open || (g.mode === 'seven' && j >= 2 && j < 6) ? c : null))
    const { stack, total, street, paid, win, folded, badge, last } = p
    return { stack, total, street, hand, folded, badge, last, paid, win }
  })
  const {
    mode,
    round,
    phase,
    stage,
    dealer,
    turn,
    stake,
    price,
    board,
    lastActor,
    lastAction,
    equities,
    pots,
  } = g
  return {
    mode,
    round,
    phase,
    stage,
    dealer,
    turn,
    stake,
    price,
    board,
    lastActor,
    lastAction,
    equities,
    pots,
    players,
    limits: limits(g, seat),
  }
}
export function info(g: State): RoundInfo {
  const label = nameOf(g) + ' · ' + g.lastAction
  if (g.phase !== 'result') return { round: g.round, label }
  const winners = g.players.flatMap((p, i) => (p.win ? [i] : []))
  const first = g.players[g.pots[0]?.winners[0] ?? winners[0]]
  const name = g.players.filter(live).length === 1 ? '폴드 승' : bestHand(g, first.hand).label
  const scores = g.players.map((p) => p.stack)
  return {
    round: g.round,
    label,
    result: {
      scores,
      winners,
      detail: name + ' · 팟 ' + pot(g.players),
      final: scores.filter((x) => x > 0).length <= 1,
    },
  }
}

/** A bot never examines other players' hidden cards or the future deck. */
export function bot(g: State, seat: number): Action | null {
  if (g.turn !== seat || seat < 0) return null
  const p = g.players[seat]
  const rank = bestHand(g, p.hand)
  if (g.phase === 'draw') {
    const keep = rankBadugi(p.hand).best
    const indices = p.hand.flatMap((c, i) => (keep.includes(c) ? [] : [i]))
    return { type: 'draw', indices }
  }
  const legal = limits(g, seat)
  if (!legal) return null
  const strength =
    g.mode === 'badugi' ? rank.category * 0.19 : Math.min(0.93, rank.category * 0.16 + 0.16)
  const risk = legal.toCall / (pot(g.players) + legal.toCall)
  if (legal.toCall && Math.random() * 0.45 + strength < risk + 0.08) return { type: 'fold' }
  if (legal.max && Math.random() < strength * 0.23 + 0.035) {
    const size = Math.max(legal.min, g.price + Math.round(pot(g.players) * 0.55))
    return { type: 'raise', to: Math.min(legal.max, size) }
  }
  return { type: legal.toCall ? 'call' : 'check' }
}
