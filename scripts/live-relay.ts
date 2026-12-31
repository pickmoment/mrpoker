// Explicit network smoke test. Uses one new public session and two short-lived sockets.
import assert from 'node:assert/strict'
import { createRoomCode, onlineRoom, PROGRAM_ID } from '../src/relay/index'
import type { Room, RoomView } from '../src/relay/index'

const code = createRoomCode()
const rooms: Room[] = []
const views: RoomView[] = []
let reaction = ''

function enter(host: boolean) {
  const room = onlineRoom({
    code,
    host,
    onChange(view) {
      views[view.seat] = view
    },
    onEmote(text) {
      reaction = text
    },
  })
  rooms.push(room)
  return room
}

async function waitUntil(stage: string, ready: () => boolean) {
  const start = Date.now()
  while (!ready()) {
    const failure = views.find((view) => view.status === 'error')
    if (failure) throw new Error(stage + ' — ' + failure.message)
    if (Date.now() - start > 25_000) throw new Error(stage + ' timed out')
    await new Promise((resolve) => setTimeout(resolve, 40))
  }
}

try {
  const host = enter(true)
  await waitUntil('create', () => views[0].status === 'waiting')
  const guest = enter(false)
  await waitUntil('join', () => views.every((view) => view.status === 'playing'))
  const cards = [views[1].opponentCard, views[0].opponentCard]
  guest.emote('👍')
  await waitUntil('emote', () => reaction === '👍')
  host.act({ type: 'raise', amount: 100 })
  await waitUntil('bet', () => views.every((view) => view.game?.turn === 1))
  guest.act({ type: 'call' })
  await waitUntil('showdown', () => views.every((view) => view.game?.phase === 'result'))
  assert.deepEqual(views[0].game?.cards, cards)
  assert.deepEqual(views[0].game, views[1].game)
  guest.next()
  await waitUntil('second deal', () => views.every((view) => view.game?.hand === 2))
  assert.deepEqual(views[0].game, views[1].game)
  console.log(`MyRelay ${PROGRAM_ID} OK — 2 clients, emote, bet, call, reveal, next hand`)
} finally {
  rooms.forEach((room) => room.leave())
}
