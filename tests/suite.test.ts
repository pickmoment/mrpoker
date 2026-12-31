import test from 'node:test'
import assert from 'node:assert/strict'
import { Host, fresh, type Frame } from '../src/suite/desk'
import { catalog, ids } from '../src/suite/catalog'
import { defaults, type AnyPlugin } from '../src/suite/types'
import { indianEngine, blackjackEngine } from '../src/suite/classicEngines'
import { engines } from '../src/games/party/engine'
import { survival } from '../src/games/originals/survival'
import { duel } from '../src/games/originals/duel'
import { auction } from '../src/games/originals/auction'
import { highlow } from '../src/games/originals/highlow'
import { baccarat } from '../src/games/originals/baccarat'
import { vault, predator } from '../src/games/strategy/simultaneous'
import { engine as collapse } from '../src/games/strategy/collapse/engine'
import { engine as kingmaker } from '../src/games/strategy/kingmaker/engine'
import { engine as market } from '../src/games/strategy/market/engine'
import { engine as bridge } from '../src/games/strategy/bridge/engine'
import * as poker from '../src/games/poker/engine'
import { account, freshBook } from '../src/suite/ledger'
import { recordActivity, type Activity } from '../src/suite/activity'
import { newCode, readRoute, routeHash } from '../src/app/routes'

const plugins: AnyPlugin[] = [
  indianEngine,
  blackjackEngine,
  ...engines,
  survival,
  duel,
  auction,
  highlow,
  baccarat,
  vault,
  collapse,
  kingmaker,
  predator,
  market,
  bridge,
  ...(['holdem', 'seven', 'badugi'] as const).map((id) => ({
    ...poker,
    id,
    min: 2,
    max: catalog[id].max,
    create: (n: number, r: typeof defaults) => poker.create(id, n, r),
  })),
].map((p) => ({ ...p, Screen: () => null, Help: () => null }))
test('모든 게임의 링크와 관전 링크는 권한을 부여하지 않는다', () => {
  assert.deepEqual(plugins.map((p) => p.id).sort(), ids.slice().sort())
  for (const game of ids) {
    const code = newCode()
    const hash = routeHash({ game, entry: { code, host: false, watch: true } })
    assert.equal(readRoute(hash, null)?.game, game)
    assert.equal(readRoute(hash, null)?.entry?.watch, true)
    assert.equal(readRoute(hash, null)?.entry?.host, false)
    assert.equal(readRoute(hash, { hostCode: code })?.entry?.host, true)
  }
  assert.equal(readRoute('#game=constructor', null), null)
})
for (const p of plugins)
  test('통합 테이블 · ' + catalog[p.id].name + ' 최대 인원 정산과 다음 판', () => {
    const def = catalog[p.id]
    assert.equal(p.max, def.max)
    const members = Array.from({ length: p.max }, (_, i) => ({
      id: 'n' + i,
      profile: { name: '닉네임테스트최대길이' + i, avatar: 'fox' as const },
    }))
    const host = new Host(fresh(p.id, members), p)
    host.start({ ...defaults, stack: 500, stake: 25 })
    let n = 0
    let activity: Activity | undefined
    const old = host.data.match
    while (!host.info?.result) {
      assert.ok(++n <= 5000, 'bots could not finish')
      const seat = n % p.max
      const projection = host.frame(seat)
      activity = recordActivity(activity, host.frame(-1))
      assert.deepEqual(activity.events, recordActivity(activity, projection).events)
      assert.ok(activity.events.length > 0 && activity.events.length <= 60)
      for (const view of [projection, host.frame(-1)]) {
        const bytes = Buffer.byteLength(JSON.stringify({ op: 'frame', frame: view }))
        assert.ok((bytes * 4) / 3 + 400 < 16384)
        assert.ok(view.view && typeof view.view === 'object' && !('deck' in view.view))
      }
      let handled = false
      for (let k = 0; k < p.max; k++) {
        const i = (seat + k) % p.max
        const action = p.bot(host.data.state, i)
        if (action && host.command(members[i].id, { kind: 'move', action })) {
          handled = true
          break
        }
      }
      if (!handled) assert.ok(host.tick(Date.now() + n * 60000), 'missing next action')
    }
    const book = freshBook()
    activity = recordActivity(activity, host.frame(-1))
    assert.equal(activity.events[0].text, host.info.result.detail)
    assert.equal(account(book, host.frame(-1), true), undefined)
    assert.ok(account(book, host.frame(0), true))
    assert.ok(account(book, host.frame(0), true))
    assert.equal(book.rounds.length, 1)
    assert.ok(Number.isFinite(book.rounds[0].gain))
    assert.equal(Object.keys(book.friends).length, p.id === 'bridge' ? 2 : p.max - 1)
    if (host.info.result.final) {
      for (const m of members) assert.ok(host.command(m.id, { kind: 'next' }))
      assert.notEqual(host.data.match, old)
    } else {
      assert.ok(host.command('n0', { kind: 'next' }))
      assert.equal(host.info.round, 2)
    }
    assert.equal(host.info.result, undefined)
    assert.deepEqual(
      recordActivity(activity, host.frame(-1)).events,
      recordActivity(undefined, host.frame(-1)).events,
    )
  })

