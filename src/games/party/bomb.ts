import { deck, JOKER, shuffle, short } from './cards'
import { nextSeat, type Action, type State } from './model'

export function alive(s: State) {
  return s.lives.flatMap((life, i) => (life ? [i] : []))
}
function nextAlive(s: State, seat: number) {
  let i = nextSeat(s, seat)
  while (!s.lives[i]) i = nextSeat(s, i)
  return i
}

export function primeBomb(s: State) {
  const active = alive(s)
  const count = active.length * 2
  s.deck = shuffle([...deck().slice(0, count), JOKER])
  s.table = []
  s.discard = []
  s.passes = 0
  s.pot = 0
  for (const i of active) {
    const payment = Math.min(s.chips[i], s.rules.stake)
    s.chips[i] -= payment
    s.pot += payment
  }
  s.label = '폭탄은 단 한 장'
}

export function canPass(lives: number[], chips: number, passes: number, fee: number) {
  return chips >= fee && passes < lives.filter(Boolean).length - 1
}

export function bomb(s: State, seat: number, a: Action) {
  const cost = s.rules.stake
  if (a.type === 'pass' && canPass(s.lives, s.chips[seat], s.passes, cost)) {
    s.chips[seat] -= cost
    s.pot += cost
    s.passes++
    s.turn = nextAlive(s, seat)
    s.label = seat + 1 + '번 패스 · +' + cost
    return true
  }
  if (a.type !== 'draw') return false
  const c = s.deck.pop()!
  s.table = [c]
  s.passes = 0
  if (c !== JOKER) {
    s.pot += cost
    s.discard.push(c)
    s.turn = nextAlive(s, seat)
    s.label = short(c) + ' 안전! · +' + cost
    return true
  }
  s.lives[seat]--
  const winners = alive(s).filter((i) => i !== seat)
  const payment = Math.floor(s.pot / winners.length)
  winners.forEach((i, k) => {
    s.chips[i] += payment + Number(k < s.pot % winners.length)
  })
  s.turn = -1
  s.lastActor = seat
  s.label = seat + 1 + '번 폭발! · ' + (s.lives[seat] ? '생명 −1' : '탈락')
  const final = alive(s).length === 1
  s.result = { winners, scores: [...s.lives], final, detail: s.label + ' · ' + s.pot + '칩 분배' }
  return true
}

export function bombNext(state: State) {
  if (!state.result || state.result.final) return state
  const s = structuredClone(state)
  delete s.result
  s.turn = nextAlive(s, s.lastActor)
  s.round++
  s.step++
  primeBomb(s)
  return s
}

export function bombBot(s: State, seat: number): Action {
  const pass = canPass(s.lives, s.chips[seat], s.passes, s.rules.stake)
  return { type: pass && Math.random() < 1.4 / s.deck.length ? 'pass' : 'draw' }
}
