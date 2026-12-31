import test from 'node:test'
import assert from 'node:assert/strict'
import { engine, type State } from '../src/games/strategy/bridge/engine'
import {
  after,
  controller,
  legalCards,
  partner,
  score,
  winningIndex,
} from '../src/games/strategy/bridge/rules'
import { defaults } from '../src/suite/types'
import { Host, fresh } from '../src/suite/desk'
import { account, freshBook } from '../src/suite/ledger'

const classic = { ...defaults, bridge: 1 }
function deal(training = false) {
  return { ...engine.create(4, classic, training), dealer: 0, turn: 0 }
}
function call(s: State, ...bids: number[]) {
  for (const bid of bids) {
    const next = engine.move(s, s.turn, { type: 'call', bid })
    assert.notEqual(next, s)
    s = next
  }
  return s
}

test('브릿지 · 무늬 순위, 더블과 리더블, 재선언, 최초 선언자와 전원 패스', () => {
  const start = deal()
  assert.deepEqual(engine.info(call(start, 0, 0, 0, 0)).result?.winners, [])
  for (const bid of [-1, -2, -3, 36, 1.5, NaN])
    assert.equal(engine.move(start, 0, { type: 'call', bid }), start)
  assert.equal(engine.move(start, 1, { type: 'call', bid: 5 }), start)
  const first = call(start, 3)
  for (const bid of [1, 3, -2]) assert.equal(engine.move(first, 2, { type: 'call', bid }), first)
  const own = call(first, 0)
  assert.equal(engine.move(own, 1, { type: 'call', bid: -1 }), own)
  const doubled = call(first, -1, 0, 0, -2)
  assert.equal(doubled.multiplier, 4)
  const play = call(doubled, 4, 8, 0, 0, 0)
  assert.equal(play.multiplier, 1)
  assert.equal(play.declarer, 0)
  assert.equal(play.turn, 2)
  assert.equal(play.bidder, 1)
  assert.equal(play.phase, 'play')
  assert.equal(call(start, 35, -1, -2, 0, 0, 0).multiplier, 4)
})
test('브릿지 · 첫 카드 이후에만 더미 공개, 선언자만 대리 제출', () => {
  const start = call(deal(), 5, 0, 0, 0)
  assert.deepEqual(engine.project(start, -1).hands, [[], [], [], []])
  assert.deepEqual(
    engine.project(start, 0).hands.map((h) => h.length),
    [13, 0, 0, 0],
  )
  const s = engine.move(start, 2, engine.bot(start, 2)!)
  assert.deepEqual(
    engine.project(s, -1).hands.map((h) => h.length),
    [0, 13, 0, 0],
  )
  assert.deepEqual(
    engine.project(s, 3).hands.map((h) => h.length),
    [0, 13, 0, 13],
  )
  assert.equal(s.turn, 1)
  assert.equal(engine.bot(s, 1), null)
  const action = engine.bot(s, 0)!
  for (const seat of [-1, 1, 2, 3]) assert.equal(engine.move(s, seat, action), s)
  assert.equal(engine.move(s, 0, { type: 'play', card: s.hands[0][0] }), s)
  assert.equal(engine.move(s, 0, action).hands[1].length, 12)
  const fixed = { ...s, table: [1], hands: [[], [2, 15], [], []] }
  assert.equal(engine.move(fixed, 0, { type: 'play', card: 15 }), fixed)
  assert.deepEqual(legalCards([14, 15], [0]), [14, 15])
  assert.equal(winningIndex([12, 11, 39, 10], 3), 2)
  assert.equal(winningIndex([0, 25, 38, 51], 4), 0)
  assert.equal(winningIndex([1, 25, 12, 51], 4), 2)
})
test('브릿지 · 연습 중 AI가 선언하면 두 패를 직접 진행, 온라인에서는 더미가 조작 불가', () => {
  for (const training of [true, false]) {
    const s = call(deal(training), 0, 0, 4, 0, 0, 0)
    assert.equal(s.declarer, 1)
    assert.deepEqual(engine.project(s, 0).hands[1], [])
    const played = engine.move(s, 3, engine.bot(s, 3)!)
    assert.equal(controller(played), training ? 0 : 1)
    assert.equal(engine.project(played, 0).hands[1].length, training ? 13 : 0)
    assert.equal(engine.project(played, -1).hands[1].length, 0)
  }
})
test('브릿지 · 듀플리케이트 점수, 게임·슬램 보너스 및 취약성별 벌점', () => {
  // bid = (level - 1) * 5 + strain (1..5)
  assert.equal(score(1, 1, false, 8), 90)
  assert.equal(score(15, 1, false, 9), 400)
  assert.equal(score(19, 1, true, 11), 650)
  assert.equal(score(23, 1, false, 11), 450)
  assert.equal(score(28, 1, false, 12), 980)
  assert.equal(score(35, 1, true, 13), 2220)
  assert.equal(score(9, 2, false, 9), 570)
  assert.equal(score(9, 4, true, 9), 1240)
  assert.equal(score(19, 1, true, 8), -200)
  assert.equal(score(19, 2, false, 6), -800)
  assert.equal(score(19, 4, true, 7), -1600)
})
for (const count of [2, 3, 4])
  test('브릿지 · ' + count + '인 방의 AI 진행, 팀 전적과 재대결', () => {
    const members = Array.from({ length: count }, (_, i) => ({
      id: String(i),
      profile: { name: '친구' + i, avatar: 'cat' as const },
    }))
    const host = new Host(fresh('bridge', members), { ...engine, Screen: () => null, Help: () => null })
    assert.equal(host.frame(0).players.length, count)
    host.start(defaults)
    const id = host.data.match
    assert.equal(host.frame(0).players.length, 4)
    for (let i = 0; i < 52; i++) {
      const state = host.data.state as State
      const seat = controller(state)
      assert.equal(host.tick(0), false)
      if (seat >= count) assert.ok(host.tick(Date.now() + 3000))
      else {
        assert.equal(host.tick(Date.now() + 3000), false)
        assert.ok(host.command(String(seat), { kind: 'move', action: engine.bot(state, seat) }))
      }
    }
    const book = freshBook()
    account(book, host.frame(0), true)
    assert.deepEqual(
      Object.keys(book.friends),
      members.slice(2).map((m) => '@' + m.profile.name),
    )
    assert.ok(host.info?.result?.final)
    for (const m of members) {
      assert.equal(host.data.match, id)
      assert.ok(host.command(m.id, { kind: 'next' }))
    }
    assert.notEqual(host.data.match, id)
    assert.equal(host.info?.result, undefined)
  })
