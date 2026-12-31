import { DECKS, SUITS, type Card, type Game, type Hand, type Outcome, type Random } from './types'

export function score(cards: readonly Card[]): number {
  let total = 0
  let ace = false
  for (const { rank } of cards) {
    total += Math.min(rank, 10)
    if (rank === 1) ace = true
  }
  return ace && total <= 11 ? total + 10 : total
}

export function cardId(card: Card) {
  return SUITS.indexOf(card.suit) * 13 + card.rank - 1
}

// Reconstruct the public remainder. No future deck order exists on either client.
function choose(size: number, random?: Random): number {
  if (random) {
    const fraction = random()
    if (!(fraction >= 0 && fraction < 1)) throw new RangeError('난수 범위를 벗어났습니다.')
    return Math.floor(fraction * size)
  }
  const sample = new Uint16Array(1)
  const limit = Math.floor(65536 / size) * size
  do crypto.getRandomValues(sample)
  while (sample[0] >= limit)
  return sample[0] % size
}

export function draw(game: Game, random?: Random): Card {
  const remaining = new Uint8Array(52).fill(DECKS)
  let count = 52 * DECKS
  function remove(card: Card) {
    remaining[cardId(card)]--
    count--
  }
  game.dealer.forEach(remove)
  for (const player of game.players) {
    for (const hand of player.hands) hand.cards.forEach(remove)
  }
  let choice = choose(count, random)
  for (let id = 0; id < remaining.length; id++) {
    if (choice < remaining[id]) return { suit: SUITS[Math.floor(id / 13)], rank: (id % 13) + 1 }
    choice -= remaining[id]
  }
  throw new Error('카드를 뽑을 수 없습니다.')
}

export function outcome(hand: Hand, split: boolean, dealer: Card[]): Outcome {
  const total = score(hand.cards)
  const target = score(dealer)
  const natural = !split && total === 21 && hand.cards.length === 2
  if (total > 21) return 'bust'
  if (target === 21 && dealer.length === 2) return natural ? 'push' : 'lose'
  if (natural) return 'blackjack'
  if (total === target) return 'push'
  return target > 21 || total > target ? 'win' : 'lose'
}

export function profit(bet: number, result: Outcome): number {
  if (result === 'blackjack') return Math.floor((bet * 3) / 2)
  if (result === 'win') return bet
  if (result === 'push') return 0
  return -bet
}
