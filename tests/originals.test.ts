import assert from 'node:assert/strict'
import test from 'node:test'
import { defaults } from '../src/suite/types'
import { survival } from '../src/games/originals/survival'
import { duel, suggest } from '../src/games/originals/duel'
import { auction } from '../src/games/originals/auction'
import { highlow, compare } from '../src/games/originals/highlow'
import { baccarat, bankerDraws, total } from '../src/games/originals/baccarat'
import { cardText, type Card, type Engine } from '../src/games/originals/shared'

const hand = (suit: Card['suit'], ...ranks: number[]): Card[] => ranks.map((rank) => ({ suit, rank }))
const unique = (cards: Card[]) => assert.equal(new Set(cards.map(cardText)).size, cards.length)
const strong = hand('S', 1, 13, 12, 11, 10)
const weak = hand('C', 4, 6, 8, 9, 11)
const tied = hand('D', 4, 6, 8, 9, 11)

test('서바이벌 · 8인 교환 한도, 선택 비공개, 종료 시 미응답 패 유지', () => {
  const s = survival.create(8, defaults)
  assert.equal(s.maxSwap, 1)
  unique([...s.hands.flat(), ...s.remaining])
  assert.equal(survival.move(s, 1, { type: 'swap', cards: [2, 3] }), s)
  assert.equal(survival.move(s, -1, { type: 'swap', cards: [] }), s)
  const pending = survival.move(s, 1, { type: 'swap', cards: [2] })
  assert.equal(survival.move(pending, 1, { type: 'swap', cards: [] }), pending)
  assert.equal(survival.project(pending, 1).swaps[1], 1)
  for (const seat of [0, -1]) {
    const v = survival.project(pending, seat)
    assert.equal(v.submitted[1], true)
    assert.equal(v.swaps[1], 0)
    assert.deepEqual(v.hands[1], [])
    assert.equal(v.hands.flat().length, seat === 0 ? 5 : 0)
    assert.ok(!('remaining' in v || 'requests' in v))
  }
  assert.equal(survival.tick!(pending, s.deadline - 1), pending)
  const result = survival.tick!(pending, s.deadline)
  assert.deepEqual(s.hands[0], result.hands[0])
  assert.notDeepEqual(s.hands[1][2], result.hands[1][2])
  assert.equal(survival.project(result, -1).hands.flat().length, 40)
  unique(result.hands.flat())
})
test('서바이벌 · 공동 최하위, 탈락자 건너뛰기, 전원 동률과 최종 승리', () => {
  const s = { ...survival.create(3, defaults), hands: [weak, tied, strong], lives: [1, 2, 2] }
  const r = survival.tick!(s, s.deadline)
  assert.deepEqual(r.lives, [0, 1, 2])
  const next = survival.next(r)
  assert.equal(next.maxSwap, 5)
  assert.deepEqual(next.hands[0], [])
  assert.equal(survival.bot(next, 0), null)
  assert.equal(survival.move(next, 0, { type: 'swap', cards: [0] }), next)
  const same = survival.tick!({ ...next, hands: [[], weak, tied] }, next.deadline)
  assert.deepEqual(same.lives, r.lives)
  const result = survival.info(
    survival.tick!({ ...next, hands: [[], weak, strong] }, next.deadline),
  ).result!
  assert.deepEqual(result.winners, [2])
  assert.ok(result.final)
})
test('포커 듀얼 · 5장 확정 검증, 단계별 공개, 1 대 1 동점 연장전', () => {
  const s = {
    ...duel.create(2, defaults),
    hands: [
      [...strong, ...weak],
      [...tied, ...hand('H', 1, 13, 12, 11, 10)],
    ],
  }
  const a = { type: 'choose' as const, cards: [0, 1, 2, 3, 4] }
  for (const cards of [
    [0, 1, 2, 3],
    [0, 1, 2, 3, 3],
    [1, 2, 3, 4, 10],
    [1, 2, 3, 4, 5.5],
  ])
    assert.equal(duel.move(s, 0, { ...a, cards }), s)
  assert.equal(new Set(suggest(s.hands[0])).size, 5)
  const half = duel.move(s, 0, a)
  assert.deepEqual(duel.project(half, 0).rows[0], [strong, weak])
  assert.deepEqual(duel.project(half, 1).rows[0], [])
  assert.deepEqual(duel.project(half, -1).mine, [])
  const first = duel.move(half, 1, a)
  assert.deepEqual(first.points, [1, 0])
  assert.deepEqual(duel.project(first, -1).rows, [[strong], [tied]])
  assert.equal(duel.tick!(first, first.revealAt - 1), first)
  const second = duel.tick!(first, first.revealAt)
  assert.deepEqual(second.points, [1, 1])
  assert.ok(!second.done)
  const overtime = duel.tick!(second, second.revealAt)
  assert.equal(overtime.extra.flat().length, 10)
  unique([...overtime.hands.flat(), ...overtime.extra.flat()])
  assert.ok(duel.info(overtime).result?.final)
})
test('경매 · 입찰 검증, 최고가 동률 순번, 올인과 0칩 자동 진행', () => {
  const s = auction.create(2, defaults)
  for (const amount of [-1, 3.5, defaults.stack + 1, NaN])
    assert.equal(auction.move(s, 0, { type: 'bid', amount }), s)
  const all = { type: 'bid' as const, amount: defaults.stack }
  const first = auction.move(s, 0, all)
  assert.deepEqual(auction.project(first, -1).bids, [null, null])
  assert.equal(auction.move(first, 0, { type: 'bid', amount: 0 }), first)
  const lot = auction.move(first, 1, all)
  assert.equal(lot.winner, 0)
  assert.deepEqual(lot.balance, [0, defaults.stack])
  const next = auction.tick!(lot, lot.closeAt)
  assert.deepEqual(next.bids, [0, null])
  let result = auction.move(next, 1, all)
  assert.equal(result.winner, 1)
  for (let i = 3; i <= 10; i++) {
    result = auction.tick!(result, result.closeAt)
    assert.equal(result.winner, (i - 1) % 2)
  }
  assert.ok(auction.info(result).result?.final)
  assert.deepEqual(
    result.hands.map((h) => h.length),
    [5, 5],
  )
  unique(result.hands.flat())
})
test('경매 · 한 명만 남으면 무료 낙찰, 족보 동률 시 잔액 순', () => {
  const s = {
    ...auction.create(2, defaults),
    hands: [weak, tied.slice(0, 4)],
    balance: [400, 500],
    winner: 0,
    pile: tied.slice(4),
  }
  const result = auction.tick!(s, Date.now())
  assert.deepEqual(result.balance, s.balance)
  assert.deepEqual(auction.info(result).result?.winners, [1])
  assert.deepEqual(auction.info({ ...result, balance: [500, 500] }).result?.winners, [0, 1])
})
test('하이로우 · 승부수 조건, 3연속 보너스, 오답 감점과 5점 단독 승리', () => {
  assert.equal(compare(...(hand('H', 1, 13) as [Card, Card])), 'high')
  const s = { ...highlow.create(2, defaults), trail: hand('S', 1), pile: hand('S', 12, 13) }
  const high = { type: 'guess' as const, direction: 'high' as const, boost: true }
  assert.equal(highlow.move(s, 0, high), s)
  const mid = { ...s, score: [2, 1], streaks: [2, 1] }
  assert.equal(highlow.move(mid, 0, { ...high, direction: 'equal' }), mid)
  const pending = highlow.move(mid, 0, high)
  assert.deepEqual(highlow.project(pending, -1).picks, [null, null])
  const next = highlow.move(pending, 1, { ...high, direction: 'low' })
  assert.deepEqual(next.score, [5, 0])
  assert.deepEqual(next.streaks, [3, 0])
  assert.ok(highlow.info(next).result?.final)
})
test('하이로우 · 같음 적중 후 동률 연장, 덱이 소진되면 공동 승리', () => {
  const s = { ...highlow.create(2, defaults), trail: hand('S', 1), pile: hand('H', 12, 1) }
  const equal = { type: 'guess' as const, direction: 'equal' as const, boost: false }
  const result = highlow.move(highlow.move(s, 0, equal), 1, equal)
  assert.deepEqual(result.score, [5, 5])
  assert.equal(highlow.info(result).result?.final, false)
  const last = highlow.move(highlow.move(highlow.next(result), 0, equal), 1, equal)
  assert.ok(highlow.info(last).result?.final)
  assert.deepEqual(highlow.info(last).result?.winners, [0, 1])
})

