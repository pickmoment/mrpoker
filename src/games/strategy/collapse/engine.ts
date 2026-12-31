import { cardText, deck, leaders, seats, type Card, type Engine } from '../../originals/shared'
import type { TowerPlay } from '../plays'

export const LIMIT = 30
export const ROUNDS = 5

interface Player {
  total: number // banked through the previous round
  points: number
  escaped: boolean
  insured: boolean
  gambled: boolean
}

interface State {
  round: number
  turn: number
  height: number
  locked: boolean
  players: Player[]
  hands: Card[][]
  pile: Card[]
  played: Card[]
  plays: TowerPlay[]
  lastActor: number
  lastAction: string
}
export type View = Omit<State, 'hands' | 'pile'> & { hand: Card[] }
type Action = { type: 'build'; index: number } | { type: 'escape' } | { type: 'gamble' }

function deal(totals: number[], round: number): State {
  const pile = deck()
  return {
    round,
    turn: (round - 1) % totals.length,
    height: 0,
    locked: false,
    players: totals.map((total) => ({
      total,
      points: 0,
      escaped: false,
      insured: false,
      gambled: false,
    })),
    hands: totals.map(() => pile.splice(-5)),
    pile,
    played: [],
    plays: [],
    lastActor: -1,
    lastAction: '탑 건설 시작',
  }
}

export function preview(height: number, card: Card, gamble = false) {
  const next = Math.max(0, height + (card.suit === 'C' ? -card.rank : card.rank))
  const points = next > LIMIT ? 0 : card.rank * (card.suit === 'D' ? 2 : 1) * (gamble ? 2 : 1)
  return { height: next, points }
}

export function earned(p: Player) {
  return p.escaped ? p.points : p.insured ? Math.floor(p.points / 2) : 0
}

export function solo(players: Player[]) {
  return players.filter((p) => !p.escaped).length === 1
}

function move(s: State, seat: number, a: Action): State {
  if (seat < 0 || seat !== s.turn || !a) return s
  const me = { ...s.players[seat] }
  const players = s.players.map((p, i) => (i === seat ? me : p))
  const plays = [...(s.plays ?? [])]
  const base = { actor: seat, stage: plays.length + 1, before: s.height }
  const next = { ...s, players, plays, lastActor: seat, locked: false, turn: -1 }
  if (a.type === 'escape') {
    if (s.locked) return s
    me.escaped = true
    plays.push({ ...base, kind: 'escape', card: null, after: s.height, points: me.points })
    next.lastAction = '탈출 · ' + me.points + '점 확정'
  } else {
    let card: Card
    if (a.type === 'gamble' && !me.gambled && s.pile.length) {
      next.pile = s.pile.slice()
      card = next.pile.pop()!
      me.gambled = true
    } else if (a.type === 'build' && Number.isInteger(a.index) && s.hands[seat][a.index]) {
      card = s.hands[seat][a.index]
      next.hands = s.hands.slice()
      next.hands[seat] = s.hands[seat].filter((_, i) => i !== a.index)
    } else return s

    next.played = [...s.played, card]
    const effect = preview(s.height, card, a.type === 'gamble')
    next.height = effect.height
    const bust = next.height > LIMIT
    const auto = !bust && (next.hands[seat].length === 0 || solo(s.players))
    const bonus = bust
      ? undefined
      : card.suit === 'S' && !solo(s.players)
        ? '봉쇄'
        : card.suit === 'H' && !me.insured
          ? '보험'
          : card.suit === 'D'
            ? '점수 2배'
            : card.suit === 'C'
              ? '철거'
              : undefined
    plays.push({
      ...base,
      kind: a.type,
      card,
      after: next.height,
      points: effect.points,
      bust,
      bonus,
      bank: auto ? me.points + effect.points : undefined,
    })
    next.lastAction = (a.type === 'gamble' ? '도박 ' : '건설 ') + cardText(card)
    if (bust) {
      next.lastAction += ' · 탑 붕괴'
      return next
    }
    me.points += effect.points
    me.insured ||= card.suit === 'H'
    me.escaped = auto
    next.locked = card.suit === 'S' && !solo(s.players)
    next.lastAction += ' · +' + effect.points + '점' + (me.escaped ? ' 확정' : '')
  }
  // Escaped players keep their points and their cards still contribute to the tower.
  for (let offset = 1; offset < players.length; offset++) {
    const i = (seat + offset) % players.length
    if (!players[i].escaped) {
      next.turn = i
      break
    }
  }
  return next
}

// Count only cards visible to this seat. Hidden hands and the order of the pile stay unknown.
export function gambleOdds(v: View) {
  const known = new Set([...v.hand, ...v.played].map(cardText))
  let safe = 0,
    gain = 0,
    count = 0
  for (const suit of ['S', 'H', 'D', 'C'] as const) {
    for (let rank = 1; rank <= 13; rank++) {
      const card = { suit, rank }
      if (known.has(cardText(card))) continue
      const effect = preview(v.height, card, true)
      if (effect.height <= LIMIT) safe++
      gain += effect.points
      count++
    }
  }
  return { chance: safe / count, gain: gain / count }
}

function choose(v: View): Action {
  const me = v.players[v.turn]
  const alone = solo(v.players)
  const atRisk = me.points - earned(me)
  // Compare the extra points against the cost of being trapped before the next turn.
  let best = v.locked ? -Infinity : 0
  let action: Action = { type: 'escape' }
  if (!me.gambled) {
    const { chance, gain } = gambleOdds(v)
    const value = gain - (1 - chance) * atRisk - (alone ? 0 : 0.15 * (gain + atRisk))
    if (value > best) {
      best = value
      action = { type: 'gamble' }
    }
  }
  v.hand.forEach((card, index) => {
    const { height, points } = preview(v.height, card)
    const risk = alone || v.hand.length === 1 ? 0 : Math.max(0, (height - 16) / 24)
    const loss = me.insured || card.suit === 'H' ? 0.5 : 1
    const value = height > LIMIT ? -atRisk : points - risk * loss * (me.points + points)
    if (value > best) {
      best = value
      action = { type: 'build', index }
    }
  })
  return action
}

function totals(s: State) {
  return s.players.map((p) => p.total + earned(p))
}
export const engine: Engine<State, View, Action> = {
  id: 'collapse',
  min: 2,
  max: 5,
  create: (n) =>
    deal(
      seats(n, () => 0),
      1,
    ),
  project({ hands, pile: _pile, ...table }, seat) {
    return { ...table, hand: hands[seat] ?? [] }
  },
  move,
  bot: (s, seat) => (seat >= 0 && seat === s.turn ? choose(engine.project(s, seat)) : null),
  info(s) {
    const info = { round: s.round, label: s.lastAction }
    if (s.turn >= 0) return info
    const final = s.round === ROUNDS
    const scores = final ? totals(s) : s.players.map(earned)
    const detail =
      (s.height > LIMIT ? s.lastAction : '전원 탈출') +
      (final ? ' · 5라운드 누적 점수' : ' · 이번 라운드 획득 점수')
    return { ...info, result: { final, detail, scores, winners: leaders(scores) } }
  },
  next: (s) => (s.turn === -1 && s.round < ROUNDS ? deal(totals(s), s.round + 1) : s),
}
