import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { createRoomCode } from '../src/relay/codes'
import { PROGRAM_ID, type OpenSocket } from '../src/relay/transport'
import { online } from '../src/suite/network'
import type { Frame, Loader } from '../src/suite/desk'
import { defaults } from '../src/suite/types'
import { survival, type SurvivalView } from '../src/games/originals/survival'
import { highlow, type HighLowView } from '../src/games/originals/highlow'
import { duel } from '../src/games/originals/duel'

const ui = { Screen: () => null, Help: () => null }
const load: Loader = async (id) => {
  if (id === 'survival') return { ...survival, ...ui }
  if (id === 'duel') return { ...duel, ...ui }
  if (id === 'highlow')
    return {
      ...highlow,
      ...ui,
      // Two high/low rounds with a guaranteed final result for rematch voting.
      create: (n, rules) => ({
        ...highlow.create(n, rules),
        trail: [{ rank: 3, suit: 'S' }],
        pile: [
          { rank: 3, suit: 'C' },
          { rank: 4, suit: 'H' },
        ],
      }),
    }
  throw Error('알 수 없는 테이블')
}
async function until(check: () => boolean) {
  const timeout = Date.now() + 5000
  while (!check()) {
    assert.ok(Date.now() < timeout, '프레임이 동기화되지 않았습니다. ' + check.toString())
    await delay(8)
  }
}

// Simulate MyRelay's broadcast delivery and directory snapshot. Private channels,
// host validation, state projection and the reconnect logic run without stubs.
function room(t: TestContext) {
  const code = createRoomCode()
  const clients = new Map<string, WebSocket>()
  const packets: string[] = []
  const directory: Record<string, unknown> = {}
  const errors: string[] = []
  let connections = 0
  let version = 0
  const deliver = (socket: WebSocket, message: unknown) => {
    const data = JSON.stringify(message)
    queueMicrotask(() => socket.onmessage?.(new MessageEvent('message', { data })))
  }
  const openSocket: OpenSocket = (url) => {
    assert.equal(url, 'wss://myrelay.moongux.workers.dev/ws/' + PROGRAM_ID + '/' + code)
    const from = 'player-' + ++connections
    const socket = {
      readyState: 1,
      send(raw: string) {
        packets.push(raw)
        const msg = JSON.parse(raw)
        if (msg.type === 'event') {
          for (const [id, target] of clients) if (id !== from) deliver(target, { ...msg, from })
        } else {
          const { key, value } = msg
          directory[key] = value
          version++
          for (const socket of clients.values())
            deliver(socket, { type: 'state.changed', key, value, from, version })
        }
      },
      close() {
        clients.delete(from)
      },
    } as WebSocket
    clients.set(from, socket)
    deliver(socket, {
      type: 'session.ready',
      programId: PROGRAM_ID,
      sessionId: code,
      clientId: from,
      state: directory,
      version,
    })
    return socket
  }
  async function enter(name: string, role: 'host' | 'guest' | 'watch' = 'guest') {
    const items = new Map<string, string>()
    const alerts: string[] = []
    const reactions: Array<[number, string]> = []
    let frame: Frame | undefined
    const desk = await online({
      code,
      host: role === 'host',
      watch: role === 'watch',
      profile: { name, avatar: 'fox' },
      game: 'survival',
      openSocket,
      load,
      storage: {
        getItem: (key) => items.get(key) ?? null,
        setItem: (k, v) => items.set(k, v),
        removeItem: (k) => items.delete(k),
      },
      publish: (f) => {
        frame = f
      },
      alert: (m) => alerts.push(m),
      error: (m) => errors.push(m),
      reaction: (seat, text) => reactions.push([seat, text]),
    })
    let exited = false
    function leave() {
      if (!exited) {
        exited = true
        desk.leave()
      }
    }
    t.after(leave)
    await until(() => !!frame)
    return {
      ...desk,
      leave,
      get frame() {
        return frame!
      },
      get survival() {
        return frame!.view as SurvivalView
      },
      get highlow() {
        return frame!.view as HighLowView
      },
      alerts,
      reactions,
    }
  }
  const disconnect = (n: number) =>
    clients.get('player-' + n)!.onclose?.(new CloseEvent('close', { code: 1006 }))
  function verify() {
    assert.deepEqual(errors, [])
    assert.ok(packets.length > 0)
    for (const raw of packets) {
      assert.ok(Buffer.byteLength(raw) <= 16384)
      assert.doesNotMatch(
        raw,
        /"(profile|players|seat|view|rank|picks|hands|action|remaining|bets|choices)"|테이블장|참가자|관전자|반갑습니다/,
      )
      const msg = JSON.parse(raw)
      if (msg.type === 'event') {
        assert.equal(msg.name, 'poker')
        assert.equal(msg.data.kind, 'suite')
        assert.ok(typeof msg.data.body === 'string')
      } else {
        assert.equal(msg.type, 'state.set')
        assert.equal(msg.key, 'table')
        assert.equal(msg.value.kind, 'suite3')
      }
    }
  }
  return { enter, disconnect, verify, errors }
}

