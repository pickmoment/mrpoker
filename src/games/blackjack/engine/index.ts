import { draw, score, outcome, profit } from './cards'
import { isAction, betAllowed } from './validation'
import {
  INITIAL_STACK,
  MAX_PLAYERS,
  MIN_BET,
  type Action,
  type Card,
  type Game,
  type Hand,
  type LegalActions,
  type Random,
} from './types'

export * from './types'
export { score } from './cards'
export { isAction, isGame, betAllowed } from './validation'

function start(round: number, stacks: number[]): Game {
  return {
    round,
    phase: 'betting',
    turn: -1,
    hand: -1,
    dealer: [],
    players: stacks.map((stack) => ({ stack, bet: 0, hands: [], net: 0 })),
  }
}

export function newGame(count = 1, stack = INITIAL_STACK): Game {
  if (!Number.isInteger(stack) || stack < 1 || stack > 2 * INITIAL_STACK)
    throw new Error('시작 칩을 확인하세요.')
  if (!Number.isInteger(count) || count < 1 || count > MAX_PLAYERS) {
    throw new Error('블랙잭은 1~6명이 참여할 수 있습니다.')
  }
  return start(1, Array(count).fill(stack))
}

export function isOver(game: Game): boolean {
  return game.phase === 'result' && game.players.some((player) => player.stack === 0)
}

export function nextRound(game: Game): Game {
  if (game.phase !== 'result') throw new Error('아직 정산이 끝나지 않았습니다.')
  return isOver(game)
    ? newGame(game.players.length)
    : start(
        game.round + 1,
        game.players.map((player) => player.stack),
      )
}

export function legal(game: Game, seat: number): LegalActions {
  const player = Number.isInteger(seat) ? game.players[seat] : undefined
  const moves: LegalActions = {
    bet: false,
    minBet: 0,
    maxBet: 0,
    hit: false,
    stand: false,
    double: false,
    split: false,
  }
  if (!player) return moves
  if (game.phase === 'betting' && !player.bet) {
    moves.bet = true
    moves.minBet = Math.min(MIN_BET, player.stack)
    moves.maxBet = player.stack
  }
  if (game.phase === 'playing' && game.turn === seat) {
    const hand = player.hands[game.hand]
    moves.hit = moves.stand = true
    moves.double = hand.cards.length === 2 && player.stack >= hand.bet
    moves.split = moves.double && player.hands.length === 1 && hand.cards[0].rank === hand.cards[1].rank
  }
  return moves
}

function makeHand(bet: number, cards: Card[] = []): Hand {
  return { bet, cards, done: false, outcome: null }
}

function deal(game: Game, random?: Random) {
  for (const player of game.players) player.hands = [makeHand(player.bet)]
  for (const player of game.players) player.hands[0].cards.push(draw(game, random))
  game.dealer.push(draw(game, random))
  for (const player of game.players) player.hands[0].cards.push(draw(game, random))
}

/** Finish automatic hands and focus the earliest unresolved hand in seat order. */
function advance(game: Game) {
  game.phase = 'dealer'
  game.turn = game.hand = -1
  game.players.forEach((player, seat) => {
    player.hands.forEach((hand, index) => {
      if (score(hand.cards) >= 21 || (player.hands.length === 2 && hand.cards[0].rank === 1)) {
        hand.done = true
      }
      if (!hand.done && game.turn < 0) {
        game.phase = 'playing'
        game.turn = seat
        game.hand = index
      }
    })
  })
}

/** Validate and apply one player's choice, leaving the previous snapshot untouched. */
export function act(game: Game, seat: number, action: Action, random?: Random): Game {
  if (!isAction(action) || !legal(game, seat)[action.type]) {
    throw new Error('지금은 해당 행동을 할 수 없습니다.')
  }
  const next = structuredClone(game)
  const player = next.players[seat]
  if (action.type === 'bet') {
    if (!betAllowed(action.amount, player.stack)) throw new Error('베팅 금액을 확인해 주세요.')
    player.bet = action.amount
    player.stack -= action.amount
    if (next.players.some((other) => !other.bet)) return next
    deal(next, random)
  } else {
    const hand = player.hands[next.hand]
    switch (action.type) {
      case 'stand':
        hand.done = true
        break
      case 'hit':
        hand.cards.push(draw(next, random))
        break
      case 'double':
        player.stack -= hand.bet
        hand.bet *= 2
        hand.cards.push(draw(next, random))
        hand.done = true
        break
      case 'split':
        player.stack -= hand.bet
        player.hands = hand.cards.map((card) => makeHand(hand.bet, [card]))
        for (const half of player.hands) half.cards.push(draw(next, random))
        break
    }
  }
  advance(next)
  return next
}

/** European no-hole-card rule: only now does the dealer receive the second card. */
export function dealerStep(game: Game, random?: Random): Game {
  if (game.phase !== 'dealer') throw new Error('딜러의 차례가 아닙니다.')
  const next = structuredClone(game)
  next.dealer.push(draw(next, random))
  if (score(next.dealer) < 17) return next
  next.phase = 'result'
  for (const player of next.players) {
    for (const hand of player.hands) {
      hand.outcome = outcome(hand, player.hands.length > 1, next.dealer)
      const gain = profit(hand.bet, hand.outcome)
      player.net += gain
      player.stack += hand.bet + gain
    }
  }
  return next
}
