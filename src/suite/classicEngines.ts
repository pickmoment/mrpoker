import type { Plugin } from './types'
import * as indian from '../game'
import * as bj from '../games/blackjack/engine'

type Engine<S, V, A> = Omit<Plugin<S, V, A>, 'Help' | 'Screen'>
interface IndianState {
  game: indian.Game
  cards: indian.Pair<number>
  revealAt: number
}
export interface IndianView {
  game: indian.Game
  opponentCard?: number
}

function deal(game: indian.Game): IndianState {
  return {
    game,
    cards: [indian.drawCard(), indian.drawCard()],
    revealAt: game.phase === 'reveal' ? Date.now() + 1600 : 0,
  }
}

export const indianEngine: Engine<IndianState, IndianView, indian.Action> = {
  id: 'indian',
  min: 2,
  max: 2,
  create(count, rules) {
    if (count !== 2) throw Error('인디언 포커는 2명이 필요합니다.')
    return deal(indian.newGame(rules.stack))
  },
  project({ game, cards }, seat) {
    return seat === 0 || seat === 1 ? { game, opponentCard: cards[1 - seat] } : { game }
  },
  move(state, seat, action) {
    if (seat !== 0 && seat !== 1) return state
    const game = indian.act(state.game, seat, action)
    return {
      ...state,
      game,
      revealAt: game.phase === 'reveal' ? Date.now() + (game.folded === null ? 1300 : 550) : 0,
    }
  },
  bot({ game, cards }, seat) {
    if (game.phase !== 'betting' || seat !== game.turn) return null
    return indian.botAction(game, game.turn, cards[1 - seat])
  },
  tick(state, now) {
    if (state.game.phase !== 'reveal' || state.revealAt > now) return state
    return { ...state, game: indian.settle(state.game, state.cards), revealAt: 0 }
  },
  info({ game }) {
    const round = game.hand
    if (game.phase === 'result') {
      const label = game.winner === null ? '무승부' : game.folded === null ? '카드 공개' : '폴드 승'
      const detail = game.cards?.join(' / ') + ' · ' + label + ' · 팟 ' + game.pot
      return {
        round,
        label,
        result: {
          detail,
          scores: game.stacks,
          final: game.stacks.includes(0),
          winners: game.winner === null ? [] : [game.winner],
        },
      }
    }
    const action = game.last?.action
    const label = !action
      ? '카드 배분'
      : action.type === 'raise'
        ? '레이즈 +' + action.amount
        : { fold: '폴드', call: '콜', check: '체크' }[action.type]
    return { round, label }
  },
  next(state) {
    if (state.game.phase !== 'result' || state.game.stacks.includes(0)) return state
    return deal(indian.nextHand(state.game))
  },
}

interface BlackjackState {
  game: bj.Game
  drawAt: number
}

function blackjack(game: bj.Game, now = Date.now()): BlackjackState {
  return { game, drawAt: game.phase === 'dealer' ? now + 950 : 0 }
}

export const blackjackEngine: Engine<BlackjackState, bj.Game, bj.Action> = {
  id: 'blackjack',
  min: 1,
  max: bj.MAX_PLAYERS,
  create: (count, rules) => blackjack(bj.newGame(count, rules.stack)),
  project: ({ game }) => game,
  move: ({ game }, seat, action) => blackjack(bj.act(game, seat, action)),
  bot({ game }, seat) {
    const moves = bj.legal(game, seat)
    if (moves.bet) return { type: 'bet', amount: moves.minBet }
    if (!moves.hit) return null
    const cards = game.players[seat].hands[game.hand].cards
    const value = bj.score(cards)
    if (moves.split && [1, 8].includes(cards[0].rank)) return { type: 'split' }
    if (moves.double && value === 11) return { type: 'double' }
    const dealer = bj.score(game.dealer)
    return { type: value >= 17 || (value >= 13 && dealer >= 2 && dealer <= 6) ? 'stand' : 'hit' }
  },
  tick(state, now) {
    if (state.game.phase !== 'dealer' || state.drawAt > now) return state
    return blackjack(bj.dealerStep(state.game), now)
  },
  info({ game }) {
    const { round, players } = game
    if (game.phase !== 'result') {
      const label = { betting: '베팅', playing: '플레이어 차례', dealer: '딜러 차례' }[game.phase]
      return { round, label }
    }
    const score = bj.score(game.dealer)
    const detail =
      '딜러 ' +
      score +
      '점' +
      (score > 21 ? ' · 버스트' : score === 21 && game.dealer.length === 2 ? ' · 블랙잭' : '')
    return {
      round,
      label: detail,
      result: {
        detail,
        winners: players.flatMap((p, i) => (p.net > 0 ? [i] : [])),
        scores: players.map((p) => p.stack),
        final: bj.isOver(game),
      },
    }
  },
  next(state) {
    if (state.game.phase !== 'result' || bj.isOver(state.game)) return state
    return blackjack(bj.nextRound(state.game))
  },
}
