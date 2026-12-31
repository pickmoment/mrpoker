import {
  act,
  betAllowed,
  isAction,
  isGame,
  isOver,
  legal,
  MAX_PLAYERS,
  nextRound,
  type Action,
  type Game,
} from '../engine'
import { newId } from '../../../relay/local'
import { isId, isObject } from '../../../relay/transport'

/** Public snapshot. No nicknames, socket identifiers or future draws. */
export interface Table {
  kind: 'bj1'
  ids: string[]
  deal: string
  game: Game | null
  rematch: number[]
}

export function isTable(value: unknown): value is Table {
  if (!isObject(value) || value.kind !== 'bj1' || !isId(value.deal)) return false
  const { ids, game, rematch } = value
  if (
    !Array.isArray(ids) ||
    !ids.length ||
    ids.length > MAX_PLAYERS ||
    !ids.every(isId) ||
    new Set(ids).size !== ids.length
  )
    return false
  if (
    !Array.isArray(rematch) ||
    rematch.length >= ids.length ||
    !rematch.every((n) => Number.isInteger(n) && n >= 0 && n < ids.length) ||
    new Set(rematch).size !== rematch.length
  )
    return false
  if (game === null) return rematch.length === 0
  return (
    ids.length >= 2 &&
    isGame(game) &&
    game.players.length === ids.length &&
    (!rematch.length || isOver(game))
  )
}

export type Move = Action | 'next'

export function allowed(table: Table, seat: number, move: unknown): move is Move {
  const { game, rematch } = table
  if (!game || !game.players[seat]) return false
  if (move === 'next') return game.phase === 'result' && !rematch.includes(seat)
  if (!isAction(move)) return false
  const limits = legal(game, seat)
  return limits[move.type] && (move.type !== 'bet' || betAllowed(move.amount, limits.maxBet))
}

/** Only the host draws cards. A new deal also invalidates any late requests. */
export function applyMove(table: Table, seat: number, move: Move): Table {
  const game = table.game!
  if (move !== 'next') return { ...table, game: act(game, seat, move) }
  if (isOver(game) && table.rematch.length + 1 < table.ids.length) {
    return { ...table, rematch: [...table.rematch, seat] }
  }
  return { ...table, game: nextRound(game), rematch: [], deal: newId() }
}
