// Opt-in test. Creates a new MyRelay session and closes every socket on exit.
import assert from 'node:assert/strict'
import { setTimeout as pause } from 'node:timers/promises'
import { createRoomCode } from '../src/relay/local'
import { onlineBlackjack, type BlackjackRoom, type BlackjackView } from '../src/games/blackjack/room'

const code = 'B' + createRoomCode().slice(1)
const rooms: BlackjackRoom[] = []
const views: BlackjackView[] = []
let reaction = ''

function enter(index: number) {
  rooms.push(
    onlineBlackjack({
      code,
      host: index === 0,
      profile: { name: 'Test' + index, avatar: index === 0 ? 'shiba' : 'panda' },
      onChange: (view) => {
        views[index] = view
      },
      onEmote: (_, text) => {
        reaction = text
      },
    }),
  )
}

async function wait(label: string, done: () => boolean) {
  const start = Date.now()
  while (!done()) {
    const error = views.find((v) => v.status === 'error')
    if (error) throw new Error(label + ' — ' + error.message)
    if (Date.now() - start > 25000) throw new Error(label + ' timed out')
    await pause(50)
  }
}

try {
  enter(0)
  await wait('create', () => views[0].status === 'waiting')
  enter(1)
  await wait('join', () =>
    views.every(
      (v) =>
        v.status === 'waiting' &&
        !v.pending &&
        v.profiles.length === 2 &&
        v.profiles[0].name === 'Test0' &&
        v.profiles[1].name === 'Test1',
    ),
  )
  rooms[0].start()
  await wait('start', () => views.every((v) => v.game?.phase === 'betting'))
  rooms[1].emote('👍')
  await wait('reaction', () => reaction === '👍')
  rooms.forEach((r) => r.act({ type: 'bet', amount: 50 }))
  await wait('deal', () => views.every((v) => v.game?.phase !== 'betting' && !v.pending))
  while (views[0].game?.phase === 'playing') {
    const seat = views[0].game.turn
    await wait('active seat', () => views[seat].game?.turn === seat)
    rooms[seat].act({ type: 'stand' })
    await wait('stand', () => views[0].game?.turn !== seat)
  }
  await wait('dealer', () => views.every((v) => v.game?.phase === 'result'))
  assert.deepEqual(views[1].game, views[0].game)
  rooms[1].next()
  await wait('next', () => views.every((v) => v.game?.round === 2))
  assert.deepEqual(views[1].game, views[0].game)
  console.log(
    'Blackjack OK — 2 clients, profiles, emote, simultaneous bets, dealer, settlement, next round',
  )
} finally {
  rooms.forEach((room) => room.leave())
}
