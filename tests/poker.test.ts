import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defaults } from '../src/suite/types'
import { bot, create, info, limits, move, next, project, tick } from '../src/games/poker/engine'
import { pot, settle } from '../src/games/poker/showdown'
import { rankPoker, rankBadugi, type Card } from '../src/games/poker/rank'
import { type Mode, type State } from '../src/games/poker/model'

const hand = (s: string): Card[] =>
  s
    .split(' ')
    .map((card) => ({ rank: '_A23456789TJQK'.indexOf(card[0]), suit: card[1] as Card['suit'] }))
const poker = (s: string) => rankPoker(hand(s))

test('poker ranks, wheel, full-house priorities, kickers and ties', () => {
  const ordered = [
    '2C 7D 8D JH KS',
    '2D 2C 3D 4H 7S',
    '3C 3D 2C 2D 7D',
    '4C 4D 4S 3C 8C',
    'AC 2C 3H 4D 5H',
    'QC 2C 3C 5C 8C',
    '2C 2D 2H 3H 3S',
    '2C 2D 2H 2S 3S',
    'AS 2S 3S 4S 5S',
  ]
  let prev = -1
  ordered.forEach((s, i) => {
    const rank = poker(s)
    assert.equal(rank.category, i)
    assert.ok(rank.value > prev)
    prev = rank.value
  })
  assert.equal(poker('AS KS QS JS TS 2C 2D').label, '로열 스트레이트 플러시')
  assert.ok(poker('2S 3D 4C 5D 6S').value > poker('AC 2C 3H 4D 5H').value)
  assert.ok(poker('2D 2H 2S 3C 3D 3S AS').value > poker('2C 2H 2D AS AD QS 5D').value)
  assert.ok(poker('2D 2H 2S 2C 3D 3S AS').value > poker('2C 2H 2D 2S KH QS 5D').value)
  assert.equal(poker('2D 2S 4H 4C 3H 3D QS').value, poker('3H 3D 4H 4C QH').value)
  assert.equal(poker('AC KS QH JD TC 4D 5H').value, poker('AH KH QS JD TD 3H 4C').value)
})

test('badugi considers all subsets, with shorter hands always losing', () => {
  const golf = rankBadugi(hand('AC 2D 3H 4S'))
  const mixed = rankBadugi(hand('AC 2C AD 4H'))
  assert.equal(golf.label, '골프')
  assert.equal(mixed.best.length, 3)
  assert.ok(golf.value > rankBadugi(hand('AC 2D 3H 5S')).value)
  assert.ok(rankBadugi(hand('KC QD JH TS')).value > mixed.value)
  assert.ok(rankBadugi(hand('AC 2C 6D 7H')).value > rankBadugi(hand('2C 3C 6D 7H')).value)
})

test('projection hides private hands, rejects moves from strangers and keeps turn immutable', () => {
  for (const id of ['holdem', 'seven', 'badugi'] as Mode[]) {
    const g = create(id, 4, defaults)
    const observer = project(g, -1)
    assert.ok(!('deck' in observer) && !('discards' in observer))
    assert.ok(observer.players.every((p) => p.hand.filter(Boolean).length === (id === 'seven' ? 1 : 0)))
    assert.ok(project(g, 0).players[0].hand.every((c) => c))
    assert.equal(move(g, -1, { type: 'fold' }), g)
    assert.equal(move(g, (g.turn + 1) % 4, { type: 'fold' }), g)
    assert.equal(move(g, g.turn, { type: 'raise', to: 1 }), g)
    assert.equal(move(g, g.turn, { type: 'raise', to: Number.NaN }), g)
    assert.equal(move(g, g.turn, { type: 'draw', indices: [0] }), g)
    const before = structuredClone(g)
    const after = move(g, g.turn, { type: 'call' })
    assert.notEqual(g, after)
    assert.deepEqual(g, before)
  }
})

test('short all-in does not reopen prior callers and side pots exclude shorter stacks', () => {
  const g = create('holdem', 3, defaults)
  g.players[2].stack = 20
  const call = move(move(g, 0, { type: 'call' }), 1, { type: 'call' })
  const short = move(call, 2, { type: 'raise', to: 70 })
  assert.equal(limits(short, 0)?.max, 0)
  assert.equal(limits(short, 0)?.toCall, 20)
  const table = create('holdem', 4, defaults)
  table.board = hand('4S 5D 9C JH QS')
  table.players.forEach((p, i) => {
    p.hand = hand(['AS AH', 'KC KD', 'TC 7S', 'QD QH'][i])
    p.stack = 0
    p.total = [100, 200, 300, 200][i]
  })
  table.players[3].folded = true
  settle(table)
  assert.deepEqual(
    table.players.map((p) => p.paid),
    [400, 300, 100, 0],
  )
  assert.deepEqual(table.pots, [
    { amount: 400, winners: [0] },
    { amount: 300, winners: [1] },
  ])
})

