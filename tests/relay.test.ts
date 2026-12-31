import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { setImmediate as flush } from 'node:timers/promises'
import { createRoomCode, isRoomCode, onlineRoom, PROGRAM_ID } from '../src/relay/index'
import type { RoomView } from '../src/relay/index'
import type { OpenSocket } from '../src/relay/transport'

function harness(t: TestContext) {
  const code = createRoomCode()
  const clients = new Map<string, WebSocket>()
  const messages: Record<string, unknown>[] = []
  let count = 0
  let state: Record<string, unknown> = {}
  let version = 0

  function deliver(socket: WebSocket, message: unknown) {
    const data = JSON.stringify(message)
    queueMicrotask(() => socket.onmessage?.(new MessageEvent('message', { data })))
  }

  const openSocket: OpenSocket = (url) => {
    assert.equal(url, 'wss://myrelay.moongux.workers.dev/ws/' + PROGRAM_ID + '/' + code)
    const from = 'connection-' + ++count
    let ready = false
    const socket = {
      readyState: 1,
      send(json: string) {
        assert.ok(ready)
        assert.ok(Buffer.byteLength(json) <= 16_384)
        const message = JSON.parse(json)
        messages.push(message)
        if (message.type === 'event') {
          for (const [id, target] of clients) {
            if (id !== from) deliver(target, { ...message, from })
          }
        } else {
          assert.equal(message.type, 'state.set')
          const { key, value } = message
          state = { ...state, [key]: value }
          version++
          for (const target of clients.values()) {
            deliver(target, { type: 'state.changed', key, value, from, version })
          }
        }
      },
      close() {
        clients.delete(from)
      },
    } as WebSocket
    clients.set(from, socket)
    queueMicrotask(() => {
      ready = true
    })
    deliver(socket, {
      type: 'session.ready',
      programId: PROGRAM_ID,
      sessionId: code,
      clientId: from,
      version,
      state,
    })
    return socket
  }

  function enter(host: boolean) {
    let view: RoomView
    const reactions: string[] = []
    const room = onlineRoom({
      code,
      host,
      openSocket,
      onChange: (next) => {
        view = next
      },
      onEmote: (text) => reactions.push(text),
    })
    t.after(() => room.leave())
    return {
      ...room,
      get view() {
        return view
      },
      reactions,
    }
  }

  function disconnect(id: number, code: number) {
    clients.get('connection-' + id)!.onclose?.(new CloseEvent('close', { code }))
  }
  function foreign(data: unknown) {
    for (const target of clients.values())
      deliver(target, { type: 'event', name: 'poker', from: 'third', data })
  }
  return { enter, messages, disconnect, foreign, version: () => version, count: () => count }
}

test('room codes are six uppercase characters and safe for MyRelay paths', () => {
  assert.ok(isRoomCode(createRoomCode()))
  for (const invalid of ['12345', 'abcdef', 'A123/4', '1234567']) assert.ok(!isRoomCode(invalid))
})

test('Indian poker rematch waits for both seats, in either order or simultaneously', async (t) => {
  const random = crypto.getRandomValues.bind(crypto)
  let rank = 0
  t.mock.method(crypto, 'getRandomValues', (bytes: Uint8Array) => {
    if (bytes.length !== 1) return random(bytes)
    bytes[0] = rank++ % 2
    return bytes
  })
  for (const order of ['guest', 'host', 'both']) {
    const h = harness(t)
    const host = h.enter(true)
    const guest = h.enter(false)
    await flush()
    host.act({ type: 'raise', amount: 950 })
    await flush()
    guest.act({ type: 'call' })
    await flush()
    assert.ok(host.view.game?.stacks.includes(0))
    const first = order === 'guest' ? guest : host
    first.next()
    if (order !== 'both') {
      await flush()
      first.next()
      await flush()
      assert.deepEqual(host.view.rematch, [first.view.seat])
      assert.equal(guest.view.game?.phase, 'result')
    }
    ;(first === host ? guest : host).next()
    await flush()
    assert.deepEqual(host.view.game?.stacks, [950, 950])
    assert.deepEqual(host.view.rematch, [])
    assert.deepEqual(host.view.game, guest.view.game)
  }
})

