import { SUITS } from '../../blackjack/engine/types'
import type { Play } from '../plays'
import {
  cardText,
  deck,
  leaders,
  randomInt,
  seats,
  type Card,
  type Engine,
} from '../../originals/shared'

type Suit = Card['suit']
export const names = { S: '제국', H: '성국', D: '공화국', C: '연방' }
export const symbols = { S: '♠', H: '♥', D: '♦', C: '♣' }
export const rounds = 3
export const handSize = 5
type Power = Record<Suit, number>
type Action = { type: 'play' | 'plot'; index: number; target: Suit }
type Plot = { actor: number; target: Suit; card: Card }

interface PublicState {
  round: number
  turn: number
  played: number
  plays: Play[]
  lastActor: number
  label: string
  power: Power
  scores: number[]
  gains: number[]
}
interface State extends PublicState {
  hands: Card[][]
  loyal: Card[]
  plots: Plot[]
}
export interface View extends PublicState {
  hand: Card[]
  loyal: (Card | null)[]
  plots: (Omit<Plot, 'card'> & { card: Card | null })[]
}

function deal(round: number, scores: number[]): State {
  const cards = deck()
  const actions = cards.filter((c) => c.rank > 2)
  return {
    round,
    turn: (round - 1) % scores.length,
    played: 0,
    plays: [],
    lastActor: -1,
    label: '비밀 충성 카드 배정',
    power: { S: 0, H: 0, D: 0, C: 0 },
    scores,
    gains: scores.map(() => 0),
    hands: scores.map(() => actions.splice(0, handSize)),
    loyal: cards.filter((c) => c.rank <= 2).slice(0, scores.length),
    plots: [],
  }
}

export function effect(card: Card, target: Suit) {
  return card.suit === target ? card.rank : -card.rank
}

export function placement(power: Power, suit: Suit) {
  return 1 + SUITS.filter((other) => power[other] > power[suit]).length
}

function play(state: State, seat: number, action: Action): State {
  if (
    state.turn < 0 ||
    state.turn !== seat ||
    (action?.type !== 'play' && action?.type !== 'plot') ||
    !SUITS.includes(action.target) ||
    !Number.isInteger(action.index)
  )
    return state
  const { target, index } = action
  const card = state.hands[seat][index]
  const secret = action.type === 'plot'
  if (!card || (secret && state.plots.some((p) => p.actor === seat))) return state

  const power = { ...state.power }
  const plots = secret ? [...state.plots, { actor: seat, target, card }] : state.plots
  const played = state.played + 1
  const hands = state.hands.map((h, i) => (seat === i ? h.filter((_, n) => index !== n) : h))
  const done = played === hands.length * handSize
  if (!secret) power[target] += effect(card, target)
  const base = { actor: seat, target, stage: Math.ceil(played / hands.length) }
  const play: Play = secret
    ? { ...base, kind: 'plot', card: null }
    : {
        ...base,
        kind: card.suit === target ? 'support' : 'attack',
        card,
        before: state.power[target],
        after: power[target],
      }
  const plays = [...(state.plays ?? []), play]
  if (done) for (const p of plots) power[p.target] += effect(p.card, p.target)
  const gains = done ? state.loyal.map((c) => [5, 3, 1, 0][placement(power, c.suit) - 1]) : state.gains
  const label =
    names[target] +
    (secret ? ' 비밀 공작' : (card.suit === target ? ' 지원 ' : ' 공격 ') + cardText(card))
  return {
    ...state,
    hands,
    plots,
    power,
    played,
    plays: done
      ? plays.map((p) =>
          p.kind === 'plot' ? { ...p, card: plots.find((plot) => plot.actor === p.actor)!.card } : p,
        )
      : plays,
    gains,
    label,
    turn: done ? -1 : (seat + 1) % hands.length,
    lastActor: seat,
    scores: done ? state.scores.map((score, i) => score + gains[i]) : state.scores,
  }
}

function project(s: State, seat: number): View {
  const { hands, loyal, plots, ...shared } = s
  return {
    ...shared,
    hand: hands[seat] ?? [],
    loyal: loyal.map((card, actor) => (actor === seat || s.turn < 0 ? card : null)),
    plots: plots.map(({ actor, target, card }) => ({
      actor,
      target,
      card: actor === seat || s.turn < 0 ? card : null,
    })),
  }
}

// Estimate rank across uncertain rival plots. Only the bot's own plot is known.
function choose(v: View, seat: number): Action {
  const home = v.loyal[seat]!.suit
  const known = { ...v.power }
  const plot = v.plots.find((p) => p.actor === seat)
  if (plot?.card) known[plot.target] += effect(plot.card, plot.target)
  const rivals = SUITS.filter((s) => s !== home)
  const uncertainty = 2 + v.hand.length + v.plots.filter((p) => !p.card).length
  let best = -Infinity
  let choice: Action = { type: 'play', index: 0, target: home }
  for (const [index, card] of v.hand.entries()) {
    for (const target of SUITS) {
      const after = { ...known, [target]: known[target] + effect(card, target) }
      const margin = after[home] - Math.max(...rivals.map((s) => after[s]))
      const edge = rivals.reduce((sum, s) => sum + Math.tanh((after[home] - after[s]) / uncertainty), 0)
      // Keep a strong card for the last rotation, especially when already ahead.
      const reserve = v.hand.length > 1 ? card.rank * 0.05 : 0
      const value = edge * 2 + margin * 0.09 - reserve + randomInt(60) / 100
      if (value <= best) continue
      best = value
      const hide = !plot && (target === home || card.rank >= 10 || v.hand.length <= 2)
      choice = { type: hide ? 'plot' : 'play', target, index }
    }
  }
  return choice
}

export const engine: Engine<State, View, Action> = {
  id: 'kingmaker',
  min: 3,
  max: 6,
  create: (count) =>
    deal(
      1,
      seats(count, () => 0),
    ),
  move: play,
  project,
  bot: (s, seat) => (s.turn >= 0 && s.turn === seat ? choose(project(s, seat), seat) : null),
  next: (s) => (s.turn < 0 && s.round < rounds ? deal(s.round + 1, s.scores) : s),
  info(s) {
    const { round, scores, power } = s
    if (s.turn >= 0) return { round, label: s.label }
    const final = round === rounds
    const reign = SUITS.filter((suit) => placement(power, suit) === 1)
      .map((suit) => names[suit])
      .join('·')
    const detail = reign + ' 1위 · ' + (final ? '3판 합계' : '이번 판 획득 승점')
    const points = final ? scores : s.gains
    return {
      round,
      label: detail,
      result: { scores: points, winners: leaders(points), final, detail },
    }
  },
}
