import type { PluginId, Rules } from './types'
export const groups = ['전체', '포커', '카지노', '파티', '오리지널'] as const
type Definition = {
  name: string
  group: number
  min: number
  max: number
  description: string
  hue: number
  cards: [number, number]
  rules: (keyof Rules)[]
}
export const catalog: Record<PluginId, Definition> = {
  indian: {
    name: '인디언 포커',
    group: 1,
    min: 2,
    max: 2,
    description: '상대의 패만 보이는 심리전',
    hue: 163,
    cards: [0, 7],
    rules: ['stack'],
  },
  blackjack: {
    name: '블랙잭',
    group: 2,
    min: 2,
    max: 6,
    description: '21에 가까울수록 유리한 승부',
    hue: 267,
    cards: [13, 1],
    rules: ['stack'],
  },
  holdem: {
    name: '텍사스 홀덤',
    group: 1,
    min: 2,
    max: 6,
    description: '공용 카드 다섯 장과 리버의 반전',
    hue: 354,
    cards: [1, 1],
    rules: ['stack', 'stake'],
  },
  seven: {
    name: '세븐 포커',
    group: 1,
    min: 2,
    max: 5,
    description: '일곱 장 중 최고의 다섯 장',
    hue: 218,
    cards: [7, 7],
    rules: ['stack', 'stake'],
  },
  badugi: {
    name: '바둑이',
    group: 1,
    min: 2,
    max: 5,
    description: '낮은 숫자와 서로 다른 무늬',
    hue: 37,
    cards: [4, 1],
    rules: ['stack', 'stake'],
  },
  onecard: {
    name: '원카드',
    group: 3,
    min: 2,
    max: 6,
    description: '공격을 막고 손패를 먼저 비우세요',
    hue: 321,
    cards: [2, 2],
    rules: [],
  },
  survival: {
    name: '포커 서바이벌',
    group: 4,
    min: 2,
    max: 8,
    description: '교환을 마치고 끝까지 살아남기',
    hue: 136,
    cards: [12, 13],
    rules: ['lives', 'seconds'],
  },
  bluff: {
    name: '뻥카드',
    group: 3,
    min: 3,
    max: 6,
    description: '거짓 선언을 꿰뚫어 보는 승부',
    hue: 14,
    cards: [0, 11],
    rules: ['seconds'],
  },
  bomb: {
    name: '폭탄 카드',
    group: 3,
    min: 2,
    max: 6,
    description: '조커가 터지기 전에 넘기세요',
    hue: 285,
    cards: [0, 0],
    rules: ['stack', 'stake', 'lives'],
  },
  highlow: {
    name: '하이로우 배틀',
    group: 2,
    min: 2,
    max: 6,
    description: '다음 카드가 높을까, 낮을까?',
    hue: 188,
    cards: [3, 10],
    rules: [],
  },
  baccarat: {
    name: '바카라',
    group: 2,
    min: 2,
    max: 6,
    description: '9에 가까운 쪽에 칩을 거세요',
    hue: 344,
    cards: [9, 8],
    rules: ['stack', 'stake'],
  },
  duel: {
    name: '포커 듀얼',
    group: 4,
    min: 2,
    max: 2,
    description: '열 장을 두 족보로 나누는 결투',
    hue: 228,
    cards: [11, 12],
    rules: [],
  },
  auction: {
    name: '카드 경매왕',
    group: 4,
    min: 2,
    max: 6,
    description: '비공개 입찰로 족보를 완성하세요',
    hue: 40,
    cards: [1, 13],
    rules: ['stack'],
  },
  bigtwo: {
    name: '빅투',
    group: 3,
    min: 2,
    max: 4,
    description: '가장 강한 숫자는 2',
    hue: 177,
    cards: [2, 1],
    rules: [],
  },
  speed: {
    name: '스피드',
    group: 3,
    min: 2,
    max: 2,
    description: '한발 먼저 카드를 내는 순발력 대결',
    hue: 8,
    cards: [5, 6],
    rules: [],
  },
}
export const ids = Object.keys(catalog) as PluginId[]
export const isGameId = (id: unknown): id is PluginId =>
  typeof id === 'string' && Object.hasOwn(catalog, id)
export const ruleOptions: Record<keyof Rules, { name: string; values: number[] }> = {
  stack: { name: '시작 칩', values: [500, 1000, 2000] },
  stake: { name: '기본 베팅', values: [10, 25, 50] },
  lives: { name: '시작 생명', values: [2, 3, 5] },
  seconds: { name: '제한 시간 (초)', values: [10, 20, 30] },
}
export const isRules = (value: unknown): value is Rules =>
  !!value &&
  typeof value === 'object' &&
  Object.entries(ruleOptions).every(([key, o]) =>
    o.values.includes((value as Rules)[key as keyof Rules]),
  )
