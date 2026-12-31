import { cards, type Player, type State } from './model'
import { rankPoker, rankBadugi, type Card } from './rank'

export function bestHand(g: Pick<State, 'mode' | 'board'>, hand: Card[]) {
  return g.mode === 'badugi' ? rankBadugi(hand) : rankPoker([...hand, ...g.board])
}

export function pot(players: Pick<Player, 'total'>[]) {
  return players.reduce((sum, p) => sum + p.total, 0)
}
export function settle(g: State) {
  const scores = g.players.map((p) => (p.folded ? -1 : bestHand(g, p.hand).value))
  // A folded player adds dead money but cannot create a separate side pot.
  // Merge it before splitting so odd chips are awarded only once per pot.
  const thresholds = [...new Set(g.players.filter((p) => !p.folded).map((p) => p.total))].sort(
    (a, b) => a - b,
  )
  let previous = 0
  g.pots = []
  for (const cap of thresholds) {
    const covered = g.players.map((p, i) => (p.total >= cap ? i : -1)).filter((i) => i !== -1)
    const amount = g.players.reduce((n, p) => n + Math.max(0, Math.min(p.total, cap) - previous), 0)
    if (!amount) continue
    const best = Math.max(...covered.map((i) => scores[i]))
    // An uncalled excess is returned to its owner, not treated as a won pot.
    const refund =
      covered.length === 1
        ? cap - Math.max(previous, ...g.players.filter((_, i) => i !== covered[0]).map((p) => p.total))
        : 0
    previous = cap
    if (refund > 0) g.players[covered[0]].paid += refund
    if (amount === refund) continue
    const distance = (i: number) => (i - g.dealer - 1 + scores.length) % scores.length
    const winners = covered.filter((i) => scores[i] === best).sort((a, b) => distance(a) - distance(b))
    const matched = amount - refund
    g.pots.push({ amount: matched, winners })
    winners.forEach((i, index) => {
      g.players[i].win = true
      g.players[i].paid +=
        Math.floor(matched / winners.length) + Number(index < matched % winners.length)
    })
  }
  for (const p of g.players) p.stack += p.paid
  g.phase = 'result'
  g.turn = -1
  g.at = 0
  g.equities = []
}

function wayToWin(g: State, board: Card[], shares: number[]) {
  const scores = g.players.map((p) => (p.folded ? -1 : rankPoker([...p.hand, ...board]).value))
  const best = Math.max(...scores)
  const count = scores.filter((x) => x === best).length
  scores.forEach((v, i) => {
    if (v === best) shares[i] += 1 / count
  })
}

/** Expected showdown share, including ties. Uses only visible cards, never the shuffled deck. */
export function equity(g: State) {
  const hidden = g.players.flatMap((p) => (p.folded ? [] : p.hand))
  const visible = [...hidden, ...g.board]
  const unknown = cards().filter(
    (card) => !visible.some((c) => c.rank === card.rank && c.suit === card.suit),
  )
  const shares = g.players.map(() => 0)
  const need = 5 - g.board.length
  const samples = need === 0 ? 1 : need === 1 ? unknown.length : 300
  for (let i = 0; i < samples; i++) {
    const board = g.board.slice()
    if (need === 1) board.push(unknown[i])
    else
      for (let k = 0; k < need; k++) {
        const j = k + Math.floor(Math.random() * (unknown.length - k))
        ;[unknown[k], unknown[j]] = [unknown[j], unknown[k]]
        board.push(unknown[k])
      }
    wayToWin(g, board, shares)
  }
  return shares.map((v) => Math.round((v / samples) * 1000) / 10)
}
