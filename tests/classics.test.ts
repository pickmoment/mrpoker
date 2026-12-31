import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defaults } from '../src/suite/types'
import { indianEngine as indian, blackjackEngine as blackjack } from '../src/suite/classicEngines'
import { isGame as isIndian } from '../src/game'
import { isGame as isBlackjack } from '../src/games/blackjack/engine'

test('Indian projects only the opposing card and keeps the observer blind until timed settlement', () => {
  let state = indian.create(2, { ...defaults, stack: 2000 })
  state.cards = [8, 4]
  assert.deepEqual(indian.project(state, -1), { game: state.game })
  assert.equal(indian.project(state, 0).opponentCard, 4)
  assert.equal(indian.project(state, 1).opponentCard, 8)
  assert.equal(indian.move(state, -1, { type: 'check' }), state)
  assert.ok(indian.bot(state, 0))
  assert.equal(indian.bot(state, 1), null)
  state = indian.move(state, 0, { type: 'raise', amount: 1950 })
  state = indian.move(state, 1, { type: 'call' })
  assert.equal(indian.project(state, -1).game.cards, null)
  assert.equal(indian.info(state).result, undefined)
  assert.equal(indian.tick!(state, state.revealAt - 1), state)
  state = indian.tick!(state, state.revealAt)
  assert.deepEqual(indian.project(state, -1).game.cards, [8, 4])
  assert.deepEqual(indian.info(state).result?.scores, [4000, 0])
  assert.deepEqual(indian.info(state).result?.winners, [0])
  assert.ok(indian.info(state).result?.final)
  assert.ok(isIndian(state.game, 2000))
  assert.equal(indian.next(state), state)
})

test('Indian push has no winner and advances to the opposite opener', () => {
  let state = indian.create(2, { ...defaults, stack: 500 })
  state.cards = [7, 7]
  state = indian.move(state, 0, { type: 'check' })
  state = indian.move(state, 1, { type: 'check' })
  state = indian.tick!(state, state.revealAt)
  assert.deepEqual(indian.info(state).result?.winners, [])
  assert.deepEqual(indian.info(state).result?.scores, [500, 500])
  assert.equal(indian.next(state).game.turn, 1)
})

test('Blackjack solo and six-seat games use custom stack, legal bots, timed dealer and net winners', () => {
  for (const count of [1, 6]) {
    let state = blackjack.create(count, { ...defaults, stack: 500 })
    assert.ok(isBlackjack(state.game, 500))
    assert.equal(blackjack.bot(state, -1), null)
    assert.throws(() => blackjack.move(state, -1, { type: 'bet', amount: 50 }))
    for (let s = 0; s < count; s++) {
      const bet = blackjack.bot(state, s)!
      assert.deepEqual(bet, { type: 'bet', amount: 50 })
      state = blackjack.move(state, s, bet)
    }
    for (let step = 0; state.game.phase === 'playing' && step < 120; step++) {
      const seat = state.game.turn
      state = blackjack.move(state, seat, blackjack.bot(state, seat)!)
    }
    assert.equal(state.game.phase, 'dealer')
    for (let n = 0; n < 18 && state.game.phase === 'dealer'; n++) {
      assert.equal(blackjack.tick!(state, state.drawAt - 1), state)
      state = blackjack.tick!(state, state.drawAt)
    }
    const result = blackjack.info(state).result!
    assert.ok(isBlackjack(state.game, 500))
    assert.deepEqual(
      result.scores,
      state.game.players.map((p) => 500 + p.net),
    )
    assert.deepEqual(
      result.winners,
      state.game.players.flatMap((p, i) => (p.net > 0 ? [i] : [])),
    )
    assert.ok(!result.final)
    assert.equal(blackjack.next(state).game.round, 2)
  }
})
