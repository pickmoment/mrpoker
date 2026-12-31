import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  act,
  dealerStep,
  isAction,
  isGame,
  isOver,
  legal,
  newGame,
  nextRound,
  score,
  DECKS,
  type Card,
  type Game,
  type Action,
} from '../src/games/blackjack/engine'

// Select ranks deterministically from a fresh six-deck shoe in draw order.
function rig(...ranks: number[]) {
  const shoe = Array.from({ length: 52 * DECKS }, (_, i) => (Math.floor(i / DECKS) % 13) + 1)
  return () => {
    const index = shoe.findIndex((rank) => rank === ranks[0])
    assert.notEqual(index, -1, 'unexpected card request')
    ranks.shift()
    const fraction = (index + 0.5) / shoe.length
    shoe.splice(index, 1)
    return fraction
  }
}

function check(game: Game) {
  assert.ok(isGame(JSON.parse(JSON.stringify(game))), JSON.stringify(game))
  return game
}

const bet = (amount = 50): Action => ({ type: 'bet', amount })
const stand = { type: 'stand' } as const

test('aces count as eleven only when safe, face cards count as ten', () => {
  const cards = (...ranks: number[]): Card[] => ranks.map((rank) => ({ rank, suit: 'H' }))
  assert.equal(score(cards(1, 1, 8)), 20)
  assert.equal(score(cards(1, 1, 8, 13)), 20)
  assert.equal(score(cards(12, 11, 1)), 21)
})

test('two people bet independently, take turns and resolve against the same S17 dealer', () => {
  const random = rig(10, 8, 1, 8, 6, 9, 6)
  const initial = newGame(2)
  const waiting = check(act(initial, 1, bet(150), random))
  assert.equal(waiting.phase, 'betting')
  assert.equal(waiting.players[1].stack, 850)
  assert.deepEqual(initial, newGame(2))
  assert.throws(() => act(waiting, 1, bet()))
  const opening = check(act(waiting, 0, bet(), random))
  assert.equal(opening.turn, 0)
  assert.equal(opening.dealer.length, 1)
  assert.equal(opening.players[1].hands[0].cards.length, 2)
  assert.throws(() => act(opening, 1, stand))
  const next = check(act(opening, 0, stand))
  assert.equal(next.turn, 1)
  const dealer = check(act(next, 1, { type: 'hit' }, random))
  assert.equal(dealer.phase, 'dealer')
  assert.equal(dealer.dealer.length, 1)
  const result = check(dealerStep(dealer, random))
  assert.equal(result.phase, 'result')
  assert.equal(score(result.dealer), 17)
  assert.deepEqual(
    result.players.map((p) => p.stack),
    [1050, 850],
  )
  assert.deepEqual(
    result.players.map((p) => p.hands[0].outcome),
    ['win', 'bust'],
  )
  assert.throws(() => dealerStep(result))
  assert.deepEqual(
    check(nextRound(result)).players.map((p) => p.stack),
    [1050, 850],
  )
})

test('natural pays 3:2, pushes with dealer blackjack and beats non-natural 21', () => {
  for (const [ranks, net] of [
    [[1, 10], 0],
    [[7, 8, 6], 75],
    [[10, 10], 75],
  ] as const) {
    const random = rig(1, ranks[0], 13, ...ranks.slice(1))
    let game = check(act(newGame(), 0, bet(), random))
    assert.equal(game.phase, 'dealer')
    while (game.phase === 'dealer') game = check(dealerStep(game, random))
    assert.equal(game.players[0].net, net)
    assert.equal(game.players[0].stack, 1000 + net)
  }
})

test('split hands play individually, double draws once, and dealer bust settles both', () => {
  const random = rig(8, 6, 8, 3, 2, 10, 10, 10, 8)
  const initial = act(newGame(), 0, bet(100), random)
  assert.ok(legal(initial, 0).split)
  const split = check(act(initial, 0, { type: 'split' }, random))
  assert.equal(split.players[0].stack, 800)
  assert.equal(split.players[0].hands.length, 2)
  assert.ok(!legal(split, 0).split)
  const doubled = check(act(split, 0, { type: 'double' }, random))
  assert.equal(doubled.players[0].stack, 700)
  assert.equal(doubled.hand, 1)
  const hit = check(act(doubled, 0, { type: 'hit' }, random))
  assert.ok(!legal(hit, 0).double)
  const dealer = check(act(hit, 0, stand))
  const more = check(dealerStep(dealer, random))
  assert.equal(more.phase, 'dealer')
  const result = check(dealerStep(more, random))
  assert.equal(result.players[0].stack, 1300)
  assert.equal(result.players[0].net, 300)
  assert.deepEqual(
    result.players[0].hands.map((h) => h.outcome),
    ['win', 'win'],
  )
})

