import { test } from 'node:test'
import assert from 'node:assert/strict'
import { engine, gambleOdds, preview, ROUNDS } from '../src/games/strategy/collapse/engine'
import { cardText, type Card } from '../src/games/originals/shared'
import { defaults } from '../src/suite/types'

const card = (suit: Card['suit'], rank: number): Card => ({ suit, rank })
const build = { type: 'build', index: 0 } as const
const gamble = { type: 'gamble' } as const
const escape = { type: 'escape' } as const

test('붕괴 · 탈출해도 탑 유지, 30은 안전, 봉쇄와 보험은 다음 행동에 적용', () => {
  let s = engine.create(3, defaults)
  s.hands = [
    [card('D', 8), card('C', 4)],
    [card('H', 7), card('H', 5), card('C', 7)],
    [card('D', 6), card('S', 4), card('H', 9)],
  ]
  s = engine.move(s, 0, build)
  s = engine.move(s, 1, build)
  s = engine.move(s, 2, build)
  s = engine.move(s, 0, escape)
  assert.deepEqual(engine.project(s, -1).plays.at(-1), {
    kind: 'escape',
    actor: 0,
    stage: 4,
    card: null,
    before: 21,
    after: 21,
    points: 16,
  })
  assert.equal(s.height, 21)
  assert.deepEqual(
    s.players.map((p) => p.points),
    [16, 7, 12],
  )
  s = engine.move(s, 1, build)
  s = engine.move(s, 2, build)
  assert.equal(s.height, 30)
  assert.equal(s.turn, 1)
  assert.equal(s.locked, true)
  assert.equal(engine.move(s, 1, escape), s)
  s = engine.move(s, 1, build)
  assert.equal(s.height, 23)
  assert.equal(s.locked, false)
  assert.equal(s.players[1].escaped, true)
  assert.equal(s.plays.at(-1)?.bank, 19)
  s = engine.move(s, 2, build)
  assert.equal(s.height, 32)
  const last = engine.project(s, -1).plays.at(-1)
  assert.ok(last?.kind === 'build' && last.bust)
  assert.equal(last.points, 0)
  assert.deepEqual([last.actor, last.before, last.after], [2, 23, 32])
  assert.equal(s.players[2].insured, false)
  assert.deepEqual(engine.info(s).result?.scores, [16, 19, 0])
  assert.equal(engine.move(s, 2, escape), s)
  const next = engine.next(s)
  assert.deepEqual(
    next.players.map((p) => p.total),
    [16, 19, 0],
  )
  assert.equal(next.turn, 1)
  assert.equal(next.height, 0)
  assert.deepEqual(next.plays, [])
})

test('붕괴 · 도박은 손패를 보존하고 ♦ 4배, 실패 시 기존 보험만 한 번 적용', () => {
  let s = engine.create(2, defaults)
  s.hands = [
    [card('H', 5), card('S', 3)],
    [card('H', 7), card('S', 5)],
  ]
  s.pile = [card('H', 13), card('D', 9)]
  s = engine.move(s, 0, build)
  s = engine.move(s, 1, build)
  s = engine.move(s, 0, gamble)
  assert.equal(s.height, 21)
  assert.equal(s.players[0].points, 41)
  const play = engine.project(s, -1).plays.at(-1)
  assert.ok(play?.kind === 'gamble' && !play.bust)
  assert.deepEqual(
    [play.actor, play.before, play.after, play.points, play.card],
    [0, 12, 21, 36, card('D', 9)],
  )
  assert.equal(s.hands[0].length, 1)
  s = engine.move(s, 1, build)
  assert.equal(engine.move(s, 0, gamble), s)
  assert.equal(engine.move(s, 0, escape), s)
  s = engine.move(s, 0, build)
  assert.equal(s.height, 29)
  assert.deepEqual(engine.info(s).result?.scores, [44, 12])

  let fail = engine.create(2, defaults)
  fail.hands = [
    [card('H', 5), card('H', 6), card('S', 8)],
    [card('D', 13), card('H', 10)],
  ]
  fail.pile = [card('D', 8)]
  for (const seat of [0, 1, 0]) fail = engine.move(fail, seat, build)
  fail = engine.move(fail, 1, gamble)
  assert.deepEqual(engine.info(fail).result?.scores, [5, 0])
  assert.deepEqual(preview(3, card('C', 12), true), { height: 0, points: 24 })
})

