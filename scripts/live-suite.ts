import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { newCode } from '../src/app/routes'
import { online } from '../src/suite/network'
import { defaults } from '../src/suite/types'
import { indianEngine, type IndianView } from '../src/suite/classicEngines'
import { highlow } from '../src/games/originals/highlow'
import type { Desk, Frame } from '../src/suite/desk'
const code = newCode()
const peers: Desk[] = []
const frames: Frame[] = []
const errors: string[] = []
let heard = false
async function until(name: string, ready: () => boolean) {
  const deadline = Date.now() + 25000
  while (!ready()) {
    if (errors.length) throw Error(errors.join(', '))
    if (Date.now() > deadline) throw Error(name + ' timed out')
    await delay(60)
  }
  console.log('OK', name)
}
async function enter(i: number) {
  peers.push(
    await online({
      code,
      host: i === 0,
      watch: i === 2,
      game: 'indian',
      profile: { name: 'Test' + i, avatar: 'shiba' },
      load: async (game) => ({
        ...(game === 'indian' ? indianEngine : highlow),
        Screen: () => null,
        Help: () => null,
      }),
      publish: (f) => {
        frames[i] = f
      },
      alert: (t) => errors.push(t),
      error: (t) => errors.push(t),
      reaction: () => {
        if (i === 2) heard = true
      },
    }),
  )
  await until('seat ' + i, () => !!frames[i])
}
try {
  for (let i = 0; i < 3; i++) await enter(i)
  assert.deepEqual(
    frames.map((f) => f.seat),
    [0, 1, -1],
  )
  peers[0].start(defaults)
  await until('indian', () => frames.every((f) => !!f.info))
  assert.ok(!(frames[2].view as IndianView).opponentCard)
  assert.ok((frames[1].view as IndianView).opponentCard)
  peers[1].emote('👍')
  await until('reaction', () => heard)
  peers[0].command({ kind: 'move', action: { type: 'check' } })
  await until('check', () => frames.every((f) => f.step === 1))
  peers[1].command({ kind: 'move', action: { type: 'check' } })
  await until('settlement', () => frames.every((f) => !!f.info?.result))
  assert.deepEqual(frames[2].info, frames[0].info)
  peers[0].change('highlow')
  await until('game change', () => frames.every((f) => !f.info && f.game === 'highlow'))
  peers[0].start(defaults)
  await until('start highlow', () => frames.every((f) => !!f.info))
  peers
    .slice(0, 2)
    .forEach((p) =>
      p.command({ kind: 'move', action: { type: 'guess', direction: 'low', boost: false } }),
    )
  await until('simultaneous choices', () => frames.every((f) => !!f.info?.result))
  assert.deepEqual(frames[2].info, frames[0].info)
  peers[1].command({ kind: 'next' })
  await until('round two', () => frames.every((f) => f.info?.round === 2))
  assert.deepEqual(errors, [])
} finally {
  peers.forEach((p) => p.leave())
}
