import test from 'node:test'
import assert from 'node:assert/strict'
import { engine, placement } from '../src/games/strategy/kingmaker/engine'
import type { Card } from '../src/games/originals/shared'
import { defaults } from '../src/suite/types'

type Action = Parameters<typeof engine.move>[2]
const card = (suit: Card['suit'], rank: number) => ({ suit, rank })

function table() {
  return {
    ...engine.create(4, defaults),
    loyal: [card('H', 1), card('S', 2), card('H', 2), card('D', 1)],
    hands: [
      [card('H', 9), card('S', 6), card('H', 13), card('C', 6), card('C', 4)],
      [card('S', 8), card('D', 5), card('S', 11), card('H', 4), card('S', 9)],
      [card('C', 7), card('H', 7), card('D', 9), card('H', 5), card('H', 8)],
      [card('D', 10), card('C', 8), card('D', 8), card('S', 7), card('D', 12)],
    ],
  }
}

test('kingmaker conceals hands, loyalties and secret effects from peers, viewers and the public log', () => {
  const state = table()
  const secret: Action = { type: 'plot', index: 2, target: 'H' }
  const played = engine.move(state, 0, secret)
  const alternate = engine.move(state, 0, { ...secret, index: 1 })
  assert.deepEqual(played.power, state.power)
  assert.equal(state.hands[0].length, 5)
  assert.equal(engine.project(played, 0).hand.length, 4)
  assert.deepEqual(engine.project(played, 0).plots[0].card, card('H', 13))
  assert.deepEqual(engine.project(played, 1).loyal, [null, card('S', 2), null, null])
  const watch = engine.project(played, -1)
  assert.deepEqual(watch.hand, [])
  assert.deepEqual(watch.loyal, [null, null, null, null])
  assert.deepEqual(watch.plots, [{ actor: 0, target: 'H', card: null }])
  assert.deepEqual(watch.plays, [{ kind: 'plot', stage: 1, actor: 0, target: 'H', card: null }])
  assert.deepEqual(engine.project(played, 0).plays, watch.plays)
  for (const seat of [-1, 1, 2, 3]) {
    assert.deepEqual(engine.project(played, seat), engine.project(alternate, seat))
  }
  assert.deepEqual(engine.info(played), engine.info(alternate))
})

test('kingmaker rejects malformed, spectator, out-of-turn and repeated plot actions', () => {
  let s = table()
  const plot: Action = { type: 'plot', index: 0, target: 'S' }
  for (const action of [
    null,
    {},
    { ...plot, type: 'attack' },
    { ...plot, target: 'X' },
    ...[-1, 0.5, 5, '1', null].map((index) => ({ ...plot, index })),
  ]) {
    assert.equal(engine.move(s, 0, action as Action), s)
  }
  for (const i of [-1, 1, 4]) assert.equal(engine.move(s, i, plot), s)
  for (let i = 0; i < 4; i++) s = engine.move(s, i, plot)
  assert.equal(engine.move(s, 0, plot), s)
  assert.equal(engine.next(s), s)
})

test('kingmaker resolves the four-player coup, then rotates first seat with totals intact', () => {
  let s = table()
  const targets = ['HSSD', 'DHHH', 'HSSD', 'DDHH', 'SSHD']
  for (const [rotation, order] of targets.entries()) {
    for (const [i, target] of [...order].entries()) {
      const type = rotation === 2 && (i === 0 || i === 2) ? 'plot' : 'play'
      s = engine.move(s, i, { type, index: 0, target: target as Card['suit'] })
    }
    if (rotation < 4) assert.equal(engine.info(s).result, undefined)
    if (rotation === 3) assert.deepEqual(s.power, { S: 12, H: 1, D: 2, C: 0 })
  }
  assert.deepEqual(s.power, { S: 8, H: 22, D: 14, C: 0 })
  assert.deepEqual(s.gains, [5, 1, 5, 3])
  assert.deepEqual(engine.info(s).result?.winners, [0, 2])
  assert.deepEqual(engine.project(s, -1).loyal, s.loyal)
  assert.deepEqual(engine.project(s, -1).plots, s.plots)
  const plays = engine.project(s, -1).plays
  assert.equal(plays.length, 20)
  assert.deepEqual(
    plays.filter((p) => p.kind === 'plot'),
    s.plots.map((p) => ({ ...p, kind: 'plot', stage: 3 })),
  )
  assert.deepEqual(plays[2], {
    kind: 'attack',
    stage: 1,
    actor: 2,
    target: 'S',
    card: card('C', 7),
    before: 8,
    after: 1,
  })
  const next = engine.next(s)
  assert.equal(next.turn, 1)
  assert.equal(next.round, 2)
  assert.deepEqual(next.plots, [])
  assert.deepEqual(next.plays, [])
  assert.deepEqual(next.scores, s.gains)
  assert.deepEqual(next.power, { S: 0, H: 0, D: 0, C: 0 })
})

test('kingmaker tied kingdoms share rank, skipped places and negative powers count, final uses cumulative leaders', () => {
  const power = { S: -4, H: -4, D: -7, C: -11 }
  assert.equal(placement(power, 'S'), 1)
  assert.equal(placement(power, 'H'), 1)
  assert.equal(placement(power, 'D'), 3)
  assert.equal(placement(power, 'C'), 4)
  const final = {
    ...table(),
    round: 3,
    turn: 3,
    played: 19,
    scores: [0, 0, 0, 10],
    hands: [[], [], [], [card('C', 4)]],
    power: { ...power, S: 0 },
  }
  const s = engine.move(final, 3, { type: 'play', index: 0, target: 'S' })
  assert.deepEqual(s.power, power)
  assert.deepEqual(s.gains, [5, 5, 5, 1])
  assert.equal(engine.info(s).result?.final, true)
  assert.deepEqual(engine.info(s).result?.winners, [3])
  assert.equal(engine.next(s), s)
  assert.equal(engine.bot(s, -1), null)
  assert.equal(engine.move(s, -1, { type: 'plot', target: 'H', index: 0 }), s)
})

test('kingmaker bots play three complete deals for every table size', () => {
  for (let count = 3; count <= 6; count++) {
    let s = engine.create(count, defaults)
    for (let round = 1; round <= 3; round++) {
      assert.equal(s.turn, round - 1)
      const cards = [...s.hands.flat(), ...s.loyal]
      assert.equal(new Set(cards.map((c) => c.suit + c.rank)).size, count * 6)
      assert.ok(s.loyal.every((c) => c.rank <= 2))
      assert.ok(s.hands.flat().every((c) => c.rank >= 3))
      for (let i = 0; i < 5 * count; i++) {
        assert.equal(engine.bot(s, (s.turn + 1) % count), null)
        const move = engine.bot(s, s.turn)
        assert.ok(move)
        s = engine.move(s, s.turn, move)
        assert.equal(s.played, i + 1)
      }
      assert.equal(engine.info(s).result?.final, round === 3)
      assert.ok(s.scores.every((n) => n >= 0 && n <= 5 * round))
      s = engine.next(s)
    }
  }
})