test('holdem reveals all-in hole cards and updates flop/turn/river before settlement', () => {
  let game = create('holdem', 2, defaults)
  game = move(game, 0, { type: 'raise', to: 1000 })
  game = move(game, 1, { type: 'call' })
  assert.equal(game.phase, 'runout')
  assert.ok(project(game, -1).players.every((p) => p.hand.every((c) => c)))
  assert.equal(tick(game, game.at - 1), game)
  for (const n of [3, 4, 5]) {
    game = tick(game, game.at)
    assert.equal(game.board.length, n)
    assert.ok(Math.abs(game.equities.reduce((sum, p) => sum + p, 0) - 100) < 0.2)
  }
  game = tick(game, game.at)
  assert.equal(game.phase, 'result')
  assert.equal(
    game.players.reduce((sum, p) => sum + p.stack, 0),
    2000,
  )
})

function intact(g: State, total: number) {
  const ledger =
    g.players.reduce((sum, p) => sum + p.stack, 0) + (g.phase === 'result' ? 0 : pot(g.players))
  assert.equal(ledger, total)
  const cards = [...g.board, ...g.discards, ...g.deck, ...g.players.flatMap((p) => p.hand)]
  assert.equal(new Set(cards.map((c) => c.rank + c.suit)).size, 52)
  assert.equal(cards.length, 52)
  for (const p of g.players) assert.ok(p.stack >= 0 && Number.isInteger(p.stack))
  assert.ok(JSON.stringify(project(g, 0)).length < 10000)
}

test('badugi exchanges all four in three draws and recycles old discards only', () => {
  let g = create('badugi', 5, defaults)
  let draws = 0
  for (let n = 0; n < 60 && g.phase !== 'result'; n++) {
    const seat = g.turn
    if (g.phase === 'draw') {
      const old = g.players[seat].hand
      assert.equal(move(g, seat, { type: 'draw', indices: [1, 1] }), g)
      assert.equal(move(g, seat, { type: 'draw', indices: [4] }), g)
      g = move(g, seat, { type: 'draw', indices: [0, 1, 2, 3] })
      assert.ok(
        !g.players[seat].hand.some((c) => old.some((o) => o.rank === c.rank && o.suit === c.suit)),
      )
      draws++
    } else g = move(g, seat, { type: limits(g, seat)?.toCall ? 'call' : 'check' })
    intact(g, 5000)
  }
  assert.equal(draws, 15)
  assert.equal(g.phase, 'result')
})

test('seven stud keeps seventh street hidden from everyone except its holder', () => {
  let g = create('seven', 5, defaults)
  for (let i = 0; i < 30 && g.stage < 4; i++)
    g = move(g, g.turn, { type: limits(g, g.turn)?.toCall ? 'call' : 'check' })
  assert.equal(g.stage, 4)
  for (const p of project(g, -1).players)
    assert.deepEqual(p.hand.map(Boolean), [false, false, true, true, true, true, false])
  assert.ok(project(g, 0).players[0].hand[6])
})

test('folded contributions do not split the main pot, odd chip goes left of dealer', () => {
  const g = create('holdem', 4, defaults)
  g.board = hand('AH KH QH JH TH')
  g.players.forEach((p, i) => {
    p.total = [100, 100, 25, 50][i]
    p.stack = 1000 - p.total
    p.folded = i >= 2
  })
  settle(g)
  assert.deepEqual(g.pots, [{ amount: 275, winners: [1, 0] }])
  assert.deepEqual(
    g.players.map((p) => p.paid),
    [137, 138, 0, 0],
  )
  assert.ok(
    project(g, -1)
      .players.slice(2)
      .every((p) => p.hand.every((c) => !c)),
  )
})

test('fold win returns uncalled excess and keeps both hole cards private', () => {
  const g = move(create('holdem', 2, defaults), 0, { type: 'fold' })
  assert.deepEqual(g.pots, [{ amount: 50, winners: [1] }])
  assert.deepEqual(
    g.players.map((p) => p.stack),
    [975, 1025],
  )
  assert.ok(project(g, -1).players.every((p) => p.hand.every((c) => !c)))
  assert.ok(project(g, 0).players[1].hand.every((c) => !c))
})

test('mixed bot tournaments make progress with conservation for all three games', () => {
  for (const id of ['holdem', 'seven', 'badugi'] as Mode[]) {
    const count = id === 'holdem' ? 6 : 5
    let g = create(id, count, defaults)
    let hands = 0
    for (let step = 0; step < 2500; step++) {
      intact(g, count * defaults.stack)
      if (g.phase === 'result') {
        hands++
        const result = info(g).result!
        assert.ok(result.winners.length > 0)
        if (result.final) break
        g = next(g)
      } else if (g.phase === 'runout') g = tick(g, g.at)
      else {
        const action = bot(g, g.turn)
        assert.ok(action)
        const updated = move(g, g.turn, action)
        assert.notEqual(g, updated)
        g = updated
      }
    }
    assert.ok(hands >= 1)
  }
})