test('붕괴 · 보험 반올림 없이 절반, 마지막 생존자는 한 번 행동 후 정산', () => {
  let s = engine.create(2, defaults)
  s.hands = [
    [card('H', 11), card('H', 12), card('C', 1)],
    [card('S', 9), card('S', 3)],
  ]
  s = engine.move(s, 0, build)
  s = engine.move(s, 1, build)
  s = engine.move(s, 0, build)
  assert.deepEqual(engine.info(s).result?.scores, [5, 0])
  const next = engine.next(s)
  const alone = engine.move(next, 1, escape)
  const done = engine.move(alone, 0, build)
  assert.equal(done.turn, -1)
  assert.ok(done.players[0].escaped)
  assert.equal(done.hands[0].length, 4)
})

test('붕괴 · 뒷면 정보 차단, 봇과 확률은 내 패와 공개 카드만 사용', () => {
  const s = engine.create(5, defaults)
  const spectator = engine.project(s, -1)
  assert.deepEqual(spectator.hand, [])
  assert.ok(!('hands' in spectator || 'pile' in spectator))
  assert.deepEqual(engine.project(s, 0).hand, s.hands[0])
  const shuffled = {
    ...s,
    hands: [s.hands[0], ...s.hands.slice(1).reverse()],
    pile: s.pile.slice().reverse(),
  }
  assert.deepEqual(engine.project(s, 0), engine.project(shuffled, 0))
  assert.deepEqual(engine.bot(s, 0), engine.bot(shuffled, 0))
  assert.equal(gambleOdds(spectator).chance, 1)
  assert.equal(gambleOdds({ ...spectator, height: 30 }).chance, 0.25)
  assert.equal(engine.move(s, -1, build), s)
  assert.equal(engine.move(s, 1, build), s)
  assert.equal(engine.next(s), s)
  for (const index of [NaN, 0.1, -1, 5]) assert.equal(engine.move(s, 0, { type: 'build', index }), s)
})

test('붕괴 · 인원별 5라운드 누적 점수, 동점, 카드 보존, 불변성', () => {
  for (let n = 2; n <= 5; n++) {
    let s = engine.create(n, defaults)
    const scores = Array(n).fill(0)
    for (let round = 1; round <= ROUNDS; round++) {
      assert.equal(s.turn, (round - 1) % n)
      let moves = 0
      while (s.turn >= 0) {
        const previous = s
        const snapshot = structuredClone(s)
        const action = engine.bot(s, s.turn)!
        assert.ok(action)
        s = engine.move(s, s.turn, action)
        assert.notEqual(s, previous)
        assert.deepEqual(previous, snapshot)
        const cards = [...s.played, ...s.hands.flat(), ...s.pile]
        assert.equal(cards.length, 52)
        assert.equal(new Set(cards.map(cardText)).size, 52)
        assert.ok(++moves <= n * 6)
      }
      s.players.forEach(
        (p, i) => (scores[i] += p.escaped ? p.points : p.insured ? Math.floor(p.points / 2) : 0),
      )
      if (round < ROUNDS) {
        s = engine.next(s)
        assert.deepEqual(
          s.players.map((p) => p.total),
          scores,
        )
      }
    }
    const result = engine.info(s).result!
    assert.equal(result.final, true)
    assert.deepEqual(result.scores, scores)
    assert.deepEqual(
      result.winners,
      scores.flatMap((x, i) => (x === Math.max(...scores) ? [i] : [])),
    )
    assert.equal(engine.next(s), s)
  }
})
