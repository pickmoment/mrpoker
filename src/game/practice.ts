import { ANTE, isCard, legal } from './rules'
import type { Action, Card, Game, Seat } from './rules'

/** Two independent draws, with replacement. The same rank can appear twice. */
export function drawCard(): Card {
  const byte = new Uint8Array(1)
  do {
    crypto.getRandomValues(byte)
  } while (byte[0]! >= 250)
  return (byte[0]! % 10) + 1
}

/** The bot knows only the public state and the card facing it. */
export function botAction(game: Game, seat: Seat, opponentCard: Card, random = Math.random): Action {
  const { check, call, minRaise, maxRaise } = legal(game, seat)
  if ((!check && !call) || !isCard(opponentCard)) throw new Error('봇이 행동할 수 없습니다.')
  const equity = (10.5 - opponentCard) / 10
  const price = call / (game.pot + call)
  const bluff = random() < 0.08
  const aggression = equity * equity * (call ? 0.55 : 1.25)
  if (maxRaise && (bluff || random() < aggression)) {
    const size = Math.round((game.pot * (0.5 + random())) / ANTE) * ANTE
    return { type: 'raise', amount: Math.min(maxRaise, Math.max(minRaise, size)) }
  }
  if (check) return { type: 'check' }
  return { type: equity + (random() - 0.5) * 0.24 < price ? 'fold' : 'call' }
}
