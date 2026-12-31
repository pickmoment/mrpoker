import { test } from 'node:test'
import assert from 'node:assert/strict'
import { accumulate, emptyStats } from '../src/match/stats'
import { readRoute, routeHash } from '../src/app/routes'

test('match stats ignore duplicate results, preserve totals beyond 30 rounds and track recoveries', () => {
  let stats = emptyStats()
  for (let round = 1; round <= 40; round++) {
    const loss = round % 2 === 1
    const record = {
      round,
      net: loss ? -800 : 800,
      balance: loss ? 200 : 1000,
      detail: '',
      final: false,
    }
    stats = accumulate(accumulate(stats, record), record)
  }
  assert.equal(stats.recent.length, 30)
  assert.equal(stats.count, 40)
  assert.equal(stats.recoveries, 20)
  assert.equal(stats.wins, 20)
  assert.equal(stats.losses, 20)
  assert.equal(stats.best, 800)
})
test('links distinguish games, preserve legacy invitations and never grant host by URL', () => {
  const code = 'BAC123'
  const hash = routeHash({ game: 'blackjack', entry: { code, host: true } })
  assert.deepEqual(readRoute(hash, null), { game: 'blackjack', entry: { code, host: false } })
  assert.equal(readRoute(hash, { hostCode: code })?.entry?.host, true)
  assert.equal(readRoute('#room=' + code, null)?.game, 'indian')
  assert.equal(readRoute('', null), null)
})
