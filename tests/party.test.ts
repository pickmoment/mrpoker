import assert from 'node:assert/strict'
import { test } from 'node:test'
import { defaults } from '../src/suite/types'
import { bot, create, move, tick, engines } from '../src/games/party/engine'
import { JOKER, face } from '../src/games/party/cards'
import { combo, beats, hint } from '../src/games/party/bigtwo'
import { refreshSpeed } from '../src/games/party/speed'
import { project, type State, type Action } from '../src/games/party/model'

function tryPlay(s: State, seat: number, a: Action) {
  const before = JSON.stringify(s)
  const next = move(s, seat, a)
  assert.notEqual(next, s)
  assert.equal(JSON.stringify(s), before)
  return next
}

test('all party plugins limit seats and reveal only the requesting hand', () => {
  for (const plugin of engines) {
    assert.throws(() => plugin.create(plugin.min - 1, defaults))
    assert.throws(() => plugin.create(plugin.max + 1, defaults))
    const s = plugin.create(plugin.min, defaults)
    for (const seat of [-1, 0, 1]) {
      const v = plugin.project(s, seat)
      assert.deepEqual(v.hand, s.hands[seat] ?? [])
      assert.ok(!('hands' in v || 'deck' in v || 'discard' in v))
      assert.deepEqual(
        v.stocks,
        s.stocks.map((h) => h.length),
      )
    }
    assert.equal(plugin.bot(s, -1), null)
    assert.equal(plugin.move(s, -1, { type: 'pass' }), s)
    assert.equal(plugin.move(s, 0, { type: 'play', cards: [90] }), s)
    assert.equal(plugin.move(s, 0, null as unknown as Action), s)
  }
})

test('One Card stacks A and 2, recycles discards, handles skips, reverse, repeat and seven wild suit', () => {
  let s = create('onecard', 3, defaults)
  s.table = [4]
  s.suit = 0
  s.hands = [
    [44, 7],
    [50, 8],
    [16, 3],
  ]
  s.deck = []
  s.discard = [5, 6, 10]
  assert.equal(move(s, 0, { type: 'draw' }), s)
  s = tryPlay(s, 0, { type: 'play', cards: [44] })
  assert.equal(s.penalty, 3)
  s = tryPlay(s, 1, { type: 'play', cards: [50] })
  assert.equal(s.penalty, 5)
  assert.equal(move(s, 2, { type: 'play', cards: [16], suit: 0 }), s)
  s = tryPlay(s, 2, { type: 'draw' })
  assert.equal(s.hands[2].length, 7)
  assert.equal(s.penalty, 0)
  s.hands = [
    [16, 4, 2],
    [32, 5],
    [36, 40, 9],
  ]
  assert.equal(move(s, 0, { type: 'play', cards: [16], suit: 4 }), s)
  s = tryPlay(s, 0, { type: 'play', cards: [16], suit: 0 })
  assert.equal(s.suit, 0)
  s = tryPlay(s, 1, { type: 'play', cards: [32] })
  assert.equal(s.turn, 0)
  s.turn = 2
  s = tryPlay(s, 2, { type: 'play', cards: [36] })
  assert.equal(s.turn, 1)
  assert.equal(s.direction, -1)
  s.turn = 2
  s = tryPlay(s, 2, { type: 'play', cards: [40] })
  assert.equal(s.turn, 2)
})

test('Bluff conceals all declared cards until challenged and rejects repeated votes', () => {
  let s = create('bluff', 3, defaults)
  s.hands = [[0, 44], [45], [46]]
  s = tryPlay(s, 0, { type: 'play', cards: [0] })
  assert.deepEqual(project(s, 1).table, [])
  assert.equal(move(s, 0, { type: 'challenge' }), s)
  s = tryPlay(s, 1, { type: 'accept' })
  assert.equal(move(s, 1, { type: 'challenge' }), s)
  s = tryPlay(s, 2, { type: 'challenge' })
  assert.deepEqual(s.table, [0])
  assert.deepEqual(s.hands[0], [0, 44])
  assert.equal(s.turn, 2)
  s = tryPlay(s, 2, { type: 'play', cards: [46] })
  assert.equal(tick(s, s.deadline - 1), s)
  assert.equal(move(s, 1, { type: 'challenge', deadline: s.deadline - 10 }), s)
  const expired = { ...s, deadline: Date.now() - 1 }
  assert.equal(move(expired, 1, { type: 'challenge' }), expired)
  s = tick(s, s.deadline)
  assert.deepEqual(s.result?.winners, [2])
  assert.equal(s.deadline, 0)
})

