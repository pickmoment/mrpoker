import { SUITS } from '../blackjack/engine/types'
import {
  canAct,
  cardText,
  deck,
  leaders,
  noNext,
  randomInt,
  seats,
  type Card,
  type Engine,
} from '../originals/shared'

type Mode = 'vault' | 'predator'
type Safe = { target: Card; reward: number }
export interface Reveal {
  cards: Card[]
  gains: number[]
  safes: Safe[]
}
interface Board {
  mode: Mode
  round: number
  scores: number[]
  safes: Safe[]
  log: Reveal[]
}
interface State extends Board {
  hands: Card[][]
  picks: (number | null)[]
  revealUntil: number
}
export interface View extends Board {
  hand: Card[]
  submitted: boolean[]
  choice: number | null
  revealing: boolean
}
type Action = { type: 'submit'; index: number; round: number }
export const rounds = { vault: 12, predator: 8 }
export const spotlightMs = 1750
export const overviewMs = 1550
const openingTime = (cards: Card[]) => new Set(cards.map((c) => c.suit)).size * spotlightMs
export const symbol = { S: '♠', H: '♥', D: '♦', C: '♣' }

// Only settled cards carry gains. The new safe's reward belongs to the next exchange.
export function vaultResults(entry: Reveal) {
  return entry.safes.map(({ target, reward }) => {
    const bids = entry.cards.flatMap((c, i) => (c.suit === target.suit ? [i] : []))
    const winner = bids.find((i) => entry.gains[i] > 0)
    return { target, reward, bids, winner }
  })
}

export function beats(a: Card, b: Card) {
  const step = (SUITS.indexOf(b.suit) - SUITS.indexOf(a.suit) + 4) % 4
  if (step === 0) return a.rank > b.rank
  if (step === 2) return a.rank < b.rank
  return step === 1
}

function priority(card: Card, target: Card) {
  return Math.abs(card.rank - target.rank) * 14 + card.rank
}

function reveal(s: State): State {
  const cards = s.hands.map((h, i) => h[s.picks[i]!])
  const hands = s.hands.map((h, i) => h.filter((_, j) => j !== s.picks[i]))
  const gains = cards.map((c) =>
    s.mode === 'predator' ? cards.filter((other) => beats(c, other)).length : 0,
  )
  const safes = s.safes.map((safe) => {
    const bids = cards.flatMap((c, i) => (c.suit === safe.target.suit ? [i] : []))
    if (!bids.length) return safe
    const best = bids.reduce((a, b) =>
      priority(cards[a], safe.target) < priority(cards[b], safe.target) ? a : b,
    )
    gains[best] = safe.reward
    return { target: cards[best], reward: bids.length }
  })
  return {
    ...s,
    hands,
    safes,
    scores: s.scores.map((x, i) => x + gains[i]),
    log: [...s.log, { cards, gains, safes: s.safes }],
    revealUntil: Date.now() + (s.mode === 'vault' ? openingTime(cards) + overviewMs : 2800),
  }
}

// Estimate threats from public plays and our own hand only. Do not inspect pending picks.
function choose(s: State, hand: Card[]) {
  const known = new Set([...hand, ...s.log.flatMap((entry) => entry.cards)].map(cardText))
  const unseen = SUITS.flatMap((suit) => seats(13, (i) => ({ suit, rank: i + 1 }))).filter(
    (c) => !known.has(cardText(c)) && (s.mode === 'predator' || c.rank !== 7),
  )
  const values = hand.map((c) => {
    const noise = randomInt(100) / 100
    if (s.mode === 'predator') {
      // Weight suits opponents have been favoring, but discount cards already spent.
      const recent = s.log.slice(-2).flatMap((x) => x.cards)
      const wins = unseen.filter((other) => beats(c, other)).length
      return (
        wins / unseen.length + recent.filter((other) => beats(c, other)).length * 0.018 + noise * 0.13
      )
    }
    const { target, reward } = s.safes[SUITS.indexOf(c.suit)]
    const threats = unseen.filter(
      (b) => b.suit === c.suit && priority(b, target) < priority(c, target),
    ).length
    const follow = hand.some((b) => b.suit === c.suit && Math.abs(c.rank - b.rank) === 1)
    return reward / (1 + threats * 0.25) + (follow ? 0.16 : 0) + noise * 0.58
  })
  return values.indexOf(Math.max(...values))
}

function game(mode: Mode): Engine<State, View, Action> {
  return {
    id: mode,
    min: 2,
    max: 4,
    create(n) {
      const pile = deck().filter((c) => mode === 'predator' || c.rank !== 7)
      const safes =
        mode === 'vault' ? SUITS.map((suit) => ({ target: { suit, rank: 7 }, reward: 1 })) : []
      const hands = seats(n, () =>
        pile
          .splice(0, rounds[mode])
          .sort((a, b) => SUITS.indexOf(a.suit) - SUITS.indexOf(b.suit) || a.rank - b.rank),
      )
      return {
        mode,
        hands,
        safes,
        round: 1,
        picks: seats(n, () => null),
        scores: seats(n, () => 0),
        log: [],
        revealUntil: 0,
      }
    },
    project(s, seat) {
      const { mode, round, scores, safes, log } = s
      return {
        mode,
        round,
        scores,
        safes,
        log,
        hand: s.hands[seat] ?? [],
        submitted: s.picks.map((i) => i !== null),
        choice: s.revealUntil ? null : (s.picks[seat] ?? null),
        revealing: !!s.revealUntil,
      }
    },
    move(s, seat, a) {
      if (
        s.revealUntil ||
        !canAct(s.picks, seat) ||
        a?.type !== 'submit' ||
        a.round !== s.round ||
        !Number.isInteger(a.index) ||
        !s.hands[seat][a.index]
      )
        return s
      const next = { ...s, picks: s.picks.map((v, i) => (i === seat ? a.index : v)) }
      return next.picks.includes(null) ? next : reveal(next)
    },
    tick(s, now) {
      if (!s.revealUntil || s.round === rounds[mode] || now < s.revealUntil) return s
      return { ...s, round: s.round + 1, revealUntil: 0, picks: s.picks.map(() => null) }
    },
    bot(s, seat) {
      if (s.revealUntil || !canAct(s.picks, seat)) return null
      return { type: 'submit', index: choose(s, s.hands[seat]), round: s.round }
    },
    info(s) {
      const { round, scores } = s
      if (!s.revealUntil)
        return {
          round,
          label: '비밀 제출 · ' + s.picks.filter((x) => x !== null).length + '/' + scores.length,
        }
      const cards = s.log.at(-1)!.cards
      const label = mode === 'vault' ? '금고별 승자 공개' : cards.map(cardText).join(' · ')
      if (round < rounds[mode]) return { round, label }
      const detail =
        round + '회 대결 · ' + (mode === 'vault' ? '금고에서 꺼낸 카드' : '상대를 이긴 횟수') + ' 합계'
      const revealMs = mode === 'vault' ? openingTime(cards) : undefined
      return {
        round,
        label,
        result: { scores, winners: leaders(scores), final: true, detail, revealMs },
      }
    },
    next: noNext,
  }
}
export const vault = game('vault')
export const predator = game('predator')