test('profiles sync on join, edit and reconnect without changing the hand or saved state', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const h = harness(t)
  const host = h.enter(true)
  const guest = h.enter(false)
  const a = { name: '봄바람', avatar: 'rabbit' } as const
  const b = { name: 'Poker12', avatar: 'frog' } as const
  host.setProfile?.(a)
  guest.setProfile?.(b)
  await flush()
  assert.deepEqual(host.view.opponentProfile, b)
  assert.deepEqual(guest.view.opponentProfile, a)
  const version = h.version()
  const rank = guest.view.opponentCard
  const updated = { name: '저녁별', avatar: 'fox' } as const
  guest.setProfile?.(updated)
  await flush()
  assert.deepEqual(host.view.opponentProfile, updated)
  assert.equal(h.version(), version)
  h.disconnect(2, 1006)
  host.setProfile?.(b)
  t.mock.timers.tick(900)
  await flush()
  assert.deepEqual(guest.view.opponentProfile, b)
  assert.equal(guest.view.opponentCard, rank)
  assert.doesNotMatch(
    JSON.stringify(h.messages.filter((m) => m.type === 'state.set')),
    /profile|봄바람|저녁별|Poker12/,
  )
})

test('host resolves simultaneous join, bet, reveal, guest next and fold, leaving no early ranks on the wire', async (t) => {
  const h = harness(t)
  const a = h.enter(true)
  const b = h.enter(false)
  await flush()
  assert.equal(a.view.status, 'playing')
  assert.equal(b.view.status, 'playing')
  const cards = [b.view.opponentCard, a.view.opponentCard]
  b.act({ type: 'fold' }) // out of turn
  a.act({ type: 'raise', amount: 100 })
  a.act({ type: 'fold' }) // still pending
  await flush()
  assert.equal(a.view.game?.pot, 200)
  assert.deepEqual(a.view.game, b.view.game)
  assert.doesNotMatch(JSON.stringify(h.messages), /"rank"|"cards":\[/)
  b.act({ type: 'call' })
  await flush()
  assert.equal(a.view.game?.phase, 'result')
  assert.deepEqual(a.view.game?.cards, cards)
  assert.deepEqual(a.view.game, b.view.game)
  b.next()
  await flush()
  assert.equal(a.view.game?.hand, 2)
  b.act({ type: 'fold' })
  await flush()
  assert.equal(a.view.game?.winner, 0)
  assert.deepEqual(a.view.game, b.view.game)
})

test('rejects a third seat and foreign requests, sends one-shot emotes and observes leave', async (t) => {
  const h = harness(t)
  const a = h.enter(true)
  await flush()
  assert.equal(a.view.status, 'waiting')
  const b = h.enter(false)
  await flush()
  const c = h.enter(false)
  await flush()
  assert.equal(c.view.status, 'error')
  a.act({ type: 'check' })
  await flush()
  h.foreign({ kind: 'play', version: h.version(), action: { type: 'fold' } })
  h.foreign({ kind: 'emote', text: '❌' })
  b.emote('👍')
  await flush()
  assert.equal(a.view.game?.phase, 'betting')
  assert.deepEqual(a.reactions, ['👍'])
  assert.deepEqual(b.reactions, [])
  b.leave()
  await flush()
  assert.equal(a.view.status, 'error')
})

test('rejoin replaces the snapshot, preserves the opponent rank, and close 4001 stops retries', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const h = harness(t)
  const a = h.enter(true)
  const b = h.enter(false)
  await flush()
  const rank = b.view.opponentCard
  h.disconnect(2, 1006)
  assert.equal(b.view.status, 'reconnecting')
  a.act({ type: 'check' })
  await flush()
  t.mock.timers.tick(900)
  await flush()
  assert.equal(b.view.opponentCard, rank)
  assert.deepEqual(a.view.game, b.view.game)
  b.act({ type: 'check' })
  await flush()
  assert.equal(a.view.game?.phase, 'result')
  h.disconnect(3, 4001)
  t.mock.timers.tick(60000)
  assert.equal(b.view.status, 'error')
  assert.equal(h.count(), 3)
})
