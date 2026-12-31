import type { RoundInfo, Rules } from '../../suite/types'

export type GameId = 'onecard' | 'bluff' | 'bomb' | 'bigtwo' | 'speed'
export type Action =
  | { type: 'play'; cards: number[]; suit?: number; target?: number }
  | { type: 'draw' | 'pass' | 'flip' }
  | { type: 'accept' | 'challenge'; deadline?: number }

export interface Public {
  id: GameId
  round: number
  rules: Rules
  step: number
  turn: number
  lastActor: number
  label: string
  table: number[]
  result?: RoundInfo['result']
  // One Card and Big Two
  direction: number
  suit: number
  penalty: number
  first: number
  passes: number
  // Bluff
  claim: number
  declared: number
  declarer: number
  accepted: number[]
  deadline: number
  // Bomb
  lives: number[]
  chips: number[]
  pot: number
  // Speed
  stalled: boolean
}
export interface State extends Public {
  hands: number[][]
  deck: number[]
  discard: number[]
  stocks: number[][]
}
export interface View extends Public {
  hand: number[]
  sizes: number[]
  pile: number
  remaining: number
  stocks: number[]
}
export function project(state: State, seat: number): View {
  const { hands, deck, discard, stocks, ...view } = state
  return {
    ...view,
    hand: hands[seat] ?? [],
    sizes: hands.map((h) => h.length),
    remaining: deck.length,
    pile: discard.length,
    stocks: stocks.map((s) => s.length),
  }
}

export function nextSeat(state: State, seat = state.turn) {
  const n = state.hands.length
  return (seat + state.direction + n) % n
}

export function finish(state: State, winners: number[], detail: string) {
  state.result = {
    winners,
    scores: state.hands.map((h, i) => (winners.includes(i) ? 1 : -h.length - state.stocks[i].length)),
    final: true,
    detail,
  }
  state.turn = -1
  state.label = detail
}

export function remove(state: State, seat: number, pick: number[]) {
  state.hands[seat] = state.hands[seat].filter((c) => !pick.includes(c))
}