test('바카라 · 뱅커 셋째 카드 규칙 전체', () => {
  assert.equal(total(hand('H', 1, 10, 11, 12, 13)), 1)
  const table = [
    '0123456789',
    '0123456789',
    '0123456789',
    '012345679',
    '234567',
    '4567',
    '67',
    '',
    '',
    '',
  ]
  table.forEach((digits, i) => {
    assert.equal(bankerDraws(i, null), i <= 5)
    for (let third = 0; third < 10; third++)
      assert.equal(bankerDraws(i, third), digits.includes('' + third))
  })
})
function baccaratRound(...ranks: number[]) {
  const s = { ...baccarat.create(3, defaults), pile: hand('H', ...ranks).reverse() }
  const amount = defaults.stake
  const bet = { type: 'bet' as const, amount, side: 'player' as const }
  for (const value of [0, amount - 1, defaults.stack + 1])
    assert.equal(baccarat.move(s, 0, { ...bet, amount: value }), s)
  const p = baccarat.move(s, 0, bet)
  assert.deepEqual(baccarat.project(p, 1).bets, [null, null, null])
  let r = baccarat.move(baccarat.move(p, 1, { ...bet, side: 'banker' }), 2, { ...bet, side: 'tie' })
  assert.equal(baccarat.tick!(r, r.nextAt - 1), r)
  for (let steps = 0; steps < 7 && !r.result; steps++) r = baccarat.tick!(r, r.nextAt)
  assert.equal(r.pile.length, 0)
  return r
}
test('바카라 · 내추럴, 타이 환급, 수수료와 세 번째 카드 반영', () => {
  const natural = baccaratRound(4, 6, 5, 3)
  assert.equal(natural.result, 'tie')
  assert.deepEqual(natural.delta, [0, 0, 400])
  assert.deepEqual(baccarat.next(natural).road, ['tie'])
  const banker = baccaratRound(2, 6, 4, 3)
  assert.equal(banker.result, 'banker')
  assert.deepEqual(banker.delta, [-50, 47, -50])
  const stood = baccaratRound(2, 1, 11, 12, 8, 7)
  assert.equal(stood.result, 'banker')
  const player = baccaratRound(5, 3, 10, 11, 8)
  assert.equal(player.banker.length, 2)
  assert.equal(player.result, 'tie')
})
test('바카라 · 전액 베팅 예외와 파산 즉시 종료', () => {
  const s = { ...baccarat.create(2, defaults), chips: [7, 1000], pile: hand('D', 2, 6, 4, 3).reverse() }
  const p = baccarat.move(s, 0, { type: 'bet', side: 'player', amount: 7 })
  let r = baccarat.move(p, 1, { type: 'bet', side: 'banker', amount: 50 })
  for (let i = 0; i < 5; i++) r = baccarat.tick!(r, r.nextAt)
  assert.equal(r.chips[0], 0)
  assert.ok(baccarat.info(r).result?.final)
  assert.equal(baccarat.next(r), r)
})
function simulate<S, V, A>(engine: Engine<S, V, A>) {
  test(engine.id + ' · 최대 인원 봇 진행, 불변 상태, 관전 및 프레임 크기', () => {
    const n = engine.max
    let state = engine.create(n, defaults)
    for (let i = 0; i < 300; i++) {
      const previous = state
      const copy = structuredClone(previous)
      const result = engine.info(state).result
      if (result?.final || (engine.id === 'baccarat' && result && engine.info(state).round >= 5)) return
      if (result) state = engine.next(state)
      else {
        for (let seat = 0; seat < n; seat++) {
          const action = engine.bot(state, seat)
          if (!action) continue
          assert.equal(engine.move(state, -1, action), state)
          state = engine.move(state, seat, action)
        }
        if (engine.tick && !engine.info(state).result)
          state = engine.tick(state, Date.now() + 5000 * (i + 1))
      }
      assert.notEqual(state, previous)
      assert.deepEqual(previous, copy)
      for (const seat of [-1, 0, n - 1]) {
        const view = engine.project(state, seat)
        assert.ok(Buffer.byteLength(JSON.stringify(view)) < 12000)
        assert.ok(!Object.hasOwn(view as object, 'pile'))
      }
    }
    assert.fail('진행이 멈췄습니다.')
  })
}
simulate(survival)
simulate(duel)
simulate(auction)
simulate(highlow)
simulate(baccarat)
