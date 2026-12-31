import { act, botAction, drawCard, newGame, nextHand, settle } from '../game'
import type { Game, Pair } from '../game'
import type { Room, RoomView } from '../relay'

export function practice(onChange: (view: RoomView) => void): Room {
  let game = newGame()
  let cards: Pair<number> = [drawCard(), drawCard()]
  let timer: number | undefined

  function show(next: Game) {
    game = next
    onChange({ game, status: 'playing', pending: false, message: '', seat: 0, opponentCard: cards[1] })
    if (game.phase === 'reveal') {
      timer = window.setTimeout(() => show(settle(game, cards)), 750)
    } else if (game.phase === 'betting' && game.turn === 1) {
      timer = window.setTimeout(
        () => show(act(game, 1, botAction(game, 1, cards[0]))),
        1100 + Math.random() * 600,
      )
    }
  }

  show(game)
  return {
    act(action) {
      if (game.phase === 'betting' && game.turn === 0) show(act(game, 0, action))
    },
    next() {
      if (game.phase !== 'result') return
      cards = [drawCard(), drawCard()]
      show(nextHand(game))
    },
    emote() {},
    leave() {
      clearTimeout(timer)
    },
  }
}
