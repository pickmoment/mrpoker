export const INITIAL_STACK = 1000
export const ANTE = 50
export type Seat = 0 | 1
export type Pair<T> = [T, T]
export type Card = number

/** A raise amount is the increase *after* matching the outstanding bet. */
export type Action = { type: 'check' | 'call' | 'fold' } | { type: 'raise'; amount: number }

export interface Game {
  hand: number
  phase: 'betting' | 'reveal' | 'result'
  turn: Seat
  stacks: Pair<number>
  bets: Pair<number>
  pot: number
  last: { seat: Seat; action: Action } | null
  cards: Pair<Card> | null
  winner: Seat | null
  folded: Seat | null
}

export interface LegalActions {
  fold: boolean
  check: boolean
  call: number
  minRaise: number
  maxRaise: number
}

export function other(seat: Seat): Seat {
  return seat === 0 ? 1 : 0
}

export function isAllIn(game: Game): boolean {
  if (game.phase !== 'betting' || game.last?.action.type !== 'raise') return false
  return game.stacks[other(game.turn)] === 0 || game.last.action.amount === game.stacks[game.turn]
}

function opener(hand: number): Seat {
  return hand % 2 === 1 ? 0 : 1
}

function deal(hand: number, stacks: Pair<number>): Game {
  // Neither player can win more than the effective stack in heads-up play.
  const ante = Math.min(ANTE, ...stacks)
  return {
    hand,
    turn: opener(hand),
    phase: Math.min(...stacks) === ante ? 'reveal' : 'betting',
    stacks: [stacks[0] - ante, stacks[1] - ante],
    bets: [ante, ante],
    pot: ante * 2,
    last: null,
    cards: null,
    winner: null,
    folded: null,
  }
}

export function newGame(stack = INITIAL_STACK): Game {
  if (!Number.isInteger(stack) || stack < 1 || stack > 2 * INITIAL_STACK)
    throw new Error('시작 칩을 확인하세요.')
  return deal(1, [stack, stack])
}

export function nextHand(game: Game): Game {
  if (game.phase !== 'result') throw new Error('아직 승부가 끝나지 않았습니다.')
  return game.stacks.includes(0) ? newGame() : deal(game.hand + 1, game.stacks)
}

export function legal(game: Game, seat: Seat): LegalActions {
  if (game.phase !== 'betting' || seat !== game.turn) {
    return { fold: false, check: false, call: 0, minRaise: 0, maxRaise: 0 }
  }
  const opponent = other(seat)
  const call = game.bets[opponent] - game.bets[seat]
  const maxRaise = Math.min(game.stacks[seat] - call, game.stacks[opponent])
  return { fold: true, check: call === 0, call, minRaise: Math.min(ANTE, maxRaise), maxRaise }
}

export function act(game: Game, seat: Seat, action: Action): Game {
  if (game.phase !== 'betting' || seat !== game.turn || !isAction(action)) {
    throw new Error('지금은 해당 행동을 할 수 없습니다.')
  }
  const { call, minRaise, maxRaise } = legal(game, seat)
  const next: Game = { ...game, last: { seat, action } }
  switch (action.type) {
    case 'check':
      if (call) throw new Error('상대의 베팅이 있어 체크할 수 없습니다.')
      if (game.last?.action.type === 'check') next.phase = 'reveal'
      else next.turn = other(seat)
      break
    case 'fold':
      next.phase = 'reveal'
      next.folded = seat
      break
    case 'raise':
    case 'call': {
      const raise = action.type === 'raise' ? action.amount : 0
      if (action.type === 'raise' && (raise < minRaise || raise > maxRaise)) {
        throw new Error('레이즈 금액이 범위를 벗어났습니다.')
      }
      if (!raise && !call) throw new Error('콜할 금액이 없습니다.')
      const cost = call + raise
      next.bets = [...game.bets]
      next.stacks = [...game.stacks]
      next.bets[seat] += cost
      next.stacks[seat] -= cost
      next.pot += cost
      if (raise) next.turn = other(seat)
      else next.phase = 'reveal'
      break
    }
  }
  return next
}

function outcome(folded: Seat | null, cards: Pair<Card>): Seat | null {
  if (folded !== null) return other(folded)
  return cards[0] === cards[1] ? null : cards[0] > cards[1] ? 0 : 1
}

