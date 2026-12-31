import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import {
  act,
  botAction,
  drawCard,
  isAction,
  isAllIn,
  isCard,
  isGame,
  legal,
  newGame,
  nextHand,
  settle,
  type Action,
  type Game,
  type Pair,
} from '../src/game'

function checkState(game: Game) {
  assert.ok(isGame(JSON.parse(JSON.stringify(game))), JSON.stringify(game))
  const unsettled = game.phase === 'result' ? 0 : game.pot
  assert.equal(game.stacks[0] + game.stacks[1] + unsettled, 2000)
  assert.equal(game.pot, game.bets[0] + game.bets[1])
  assert.equal(game.cards === null, game.phase !== 'result')
}

function showdown(raise: number, cards: Pair<number>): Game {
  const bet = act(newGame(), 0, { type: 'raise', amount: raise })
  return settle(act(bet, 1, { type: 'call' }), cards)
}

test('forced ante, two checks, reveal, settlement, alternating first action', () => {
  const game = newGame()
  assert.deepEqual(game.stacks, [950, 950])
  assert.equal(game.pot, 100)
  assert.deepEqual(legal(game, 0), { check: true, call: 0, fold: true, minRaise: 50, maxRaise: 950 })
  assert.deepEqual(legal(game, 1), { check: false, call: 0, fold: false, minRaise: 0, maxRaise: 0 })
  const checked = act(game, 0, { type: 'check' })
  assert.equal(checked.turn, 1)
  const reveal = act(checked, 1, { type: 'check' })
  assert.equal(reveal.phase, 'reveal')
  assert.throws(() => act(reveal, reveal.turn, { type: 'fold' }))
  assert.throws(() => settle(reveal, [0, 1]))
  const result = settle(reveal, [1, 10])
  assert.equal(result.winner, 1)
  assert.deepEqual(result.stacks, [950, 1050])
  assert.throws(() => settle(result, [3, 3]))
  const next = nextHand(result)
  assert.equal(next.hand, 2)
  assert.equal(next.turn, 1)
  assert.deepEqual(next.stacks, [900, 1000])
  assert.equal(next.last, null)
  for (const state of [game, checked, reveal, result, next]) checkState(state)
})

test('raise includes matching the previous bet, a tie refunds both players', () => {
  const game = newGame()
  const bet = act(game, 0, { type: 'raise', amount: 100 })
  assert.deepEqual(bet.bets, [150, 50])
  const raised = act(bet, 1, { type: 'raise', amount: 250 })
  assert.deepEqual(raised.bets, [150, 400])
  assert.equal(raised.pot, 550)
  assert.deepEqual(legal(raised, 0), {
    fold: true,
    check: false,
    call: 250,
    minRaise: 50,
    maxRaise: 600,
  })
  const reveal = act(raised, 0, { type: 'call' })
  const result = settle(reveal, [5, 5])
  assert.equal(result.winner, null)
  assert.deepEqual(result.stacks, [1000, 1000])
  assert.deepEqual(game, newGame())
  for (const state of [game, bet, raised, reveal, result]) checkState(state)
})

test('fold awards all committed chips regardless of card strength', () => {
  const bet = act(newGame(), 0, { type: 'raise', amount: 300 })
  const folded = act(bet, 1, { type: 'fold' })
  const result = settle(folded, [1, 10])
  assert.equal(result.folded, 1)
  assert.equal(result.winner, 0)
  assert.deepEqual(result.stacks, [1050, 950])
  checkState(folded)
  checkState(result)
})

test('effective all-in caps both seats, winner takes the match and restarts', () => {
  const game = nextHand(showdown(300, [1, 2]))
  assert.deepEqual(game.stacks, [600, 1300])
  assert.equal(legal(game, 1).maxRaise, 600)
  assert.throws(() => act(game, 1, { type: 'raise', amount: 601 }))
  const bet = act(game, 1, { type: 'raise', amount: 600 })
  assert.ok(isAllIn(bet))
  assert.ok(!isAllIn(act(game, 1, { type: 'raise', amount: 599 })))
  assert.equal(legal(bet, 0).maxRaise, 0)
  const result = settle(act(bet, 0, { type: 'call' }), [8, 9])
  assert.deepEqual(result.stacks, [0, 2000])
  assert.deepEqual(nextHand(result), newGame())
  for (const state of [game, bet, result]) checkState(state)
})

test('short all-in and partial ante do not strand a hand', () => {
  const game = nextHand(showdown(875, [9, 8]))
  assert.equal(legal(game, 1).minRaise, 25)
  const allIn = act(game, 1, { type: 'raise', amount: 25 })
  const call = act(allIn, 0, { type: 'call' })
  const short = nextHand(showdown(925, [5, 2]))
  assert.equal(short.phase, 'reveal')
  assert.deepEqual(short.bets, [25, 25])
  const won = settle(short, [2, 7])
  assert.deepEqual(won.stacks, [1950, 50])
  assert.equal(nextHand(won).phase, 'reveal')
  for (const state of [game, allIn, call, short, won, nextHand(won)]) checkState(state)
})

test('illegal moves and malformed relay input are rejected', () => {
  const game = newGame()
  assert.throws(() => act(game, 1, { type: 'check' }))
  assert.throws(() => act(game, 0, { type: 'call' }))
  assert.throws(() => settle(game, [1, 1]))
  assert.throws(() => nextHand(game))
  for (const amount of [-1, 0, 49, 100.5, 951, NaN, Infinity]) {
    assert.throws(() => act(game, 0, { type: 'raise', amount }))
  }
  const bet = act(game, 0, { type: 'raise', amount: 50 })
  assert.throws(() => act(bet, 1, { type: 'check' }))
  for (const value of [null, [], {}, { type: 'raise' }, { type: 'fold', extra: 'hidden' }, 'check']) {
    assert.equal(isAction(value), false)
  }
  for (const patch of [
    { turn: 2 },
    { cards: [2, 4] },
    { stacks: [1000, 1000] },
    { pot: 5 },
    { winner: 0 },
    { last: { action: { type: 'fold' }, seat: 0 } },
    { phase: 'result' },
    { folded: 1 },
    { hand: -1 },
  ])
    assert.equal(isGame({ ...game, ...patch }), false)
  const result = showdown(200, [5, 6])
  assert.equal(isGame({ ...result, winner: 0 }), false)
  assert.equal(isGame({ ...result, cards: [7, 7] }), false)
})

test('seeded bot matches always end and conserve chips across arbitrary actions', () => {
  let seed = 144
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
  let game = newGame()
  for (let i = 0; i < 1000; i++) {
    const cards: Pair<number> = [1 + Math.floor(random() * 10), 1 + Math.floor(random() * 10)]
    let moves = 0
    checkState(game)
    while (game.phase === 'betting') {
      assert.ok(++moves <= 22)
      const seat = game.turn
      const { maxRaise, minRaise } = legal(game, seat)
      const action: Action =
        maxRaise && random() < 0.25
          ? { type: 'raise', amount: minRaise + Math.floor(random() * (maxRaise - minRaise + 1)) }
          : botAction(game, seat, cards[seat === 0 ? 1 : 0], random)
      game = act(game, seat, action)
      checkState(game)
    }
    game = settle(game, cards)
    checkState(game)
    game = nextHand(game)
  }
  for (let i = 0; i < 100; i++) assert.ok(isCard(drawCard()))
})