test('Bluff truth moves the entire hidden pile to the challenger, revealing only latest cards', () => {
  let s = create('bluff', 3, defaults)
  s.hands = [[44], [0], [1]]
  s.discard = [10, 11]
  s = tryPlay(s, 0, { type: 'play', cards: [44] })
  s = tryPlay(s, 1, { type: 'challenge' })
  assert.deepEqual(s.hands[1], [0, 10, 11, 44])
  assert.deepEqual(s.table, [44])
  assert.deepEqual(s.result?.winners, [0])
})

test('Bomb limits paid passes and eliminates only after last life', () => {
  const game = engines.find((e) => e.id === 'bomb')!
  let s = game.create(2, { ...defaults, lives: 2 })
  assert.equal(s.deck.length, 5)
  assert.equal(s.pot, 100)
  s = tryPlay(s, 0, { type: 'pass' })
  assert.equal(move(s, 1, { type: 'pass' }), s)
  s.deck = [0, JOKER]
  s = tryPlay(s, 1, { type: 'draw' })
  assert.equal(s.result?.final, false)
  assert.deepEqual(s.lives, [2, 1])
  assert.deepEqual(s.chips, [1050, 950])
  s = game.next(s)
  assert.equal(s.round, 2)
  s.deck = [JOKER, 5]
  s = tryPlay(s, 0, { type: 'draw' })
  s = tryPlay(s, 1, { type: 'draw' })
  assert.deepEqual(s.result?.winners, [0])
  assert.equal(s.result?.final, true)
})

test('Big Two opener, common combinations and free lead after every other seat passes', () => {
  assert.deepEqual(face(0), { rank: 3, suit: 'D' })
  assert.deepEqual(face(51), { rank: 2, suit: 'S' })
  assert.equal(combo([0, 1, 2, 3]), null)
  assert.ok(beats([1, 2], [0, 1], -1))
  assert.ok(!beats([3], [0, 1], -1))
  assert.equal(combo([0, 4, 8, 12, 17])?.kind, '스트레이트')
  assert.ok(beats([0, 4, 8, 12, 16], [48, 49, 50, 51, 2], -1))
  assert.ok(beats([0, 1, 2, 3, 7], [48, 49, 50, 5, 6], -1))
  assert.ok(beats([0, 1, 2, 5, 6], [4, 12, 24, 36, 48], -1))
  assert.ok(beats([4, 12, 24, 36, 48], [1, 4, 8, 12, 16], -1))
  assert.deepEqual(hint([0, 1, 2, 3], [], 0), [0, 1, 2])
  let s = create('bigtwo', 4, defaults)
  assert.equal(s.first, 0)
  const first = s.turn
  assert.equal(move(s, first, { type: 'play', cards: [s.hands[first][1]] }), s)
  s = tryPlay(s, first, { type: 'play', cards: [0] })
  for (let n = 1; n < 4; n++) s = tryPlay(s, (first + n) % 4, { type: 'pass' })
  assert.deepEqual(s.table, [])
  assert.equal(s.turn, first)
})

test('Speed allows both seats, wraps A↔K, rejects stale targets, permits flips only if stuck', () => {
  let s = create('speed', 2, defaults)
  s.table = [40, 8]
  s.hands = [[44], [45, 0]]
  s.stocks = [[], [16]]
  s.deck = [41, 9]
  // Recompute the flag derived from the random deal after replacing the cards.
  refreshSpeed(s)
  assert.equal(s.stalled, false)
  assert.equal(move(s, 0, { type: 'flip' }), s)
  s = tryPlay(s, 1, { type: 'play', cards: [45], target: 40 })
  assert.equal(move(s, 0, { type: 'play', cards: [44], target: 40 }), s)
  assert.equal(s.stalled, true)
  s = tryPlay(s, 0, { type: 'flip' })
  assert.equal(s.stalled, false)
  s = tryPlay(s, 0, { type: 'play', cards: [44], target: 41 })
  assert.deepEqual(s.result?.winners, [0])
})

test('party bots always have a legal transition and conserve public card counts', () => {
  for (const plugin of engines) {
    for (const players of [plugin.min, plugin.max]) {
      let s = plugin.create(players, defaults)
      for (let step = 0; step < 350 && !s.result?.final; step++) {
        if (s.result) {
          s = plugin.next(s)
          continue
        }
        const seats = Array.from({ length: players }, (_, i) => (step + i) % players)
        const seat = seats.find((i) => bot(s, i) !== null)
        assert.notEqual(seat, undefined, plugin.id + ' stalled')
        const choice = bot(s, seat!)
        const n = move(s, seat!, choice!)
        assert.notEqual(n, s, plugin.id + ' illegal bot action')
        s = n
        if (s.id !== 'bomb') {
          const cards = [
            ...s.hands.flat(),
            ...s.stocks.flat(),
            ...s.deck,
            ...s.discard,
            ...(s.id === 'bluff' ? [] : s.table),
          ]
          assert.equal(new Set(cards).size, 52, plugin.id)
          assert.equal(cards.length, 52)
        }
      }
    }
  }
})