/** Retain pot and bets for presentation. Result stacks already include the payout. */
export function settle(game: Game, cards: Pair<Card>): Game {
  if (game.phase !== 'reveal' || !isPair(cards, isCard)) throw new Error('카드를 공개할 수 없습니다.')
  const winner = outcome(game.folded, cards)
  const stacks: Pair<number> = [...game.stacks]
  if (winner === null) {
    stacks[0] += game.bets[0]
    stacks[1] += game.bets[1]
  } else {
    stacks[winner] += game.pot
  }
  return { ...game, phase: 'result', cards: [...cards], winner, stacks }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isSeat(value: unknown): value is Seat {
  return value === 0 || value === 1
}

function isPair<T>(value: unknown, test: (item: unknown) => item is T): value is Pair<T> {
  return Array.isArray(value) && value.length === 2 && test(value[0]) && test(value[1])
}

function isChips(value: unknown): value is number {
  return (
    typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 2 * INITIAL_STACK
  )
}

export function isCard(value: unknown): value is Card {
  return isChips(value) && value >= 1 && value <= 10
}

export function isAction(value: unknown): value is Action {
  if (!isRecord(value)) return false
  const size = Object.keys(value).length
  if (value.type === 'raise') return size === 2 && isChips(value.amount) && value.amount > 0
  return size === 1 && (value.type === 'fold' || value.type === 'check' || value.type === 'call')
}

/** Validate untrusted JSON at the relay boundary, including chip conservation. */
export function isGame(value: unknown, stack = INITIAL_STACK): value is Game {
  if (!isChips(stack) || stack === 0) return false
  const validBalance = (n: unknown): n is number =>
    typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 2 * stack
  if (!isRecord(value) || Object.keys(value).length !== 10) return false
  const { hand, phase, turn, stacks, bets, pot, last, cards, winner, folded } = value
  if (typeof hand !== 'number' || !Number.isSafeInteger(hand) || hand < 1 || !isSeat(turn)) return false
  if (
    !isPair(stacks, validBalance) ||
    !isPair(bets, isChips) ||
    Math.min(...bets) < 1 ||
    pot !== bets[0] + bets[1]
  )
    return false
  if (folded !== null && !isSeat(folded)) return false

  // Undo a displayed payout to validate the final betting position.
  const remaining: Pair<number> = [...stacks]
  if (phase === 'result') {
    if (!isPair(cards, isCard)) return false
    const expected = outcome(folded, cards)
    if (winner !== expected) return false
    if (expected === null) {
      remaining[0] -= bets[0]
      remaining[1] -= bets[1]
    } else {
      remaining[expected] -= pot
    }
  } else if ((phase !== 'betting' && phase !== 'reveal') || winner !== null || cards !== null) {
    return false
  }
  const shortest = Math.min(...remaining)
  if (shortest < 0 || remaining[0] + remaining[1] + pot !== 2 * stack) return false
  const difference = bets[other(turn)] - bets[turn]
  if (difference < 0 || difference > remaining[turn]) return false
  if (last === null) {
    return (
      folded === null &&
      turn === opener(hand) &&
      difference === 0 &&
      (phase === 'betting' ? bets[0] === ANTE && shortest > 0 : bets[0] <= ANTE && shortest === 0)
    )
  }
  if (!isRecord(last) || Object.keys(last).length !== 2 || !isSeat(last.seat) || !isAction(last.action))
    return false
  if (Math.min(...bets) < ANTE) return false
  if (phase === 'betting') {
    if (folded !== null || last.seat === turn) return false
    if (last.action.type === 'check') {
      return last.seat === opener(hand) && difference === 0 && bets[0] === ANTE && shortest > 0
    }
    return (
      last.action.type === 'raise' &&
      last.action.amount === difference &&
      (difference >= ANTE || remaining[turn] === difference || shortest === 0)
    )
  }
  if (last.seat !== turn) return false
  if (last.action.type === 'fold') return folded === turn
  if (folded !== null || difference !== 0) return false
  if (last.action.type === 'call') return bets[0] > ANTE && (bets[0] >= 2 * ANTE || shortest === 0)
  return last.action.type === 'check' && turn !== opener(hand) && bets[0] === ANTE && shortest > 0
}