test('split aces automatically stand and a split 21 loses to a dealer natural', () => {
  const random = rig(1, 10, 1, 10, 9, 1)
  const opening = act(newGame(), 0, bet(500), random)
  const split = check(act(opening, 0, { type: 'split' }, random))
  assert.equal(split.phase, 'dealer')
  assert.ok(!isOver(split))
  const result = check(dealerStep(split, random))
  assert.deepEqual(
    result.players[0].hands.map((h) => h.outcome),
    ['lose', 'lose'],
  )
  assert.equal(result.players[0].net, -1000)
  assert.ok(isOver(result))
})

test('first settled bankruptcy ends the table, including while another seat still has chips', () => {
  const random = rig(7, 10, 10, 7, 10, 9)
  let game = act(newGame(2), 0, bet(1000), random)
  assert.ok(!isOver(game))
  game = act(game, 1, bet(), random)
  assert.ok(!legal(game, 0).split)
  assert.ok(!legal(game, 0).double)
  game = act(act(game, 0, stand), 1, stand)
  game = check(dealerStep(game, random))
  assert.ok(isOver(game))
  assert.deepEqual(
    game.players.map((p) => p.stack),
    [0, 1050],
  )
  assert.deepEqual(nextRound(game), newGame(2))
})

test('under-minimum stacks can go all in and odd natural payouts round down', () => {
  const game = newGame()
  game.round = 2
  game.players[0].stack = 25
  const random = rig(13, 10, 1, 7)
  assert.equal(legal(game, 0).minBet, 25)
  assert.throws(() => act(game, 0, bet(20)))
  const result = check(dealerStep(act(game, 0, bet(25), random), random))
  assert.equal(result.players[0].stack, 62)
})

test('malformed actions, inconsistent snapshots, overbets and early dealer moves are rejected', () => {
  const game = newGame()
  assert.throws(() => newGame(7))
  assert.throws(() => newGame(0))
  assert.throws(() => act(game, 0, bet(125)))
  assert.throws(() => act(game, 0, bet(1050)))
  assert.throws(() => act(game, 0, stand))
  assert.throws(() => dealerStep(game))
  assert.throws(() => nextRound(game))
  for (const v of [
    null,
    { type: 'bet' },
    bet(-1),
    bet(1.2),
    { type: 'hit', amount: 1 },
    { type: '__proto__' },
  ])
    assert.ok(!isAction(v))
  const random = rig(10, 7, 9, 10)
  const first = act(game, 0, bet(), random)
  const result = dealerStep(act(first, 0, stand), random)
  for (const v of [
    { ...game, players: [] },
    { ...game, round: NaN },
    { ...first, turn: 1 },
    { ...first, dealer: [{ rank: 0, suit: 'H' }] },
    { ...result, phase: 'dealer' },
  ])
    assert.ok(!isGame(v))
  result.players[0].net = 999
  assert.ok(!isGame(result))
})

test('seeded simulations preserve each opening balance and validate every public transition', () => {
  let seed = 763
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
  let game = newGame(6)
  for (let i = 0; i < 200; i++) {
    const opening = game.players.map((p) => p.stack)
    for (let seat = 0; seat < game.players.length; seat++)
      game = check(act(game, seat, bet(legal(game, seat).minBet), random))
    while (game.phase === 'playing') {
      const { turn } = game
      const allowed = legal(game, turn)
      const type = allowed.split
        ? 'split'
        : allowed.double && random() < 0.2
          ? 'double'
          : random() < 0.55
            ? 'hit'
            : 'stand'
      game = check(act(game, turn, { type }, random))
    }
    while (game.phase === 'dealer') game = check(dealerStep(game, random))
    assert.equal(game.phase, 'result')
    game.players.forEach((p, seat) => assert.equal(p.stack, opening[seat] + p.net))
    game = check(nextRound(game))
  }
})
