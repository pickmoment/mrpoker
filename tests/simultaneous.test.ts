import test from 'node:test'
import assert from 'node:assert/strict'
import {
  beats,
  predator,
  vault,
  rounds,
  vaultResults,
  spotlightMs,
  overviewMs,
} from '../src/games/strategy/simultaneous'
import { defaults } from '../src/suite/types'
import { deck, type Card } from '../src/games/originals/shared'

const card = (suit: Card['suit'], rank: number) => ({ suit, rank })
const submit = { type: 'submit', index: 0, round: 1 } as const

test('금고는 이전 보상만 지급하고 이번에 낸 카드로 새 기준과 보상을 정한다', () => {
  const setup = vault.create(4, defaults)
  const hands = [
    [card('H', 8), card('C', 2)],
    [card('H', 6), card('D', 1)],
    [card('H', 13), card('H', 1)],
    [card('S', 1), card('S', 13)],
  ]
  const s = { ...setup, hands }
  let next = s
  for (const i of [3, 0, 1, 2]) next = vault.move(next, i, submit)
  assert.deepEqual(next.scores, [0, 1, 0, 1])
  assert.deepEqual(next.safes[1], { target: card('H', 6), reward: 3 })
  assert.deepEqual(next.safes.slice(2), s.safes.slice(2))
  assert.deepEqual(next.log[0].safes, s.safes)
  const results = vaultResults(vault.project(next, -1).log[0])
  assert.deepEqual(
    results.map((r) => r.winner),
    [3, 1, undefined, undefined],
  )
  assert.deepEqual(results[1], { target: card('H', 7), reward: 1, bids: [0, 1, 2], winner: 1 })
  assert.equal(vault.tick!(next, next.revealUntil - 1), next)
  next = vault.tick!(next, next.revealUntil)
  assert.equal(vault.move(next, 0, submit), next)
  for (const i of [0, 1, 2, 3]) next = vault.move(next, i, { ...submit, round: 2 })
  assert.deepEqual(next.scores, [1, 2, 3, 2])
  assert.deepEqual(vaultResults(next.log[1])[1], {
    target: card('H', 6),
    reward: 3,
    bids: [2],
    winner: 2,
  })
  assert.deepEqual(next.safes[1], { target: card('H', 1), reward: 1 })
})

test('금고 공개는 빈 금고를 건너뛰고 경합을 한 번만 보여준 후 정산한다', () => {
  const cards = [card('C', 1), card('H', 8), card('C', 4), card('H', 6)]
  const start = { ...vault.create(4, defaults), hands: cards.map((c) => [c]), round: rounds.vault }
  const done = cards.reduce((s, _, seat) => vault.move(s, seat, { ...submit, round: s.round }), start)
  const opened = vaultResults(done.log[0]).filter((p) => p.winner !== undefined)
  assert.deepEqual(
    opened.map((p) => p.target.suit),
    ['H', 'C'],
  )
  assert.deepEqual(
    opened.map((p) => p.winner),
    [3, 2],
  )
  assert.equal(vault.info(done).result?.revealMs, 2 * spotlightMs)
  assert.equal(vault.tick!(done, done.revealUntil), done)
  const early = cards.reduce((s, _, seat) => vault.move(s, seat, submit), { ...start, round: 1 })
  const summaryStarts = early.revealUntil - overviewMs
  assert.equal(vault.tick!(early, summaryStarts), early)
  assert.equal(vault.tick!(early, early.revealUntil).round, 2)
})

test('먹이사슬은 반대 무늬의 같은 숫자끼리만 비기고 나머지는 한 사람만 득점한다', () => {
  const cards = deck()
  for (const a of cards)
    for (const b of cards) {
      const opposite = ['SD', 'DS', 'HC', 'CH'].includes(a.suit + b.suit)
      assert.equal(
        Number(beats(a, b)) + Number(beats(b, a)),
        a === b || (opposite && a.rank === b.rank) ? 0 : 1,
      )
    }
  assert.ok(beats(card('S', 2), card('H', 13)))
  assert.ok(beats(card('C', 1), card('S', 13)))
  assert.ok(beats(card('H', 1), card('C', 13)))
  assert.ok(beats(card('S', 13), card('S', 1)))
  const s = {
    ...predator.create(4, defaults),
    hands: [card('S', 2), card('H', 13), card('D', 5), card('C', 1)].map((c) => [c]),
  }
  const end = s.hands.reduce((s, _, i) => predator.move(s, i, submit), s)
  assert.deepEqual(end.scores, [2, 1, 1, 2])
})

for (const plugin of [vault, predator]) {
  test(plugin.id + ' · 동시 제출의 비공개 상태와 무효 행동', () => {
    const s = plugin.create(3, defaults)
    for (const index of [-1, 1.5, NaN, 12]) assert.equal(plugin.move(s, 0, { ...submit, index }), s)
    assert.equal(plugin.move(s, -1, submit), s)
    const first = plugin.move(s, 1, submit)
    const alternate = plugin.move(s, 1, { ...submit, index: 2 })
    assert.equal(plugin.move(first, 1, submit), first)
    assert.equal(plugin.bot(first, 1), null)
    assert.deepEqual(plugin.project(first, -1).hand, [])
    assert.equal(plugin.project(first, 1).choice, 0)
    assert.deepEqual(plugin.info(first), plugin.info(alternate))
    for (const i of [-1, 0, 2]) assert.deepEqual(plugin.project(first, i), plugin.project(alternate, i))
  })
  test(plugin.id + ' · 모든 인원수에서 마지막 카드까지 AI로 진행하고 총점을 검산한다', () => {
    for (let n = 2; n <= 4; n++) {
      let s = plugin.create(n, defaults)
      const limit = rounds[s.mode]
      assert.equal(new Set(s.hands.flat().map((c) => c.suit + c.rank)).size, limit * n)
      for (let round = 1; round <= limit; round++) {
        assert.equal(s.round, round)
        for (let i = 0; i < n; i++) s = plugin.move(s, i, plugin.bot(s, i)!)
        assert.equal(s.log.length, round)
        const points = s.scores.reduce((a, b) => a + b)
        if (s.mode === 'vault')
          assert.equal(points + s.safes.reduce((a, b) => a + b.reward, 0), 4 + n * round)
        else {
          const draws = s.log.reduce(
            (sum, { cards }) =>
              sum +
              cards.filter((a) =>
                cards.some((b) => ['SD', 'HC'].includes(a.suit + b.suit) && a.rank === b.rank),
              ).length,
            0,
          )
          assert.equal(points + draws, (n * (n - 1) * round) / 2)
        }
        s = plugin.tick!(s, s.revealUntil)
      }
      const result = plugin.info(s).result!
      assert.ok(result.final)
      assert.ok(s.hands.every((h) => !h.length))
      assert.ok(result.winners.includes(s.scores.indexOf(Math.max(...s.scores))))
    }
  })
}