test('홀덤 진행 기록은 베팅을 마친 행동과 새 단계를 함께 남긴다', () => {
  const plugin = plugins.find((p) => p.id === 'holdem')!
  const players = ['가나', '다라'].map((name) => ({
    id: name,
    profile: { name, avatar: 'fox' as const },
  }))
  const desk = new Host(fresh('holdem', players), plugin)
  desk.start(defaults)
  let activity = recordActivity(undefined, desk.frame(0))
  desk.command('가나', { kind: 'move', action: { type: 'call' } })
  activity = recordActivity(activity, desk.frame(0))
  desk.command('다라', { kind: 'move', action: { type: 'check' } })
  activity = recordActivity(activity, desk.frame(0))
  assert.deepEqual(activity.action, { seat: 1, text: '체크' })
  assert.equal(recordActivity(activity, desk.frame(0)).action, activity.action)
  assert.deepEqual(activity.events, [
    { text: '플랍 · 베팅' },
    { seat: 1, text: '체크' },
    { seat: 0, text: '콜 25' },
    { text: '프리플랍 · 베팅' },
  ])
})
test('비공개 입찰은 본인과 관전자 모두 진행 기록에 금액을 표시하지 않는다', () => {
  const plugin = plugins.find((p) => p.id === 'auction')!
  const players = ['가나', '다라'].map((name) => ({
    id: name,
    profile: { name, avatar: 'fox' as const },
  }))
  const desk = new Host(fresh('auction', players), plugin)
  desk.start(defaults)
  const before = recordActivity(undefined, desk.frame(-1))
  desk.command('가나', { kind: 'move', action: { type: 'bid', amount: 583 } })
  for (const i of [-1, 0, 1]) {
    assert.deepEqual(recordActivity(before, desk.frame(i)).action, { seat: 0, text: '입찰 완료 · 1/2' })
    assert.equal(recordActivity(undefined, desk.frame(i)).action, undefined)
    assert.deepEqual(recordActivity(undefined, desk.frame(i)).events, [
      { text: '1번째 카드 · 비공개 입찰 · 1/2' },
    ])
  }
})
test('누적 전적, 친구별 승패, 연승 저지, 맞춤 시작 칩 위기 회복', () => {
  const book = freshBook()
  for (let round = 1; round <= 7; round++) {
    const won = round > 3
    const balance = won ? 500 : 100
    const frame: Frame = {
      game: 'indian',
      match: 'abc',
      players: [
        { name: '나나', avatar: 'cat' },
        { name: '친구', avatar: 'shiba' },
      ],
      seat: 0,
      watching: 0,
      ready: [],
      rev: round,
      step: round,
      rules: { ...defaults, stack: 500 },
      pause: '',
      info: {
        round,
        label: '결과',
        result: {
          scores: [balance, 1000 - balance],
          winners: [won ? 0 : 1],
          final: false,
          detail: '승부',
        },
      },
      view: { game: { winner: won ? 0 : 1, bets: [50, 50] } },
    }
    const r = account(book, frame, true)!
    if (round === 4) assert.equal(r.stopped, '친구')
  }
  assert.equal(book.friends['@친구'].win, 4)
  assert.equal(book.friends['@친구'].lose, 3)
  assert.equal(book.current.stats.recoveries, 1)
  assert.equal(book.games.indian?.record, 4)
})
