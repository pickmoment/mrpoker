import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isProfile, validName } from '../src/profile'

test('nicknames respect allowed characters and both length boundaries', () => {
  for (const name of ['한국', '한글aBc123', '1234567890', '가나다라마바사아자차'])
    assert.ok(validName(name))
  for (const name of ['', 'A', '가', '12345678901', 'abc def', 'a-b', '이름💜', '<test>', ' 이름'])
    assert.ok(!validName(name))
})

test('accept only known avatar IDs and an exact public profile', () => {
  const valid = { name: 'Poker1', avatar: 'panda' }
  assert.ok(isProfile(valid))
  for (const item of [
    undefined,
    [],
    { ...valid, name: 42 },
    { ...valid, avatar: 'constructor' },
    { ...valid, avatar: 'url' },
    { ...valid, extra: 'data' },
  ])
    assert.ok(!isProfile(item))
})