test('통합 릴레이 · 대기실 좌석 전환, 게임 정원, 프로필, 관전과 퇴장', async (t) => {
  const r = room(t)
  const owner = await r.enter('테이블장', 'host')
  const player = await r.enter('참가자')
  const viewer = await r.enter('관전자', 'watch')
  assert.deepEqual([owner.frame.seat, player.frame.seat, viewer.frame.seat], [0, 1, -1])
  assert.equal(owner.frame.watching, 1)
  owner.configure!({ ...defaults, lives: 5 })
  await until(() => viewer.frame.rules.lives === 5 && player.frame.rules.lives === 5)
  viewer.command({ kind: 'role', watch: false })
  await until(() => viewer.frame.seat === 2)
  assert.equal(owner.frame.players.length, 3)
  owner.change('duel')
  await until(() => owner.alerts.length > 0)
  assert.equal(owner.frame.game, 'survival')
  player.command({ kind: 'role', watch: true })
  await until(() => player.frame.seat === -1 && viewer.frame.seat === 1)
  owner.change('duel')
  await until(() => [owner, player, viewer].every((p) => p.frame.game === 'duel'))
  assert.equal(owner.frame.watching, 1)
  const extra = await r.enter('추가관전자')
  assert.equal(extra.frame.seat, -1)
  viewer.profile({ name: '새참가자', avatar: 'cat' })
  await until(() => player.frame.players[1].name === '새참가자')
  viewer.emote('반갑습니다')
  await until(() => player.reactions.length === 1 && owner.reactions.length === 1)
  assert.deepEqual(owner.reactions, [[1, '반갑습니다']])
  extra.leave()
  await until(() => owner.frame.watching === 1)
  owner.start(defaults)
  await until(() => !!viewer.frame.info)
  const late = await r.enter('늦은손님')
  assert.equal(late.frame.seat, -1)
  assert.deepEqual((late.frame.view as { mine: unknown[] }).mine, [])
  viewer.leave()
  await until(() => owner.frame.info === null && owner.frame.players.length === 1)
  r.verify()
})

test('통합 릴레이 · 좌석별 비공개 패, 관전 제한, 게스트 동시 교환과 결과 공유', async (t) => {
  const r = room(t)
  const a = await r.enter('테이블장', 'host')
  const b = await r.enter('참가자1')
  const c = await r.enter('참가자2')
  a.start(defaults)
  const watcher = await r.enter('관전자')
  const all = [a, b, c, watcher]
  await until(() => all.every((p) => p.frame.rev === a.frame.rev))
  for (const p of all) {
    assert.equal(p.survival.hands.flat().length, p === watcher ? 0 : 5)
    assert.ok(!('remaining' in p.survival))
  }
  const move = { kind: 'move', action: { type: 'swap', cards: [0, 1] } } as const
  watcher.command(move)
  watcher.command({ kind: 'role', watch: false })
  b.command(move)
  c.command(move)
  await until(() => all.every((p) => p.frame.step === 2))
  assert.equal(watcher.frame.seat, -1)
  assert.deepEqual(watcher.survival.swaps, [0, 0, 0])
  assert.deepEqual(b.survival.swaps, [0, 2, 0])
  assert.deepEqual(c.survival.swaps, [0, 0, 2])
  b.command(move)
  await until(() => b.alerts.length === 1)
  assert.equal(a.frame.step, 2)
  a.command(move)
  await until(() => all.every((p) => !!p.frame.info?.result))
  assert.equal(watcher.survival.hands.flat().length, 15)
  for (const p of all) assert.deepEqual(p.survival, a.survival)
  c.command({ kind: 'next' })
  await until(() => all.every((p) => p.frame.info?.round === 2))
  assert.equal(watcher.survival.hands.flat().length, 0)
  r.verify()
})

