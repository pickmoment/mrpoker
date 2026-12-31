import { cardText, type Card } from '../originals/shared'

// Public information only. Keep the destination separate from the action card:
// an attack or sale can target a different suit.
export type Play = {
  actor: number
  target: Card['suit']
  stage: number
} & (
  | { kind: 'buy'; card: Card; price: number }
  | { kind: 'sell'; card: Card; price: number; sold: Card[] }
  | { kind: 'pump' | 'dump' | 'support' | 'attack'; card: Card; before: number; after: number }
  | { kind: 'close'; card: Card; change: number }
  | { kind: 'plot'; card: Card | null }
)

export type TowerPlay = {
  actor: number
  stage: number
  before: number
  after: number
  points: number
  bank?: number
} & (
  | { kind: 'escape'; card: null }
  | { kind: 'build' | 'gamble'; card: Card; bust: boolean; bonus?: string }
)

const signed = (n: number) => (n > 0 ? '+' + n : String(n))
export function describePlay(p: Play | TowerPlay) {
  switch (p.kind) {
    case 'escape':
      return {
        label: '탈출 ' + p.points + '점',
        detail: '탈출 · ' + p.points + '점 확정 · 탑 ' + p.after + ' 유지',
        tone: 'sell',
      }
    case 'build':
    case 'gamble': {
      const type = p.kind === 'gamble' ? '도박' : '건설'
      const label = type + (p.bust ? ' 붕괴' : ' +' + p.points + '점')
      const bank = p.bank === undefined ? '' : ' · 자동 탈출 ' + p.bank + '점 확정'
      const bonus = p.bonus ? ' · ' + p.bonus : ''
      return {
        label,
        detail: label + ' · 탑 ' + p.before + ' → ' + p.after + bonus + bank,
        tone: p.bust ? 'down' : p.kind === 'gamble' ? 'buy' : 'up',
      }
    }
    case 'buy':
      return { label: '1주 매수', detail: '1주 매수 · 현금 −' + p.price + 'G', tone: 'buy' }
    case 'sell':
      return {
        label: p.sold.length + '주 매도',
        detail:
          p.sold.length +
          '주 매도 · 현금 +' +
          p.sold.length * p.price +
          'G · 매도 패 ' +
          p.sold.map(cardText).join(' '),
        tone: 'sell',
      }
    case 'plot': {
      if (!p.card) return { label: '공작', detail: '비밀 공작 · 판 끝에 공개', tone: 'plot' }
      const change = p.card.suit === p.target ? p.card.rank : -p.card.rank
      return {
        label: '공작 ' + signed(change),
        detail: '비밀 공작 공개 · 세력 ' + signed(change),
        tone: 'plot',
      }
    }
    case 'close':
      return {
        label: '마감 ' + signed(p.change),
        detail: '동시 마감 주문 · ' + signed(p.change) + 'G',
        tone: p.change > 0 ? 'up' : 'down',
      }
    default: {
      const difference = p.after - p.before
      const market = p.kind === 'pump' || p.kind === 'dump'
      const verb = { pump: '상승', dump: '하락', support: '지원', attack: '공격' }[p.kind]
      const units = market ? 'G' : ''
      const label = verb + ' ' + signed(difference)
      return {
        label,
        detail: label + units + ' · ' + p.before + units + ' → ' + p.after + units,
        tone: p.kind === 'pump' || p.kind === 'support' ? 'up' : 'down',
      }
    }
  }
}
