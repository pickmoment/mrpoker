import { cardId, outcome, profit, score } from './cards'
import { DECKS, INITIAL_STACK, MAX_PLAYERS, MIN_BET, SUITS } from './types'
import type { Action, Card, Game, Hand, Player } from './types'

function record(value: unknown, size: number): value is Record<string, unknown> {
  return (
    !!value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === size
  )
}

function chips(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

export function betAllowed(amount: number, stack: number) {
  return (
    chips(amount) &&
    chips(stack) &&
    amount > 0 &&
    amount <= stack &&
    (amount === stack || amount % MIN_BET === 0)
  )
}

export function isAction(value: unknown): value is Action {
  if (record(value, 2)) return value.type === 'bet' && chips(value.amount) && value.amount > 0
  return (
    record(value, 1) &&
    (value.type === 'hit' ||
      value.type === 'stand' ||
      value.type === 'double' ||
      value.type === 'split')
  )
}

function isCard(value: unknown): value is Card {
  return (
    record(value, 2) &&
    chips(value.rank) &&
    value.rank >= 1 &&
    value.rank <= 13 &&
    SUITS.some((suit) => suit === value.suit)
  )
}

function isHand(value: unknown): value is Hand {
  return (
    record(value, 4) &&
    chips(value.bet) &&
    value.bet > 0 &&
    typeof value.done === 'boolean' &&
    Array.isArray(value.cards) &&
    value.cards.length >= 2 &&
    value.cards.length <= 21 &&
    value.cards.every(isCard) &&
    (value.outcome === null ||
      value.outcome === 'blackjack' ||
      value.outcome === 'win' ||
      value.outcome === 'push' ||
      value.outcome === 'bust' ||
      value.outcome === 'lose')
  )
}

function isPlayer(value: unknown): value is Player {
  return (
    record(value, 4) &&
    chips(value.stack) &&
    chips(value.bet) &&
    Number.isSafeInteger(value.net) &&
    Array.isArray(value.hands) &&
    value.hands.length <= 2 &&
    value.hands.every(isHand)
  )
}

function isSnapshot(value: unknown): value is Game {
  return (
    record(value, 6) &&
    chips(value.round) &&
    value.round >= 1 &&
    (value.phase === 'betting' ||
      value.phase === 'playing' ||
      value.phase === 'dealer' ||
      value.phase === 'result') &&
    Number.isInteger(value.turn) &&
    Number.isInteger(value.hand) &&
    Array.isArray(value.dealer) &&
    value.dealer.length <= 17 &&
    value.dealer.every(isCard) &&
    Array.isArray(value.players) &&
    value.players.length >= 1 &&
    value.players.length <= MAX_PLAYERS &&
    value.players.every(isPlayer)
  )
}

// No additional card may be dealt once a hand has already reached its stop score.
function validDraws(cards: Card[], stop: number): boolean {
  for (let i = 2; i < cards.length; i++) {
    if (score(cards.slice(0, i)) >= stop) return false
  }
  return true
}

function validPlayer(player: Player, game: Game, initialStack: number): boolean {
  const { hands, bet, stack, net } = player
  const split = hands.length === 2
  const settled = game.phase === 'result'
  let opening = stack
  let total = 0
  if (game.phase === 'betting') {
    if (hands.length) return false
    opening += bet
  } else {
    if (!hands.length || !bet) return false
    if (split && hands[0].cards[0].rank !== hands[1].cards[0].rank) return false
    let risk = 0
    for (const hand of hands) {
      const doubled = hand.bet === bet * 2
      if (!doubled && hand.bet !== bet) return false
      if (doubled && (hand.cards.length !== 3 || !hand.done)) return false
      if (split && hand.cards[0].rank === 1 && (hand.cards.length !== 2 || !hand.done)) return false
      if (!validDraws(hand.cards, 21) || (!hand.done && score(hand.cards) >= 21)) return false
      risk += hand.bet
      if (settled) {
        const result = outcome(hand, split, game.dealer)
        if (result !== hand.outcome) return false
        total += profit(hand.bet, result)
      } else if (hand.outcome !== null) return false
    }
    opening += settled ? -total : risk
    if (opening < risk) return false
  }
  if (!chips(opening) || !opening || (game.round === 1 && opening !== initialStack)) return false
  return net === total && (!bet || betAllowed(bet, opening))
}

/** Validate public JSON, including phase, turn, card counts, stakes and payouts. */
export function isGame(value: unknown, initialStack = INITIAL_STACK): value is Game {
  if (!chips(initialStack) || initialStack === 0 || initialStack > 2 * INITIAL_STACK) return false
  if (!isSnapshot(value)) return false
  const { players, dealer, phase, turn, hand } = value
  if (!validDraws(dealer, 17)) return false
  if (phase === 'betting' && (dealer.length || players.every((p) => p.bet))) return false
  if (phase === 'playing' && dealer.length !== 1) return false
  if (phase === 'dealer' && (!dealer.length || score(dealer) >= 17)) return false
  if (phase === 'result' && (dealer.length < 2 || score(dealer) < 17)) return false
  const count = new Uint8Array(52)
  for (const card of dealer) if (++count[cardId(card)] > DECKS) return false
  let expectedSeat = -1
  let expectedHand = -1
  for (const [seat, player] of players.entries()) {
    if (!validPlayer(player, value, initialStack)) return false
    for (const [index, current] of player.hands.entries()) {
      for (const card of current.cards) if (++count[cardId(card)] > DECKS) return false
      if (!current.done && expectedSeat < 0) {
        expectedSeat = seat
        expectedHand = index
      }
    }
  }
  const playing = expectedSeat >= 0
  return (phase === 'playing') === playing && turn === expectedSeat && hand === expectedHand
}
