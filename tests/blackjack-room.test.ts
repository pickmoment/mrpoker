import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { setImmediate as flush } from 'node:timers/promises'
import { PROGRAM_ID, type OpenSocket } from '../src/relay/transport'
import { onlineBlackjack, type BlackjackView } from '../src/games/blackjack/room'
import { isTable } from '../src/games/blackjack/room/table'

function harness(t: TestContext) {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const code = 'BJ1234'
  const clients = new Map<string, WebSocket>()
  let version = 0
  let count = 0
  let state: Record<string, unknown> = {}
  function deliver(socket: WebSocket, message: unknown) {
    const data = JSON.stringify(message)
    queueMicrotask(() => socket.onmessage?.(new MessageEvent('message', { data })))
  }
  const openSocket: OpenSocket = () => {
    const from = 'socket-' + ++count
    const socket = {
      readyState: 1,
      send(json: string) {
        assert.ok(Buffer.byteLength(json) <= 16_384)
        const msg = JSON.parse(json)
        if (msg.type === 'event') {
          for (const [id, peer] of clients) if (id !== from) deliver(peer, { ...msg, from })
        } else {
          assert.equal(msg.type, 'state.set')
          assert.ok(isTable(msg.value))
          assert.doesNotMatch(json, /Player|avatar/)
          state = { table: msg.value }
          version++
          for (const peer of clients.values())
            deliver(peer, { type: 'state.changed', key: 'table', value: msg.value, version, from })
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
      version,
      state,
      clientId: from,
    })
    return socket
  }
  function enter(index: number) {
    let view: BlackjackView
    const reactions: string[] = []
    const room = onlineBlackjack({
      code,
      host: index === 0,
      openSocket,
      profile: { name: 'Player' + index, avatar: 'cat' },
      onChange: (update) => {
        view = update
      },
      onEmote: (seat, text) => reactions.push(seat + text),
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
  function disconnect(index: number, code: number) {
    clients.get('socket-' + index)!.onclose?.(new CloseEvent('close', { code }))
  }
  return { enter, disconnect, version: () => version }
}

test('six seats, lobby leave, profile events, full room, simultaneous bets and next round', async (t) => {
  const h = harness(t)
  const host = h.enter(0)
  await flush()
  host.start()
  assert.equal(host.view.status, 'waiting')
  const interim = h.enter(7)
  await flush()
  interim.leave()
  await flush()
  assert.equal(host.view.profiles.length, 1)
  const rooms = [host, ...[1, 2, 3, 4, 5].map(h.enter)]
  await flush()
  assert.deepEqual(
    rooms.map((r) => r.view.seat),
    [0, 1, 2, 3, 4, 5],
  )
  assert.deepEqual(
    rooms.map((r) => r.view.profiles.length),
    [6, 6, 6, 6, 6, 6],
  )
  const extra = h.enter(6)
  await flush()
  assert.equal(extra.view.status, 'error')
  rooms[1].start()
  assert.equal(host.view.status, 'waiting')
  host.start()
  await flush()
  const version = h.version()
  rooms[3].setProfile({ name: 'PlayerX', avatar: 'fox' })
  rooms[3].emote('👍')
  host.act({ type: 'bet', amount: 53 })
  rooms[1].act({ type: 'bet', amount: 53 })
  await flush()
  assert.equal(h.version(), version)
  assert.deepEqual(host.reactions, ['3👍'])
  assert.equal(rooms[4].view.profiles[3].name, 'PlayerX')
  rooms.forEach((r) => r.act({ type: 'bet', amount: 50 }))
  await flush()
  assert.equal(h.version(), version + 6)
  assert.ok(rooms.every((r) => !r.view.pending))
  assert.ok(host.view.game?.players.every((p) => p.bet === 50))
  while (host.view.game?.phase === 'playing') {
    const before = h.version()
    const current = host.view.game.turn
    rooms[(current + 1) % 6].act({ type: 'stand' })
    rooms[current].act({ type: 'stand' })
    await flush()
    assert.equal(h.version(), before + 1)
  }
  for (let i = 0; i < 18 && host.view.game?.phase === 'dealer'; i++) {
    t.mock.timers.tick(900)
    await flush()
  }
  assert.equal(host.view.game?.phase, 'result')
  for (const r of rooms) assert.deepEqual(r.view.game, host.view.game)
  rooms[1].next()
  await flush()
  assert.ok(rooms.every((r) => r.view.game?.round === 2))
  rooms[1].leave()
  await flush()
  assert.equal(host.view.status, 'error')
})

test('first bankruptcy requires all votes, carries no stale actions into the new match', async (t) => {
  const h = harness(t)
  const host = h.enter(0)
  const guest = h.enter(1)
  await flush()
  host.start()
  await flush()
  // Host and guest each receive two aces. Dealer draws a ten, then a ten.
  const samples = [0, 0, 54, 0, 0, 54]
  const random = crypto.getRandomValues.bind(crypto)
  t.mock.method(crypto, 'getRandomValues', (array: Uint8Array | Uint16Array) => {
    if (array instanceof Uint16Array) {
      array[0] = samples.shift() ?? 54
      return array
    }
    return random(array)
  })
  host.act({ type: 'bet', amount: 1000 })
  guest.act({ type: 'bet', amount: 50 })
  await flush()
  host.act({ type: 'stand' })
  await flush()
  guest.act({ type: 'stand' })
  await flush()
  t.mock.timers.tick(900)
  await flush()
  assert.equal(host.view.game?.phase, 'result')
  assert.equal(host.view.game?.players[0].stack, 0)
  guest.next()
  await flush()
  guest.next()
  await flush()
  assert.deepEqual(host.view.rematch, [1])
  host.next()
  await flush()
  assert.deepEqual(guest.view.rematch, [])
  assert.equal(guest.view.game?.phase, 'betting')
  assert.equal(guest.view.game?.players[0].stack, 1000)
})

test('disconnects restore a seat without replaying a bet and deletion closes the room', async (t) => {
  const h = harness(t)
  const host = h.enter(0)
  const guest = h.enter(1)
  await flush()
  host.start()
  await flush()
  guest.act({ type: 'bet', amount: 100 })
  await flush()
  for (const socket of [2, 1]) {
    h.disconnect(socket, 1006)
    t.mock.timers.tick(900)
    await flush()
    assert.equal(guest.view.status, 'playing')
    assert.equal(host.view.status, 'playing')
    assert.equal(guest.view.game?.players[1].bet, 100)
    assert.deepEqual(host.view.game, guest.view.game)
  }
  h.disconnect(3, 4001)
  assert.equal(guest.view.status, 'error')
})