test('통합 릴레이 · 재대결 투표 중복 방지, 참가자 전원 동의 후 새 경기', async (t) => {
  const r = room(t)
  const owner = await r.enter('테이블장', 'host')
  const guest = await r.enter('참가자')
  const observer = await r.enter('관전자', 'watch')
  const all = [owner, guest, observer]
  owner.change('highlow')
  await until(() => all.every((p) => p.frame.game === 'highlow'))
  owner.start(defaults)
  const previous = owner.frame.match
  await until(() => all.every((p) => !!p.frame.info))
  const high = { kind: 'move', action: { type: 'guess', direction: 'high', boost: false } } as const
  for (let round = 1; round <= 2; round++) {
    guest.command(high)
    await until(() => observer.highlow.submitted[1])
    assert.deepEqual(observer.highlow.picks, [null, null])
    owner.command(round === 1 ? high : { kind: 'move', action: { ...high.action, direction: 'low' } })
    await until(() => all.every((p) => !!p.frame.info?.result))
    if (round === 1) {
      assert.equal(owner.frame.info!.result!.final, false)
      guest.command({ kind: 'next' })
      await until(() => all.every((p) => p.frame.info?.round === 2))
    }
  }
  assert.equal(owner.frame.info!.result!.final, true)
  assert.deepEqual(observer.frame.info!.result!.winners, [0])
  observer.command({ kind: 'next' })
  guest.command({ kind: 'next' })
  await until(() => guest.frame.ready.length === 1)
  guest.command({ kind: 'next' })
  await until(() => guest.alerts.length > 0)
  assert.deepEqual(owner.frame.ready, [1])
  assert.equal(owner.frame.match, previous)
  owner.command({ kind: 'next' })
  await until(() => all.every((p) => p.frame.match !== previous))
  for (const p of all) {
    assert.equal(p.frame.match, owner.frame.match)
    assert.deepEqual(p.frame.ready, [])
    assert.equal(p.frame.info?.round, 1)
  }
  r.verify()
})

test('통합 릴레이 · 게스트 재접속 후 같은 좌석과 비공개 패로 복귀', async (t) => {
  const r = room(t)
  const a = await r.enter('테이블장', 'host')
  const b = await r.enter('참가자')
  a.start(defaults)
  await until(() => !!b.frame.info)
  const hand = structuredClone(b.survival.hands[1])
  r.disconnect(2)
  assert.ok(b.frame.pause)
  a.command({ kind: 'move', action: { type: 'swap', cards: [] } })
  await until(() => !b.frame.pause && b.frame.step === 1)
  assert.equal(b.frame.seat, 1)
  assert.deepEqual(b.survival.hands, [[], hand])
  assert.equal(a.frame.players.length, 2)
  b.command({ kind: 'move', action: { type: 'swap', cards: [] } })
  await until(() => !!a.frame.info?.result)
  r.verify()
})

test('통합 릴레이 · 방장 재접속 후 같은 경기의 진행 재개', async (t) => {
  const r = room(t)
  const a = await r.enter('테이블장', 'host')
  const b = await r.enter('참가자')
  a.start({ ...defaults, seconds: 30 })
  await until(() => !!b.frame.info)
  const hand = structuredClone(b.survival.hands[1])
  r.disconnect(1)
  assert.ok(a.frame.pause)
  await until(() => !a.frame.pause)
  a.command({ kind: 'move', action: { type: 'swap', cards: [] } })
  await until(() => !b.frame.pause && b.frame.step === 1)
  assert.deepEqual(b.survival.hands, [[], hand])
  b.command({ kind: 'move', action: { type: 'swap', cards: [] } })
  await until(() => !!a.frame.info?.result)
  r.verify()
})
