import assert from 'node:assert/strict'
import test from 'node:test'
import { defaults } from '../src/suite/types'
import { cardText, type Card } from '../src/games/originals/shared'
import { engine as game, power, value } from '../src/games/strategy/market/engine'

const c = (suit: Card['suit'], rank: number) => ({ suit, rank })
const pump = { type: 'pump', card: 0 } as const
const dump = { type: 'dump', card: 0 } as const
const buy = { type: 'buy', card: 0 } as const
const sell = { type: 'sell', card: 0, suit: 'D', count: 1 } as const

test('암시장 · 비밀 보유 자산과 손패를 분리하고 공개 매수한 주식부터 매도', () => {
  const s = game.create(3, defaults)
  s.accounts[0].secret = [c('D', 1), c('H', 7)]
  s.hands[0] = [c('D', 3), c('C', 8)]
  s.hands[1] = [c('D', 12)]
  s.hands[2] = [c('D', 6)]
  for (const i of [1, -1]) {
    const view = game.project(s, i)
    assert.deepEqual(view.accounts[0].secret, [])
    assert.ok(!('hands' in view))
    if (i === -1) assert.equal(view.hand.length, 0)
  }
  const held = game.move(s, 0, buy)
  assert.equal(s.accounts[0].cash, 15)
  assert.equal(held.accounts[0].cash, 10)
  assert.deepEqual(game.project(held, 1).accounts[0].open, [c('D', 3)])
  const raised = game.move(game.move(held, 1, pump), 2, pump)
  assert.equal(raised.prices.D, 10)
  assert.equal(raised.turn, 1)
  assert.equal(raised.round, 2)
  const ready = { ...raised, turn: 0 }
  const one = game.move(ready, 0, sell)
  assert.deepEqual(game.project(one, -1).plays.at(-1), {
    actor: 0,
    stage: 2,
    kind: 'sell',
    target: 'D',
    card: c('C', 8),
    price: 10,
    sold: [c('D', 3)],
  })
  assert.deepEqual(
    raised.plays.map((p) => p.kind),
    ['buy', 'pump', 'pump'],
  )
  assert.deepEqual(one.accounts[0], { cash: 20, secret: s.accounts[0].secret, open: [] })
  const both = game.move(ready, 0, { ...sell, count: 2 })
  assert.deepEqual(both.accounts[0], { cash: 30, secret: [c('H', 7)], open: [] })
  assert.equal(value(both.accounts[0], both.prices), 35)
  assert.equal(both.hands[0].length, 0)
  assert.match(both.label, /A♦/)
})

test('암시장 · 무효 거래와 잘못된 차례를 거절하고 가격 상한과 하한을 적용', () => {
  const s = game.create(3, defaults)
  s.accounts[0].cash = 0
  s.hands[0] = [c('S', 13)]
  s.prices.S = 11
  for (const bad of [
    null,
    {},
    buy,
    { ...sell, suit: 'Z' },
    { ...sell, count: 2.5 },
    { ...sell, count: -1 },
    { ...sell, count: 3 },
    { ...pump, card: -1 },
    { ...pump, card: 0.25 },
    { type: 'invalid', card: 0 },
  ]) {
    assert.equal(game.move(s, 0, bad as typeof pump), s)
  }
  assert.equal(game.move(s, -1, dump), s)
  assert.equal(game.move(s, 1, pump), s)
  assert.equal(game.move(s, 0, pump).prices.S, 12)
  s.prices.S = 2
  assert.equal(game.move(s, 0, dump).prices.S, 1)
  assert.deepEqual(
    [1, 5, 6, 10, 11, 13].map((n) => power(c('S', n))),
    [1, 1, 2, 2, 3, 3],
  )
})

test('암시장 · 마감 주문은 비공개, 모든 등락 합산 후 가격 제한, 공동 우승', () => {
  const s = game.create(3, defaults)
  s.round = 6
  s.turn = -1
  s.prices.S = 11
  s.hands = [[c('S', 12)], [c('S', 13)], [c('S', 11)]]
  s.accounts.forEach((a, i) => {
    a.secret = [c(i === 2 ? 'D' : 'S', i + 1), c('C', i + 1)]
  })
  assert.equal(game.move(s, 0, buy), s)
  assert.equal(game.move(s, 0, sell), s)
  const first = game.move(s, 0, pump)
  assert.equal(game.move(first, 0, dump), first)
  assert.equal(game.bot(first, 0), null)
  assert.deepEqual(game.project(first, 0).closing, [3, null, null])
  for (const seat of [1, 2, -1]) {
    assert.deepEqual(game.project(first, seat), game.project(game.move(s, 0, dump), seat))
  }
  const second = game.move(first, 1, dump)
  for (const seat of [-1, 0, 1, 2]) assert.deepEqual(game.project(second, seat).plays, [])
  const result = game.move(second, 2, dump)
  assert.deepEqual(
    game.project(result, -1).plays,
    s.hands.map(([card], actor) => ({
      kind: 'close',
      stage: 6,
      actor,
      card,
      target: 'S',
      change: actor === 0 ? 3 : -3,
    })),
  )
  assert.equal(result.prices.S, 8)
  assert.equal(game.move(game.move(game.move(s, 1, dump), 2, dump), 0, pump).prices.S, 8)
  assert.deepEqual(game.info(result).result?.scores, [28, 28, 25])
  assert.deepEqual(game.info(result).result?.winners, [0, 1])
  assert.deepEqual(game.project(result, -1).revealed, s.hands.flat())
  assert.deepEqual(game.project(result, -1).accounts, s.accounts)
  assert.equal(game.move(result, 1, dump), result)
})

test('암시장 · 3~5인 봇 경기에서 선 순환과 6라운드 동시 주문 검증', () => {
  for (const n of [3, 4, 5]) {
    let s = game.create(n, defaults)
    const cards = [...s.hands.flat(), ...s.accounts.flatMap((a) => a.secret)]
    assert.equal(new Set(cards.map(cardText)).size, n * 8)
    for (let t = 0; t < 6 * n; t++) {
      const round = Math.floor(t / n) + 1
      const seat = round === 6 ? t % n : (round - 1 + t) % n
      assert.equal(s.round, round)
      assert.equal(s.turn, round === 6 ? -1 : seat)
      const a = game.bot(s, seat)
      assert.ok(a)
      const after = game.move(s, seat, a)
      assert.notEqual(s, after)
      s = after
    }
    assert.ok(game.info(s).result?.final)
  }
})