test('브릿지 · 두 모드에서 52장 보존, 합법적인 AI와 관전 화면 검증', () => {
  for (let i = 0; i < 120; i++) {
    let s = engine.create(4, i % 2 ? defaults : classic, i % 3 === 0)
    if (!s.classic) assert.equal(s.phase, 'play')
    let step = 0
    while (!engine.info(s).result) {
      assert.ok(++step <= 110)
      const actor = controller(s)
      const view = engine.project(s, actor)
      const hand = s.hands[s.turn]
      assert.deepEqual(view.hands[s.turn], hand)
      const cmd = engine.bot(s, actor)!
      const next = engine.move(s, actor, cmd)
      assert.notEqual(s, next)
      if (cmd.type === 'play') assert.ok(legalCards(hand, s.table).includes(cmd.card))
      const publicView = engine.project(s, -1)
      for (const seat of [0, 1, 2, 3])
        if (seat !== partner(s.declarer)) assert.deepEqual(publicView.hands[seat], [])
      s = next
    }
    if (!s.bid) continue
    assert.equal(s.history.length, 13)
    assert.equal(s.tricks[0] + s.tricks[1], 13)
    assert.equal(new Set(s.history.flatMap((t) => t.cards)).size, 52)
    for (let j = 1; j < 13; j++) assert.equal(s.history[j].lead, s.history[j - 1].winner)
    assert.equal(s.history[0].lead, after(s.declarer))
    assert.equal(engine.info(s).result?.winners.length, 2)
  }
})
