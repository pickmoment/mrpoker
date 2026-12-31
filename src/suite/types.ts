import type { ComponentType } from 'react'
import type { Profile } from '../profile'

export interface Rules {
  stack: number // 500 | 1000 | 2000
  stake: number // 10 | 25 | 50
  lives: number // 2 | 3 | 5
  seconds: number // 10 | 20 | 30
  bridge: number // 0 간편, 1 정통
}
export const defaults: Rules = { stack: 1000, stake: 50, lives: 3, seconds: 10, bridge: 0 }
export type PluginId =
  | 'indian'
  | 'blackjack'
  | 'holdem'
  | 'seven'
  | 'badugi'
  | 'onecard'
  | 'bluff'
  | 'bomb'
  | 'bigtwo'
  | 'speed'
  | 'survival'
  | 'duel'
  | 'auction'
  | 'highlow'
  | 'baccarat'
  | 'vault'
  | 'collapse'
  | 'kingmaker'
  | 'predator'
  | 'market'
  | 'bridge'
export interface GameProps<V, A> {
  view: V
  seat: number // -1 for spectator
  profiles: Profile[]
  disabled: boolean
  send: (action: A) => void
  tools?: {
    online?: boolean
    next: () => void
    summary: () => void
    edit: () => void
    open: (panel: 'history' | 'emote') => void
    bubble?: { seat: number; text: string }
  }
}
export interface RoundInfo {
  round: number // >=1
  label: string // Korean stage/event for replay
  result?: { winners: number[]; scores: number[]; final: boolean; detail: string; revealMs?: number } // Optional delay before celebrating a round with a staged reveal.
}
export interface Plugin<S, V, A> {
  id: PluginId
  min: number
  max: number
  computers?: Profile[]
  create: (count: number, rules: Rules, practice?: boolean) => S
  project: (state: S, seat: number) => V // seat -1 public; JSON-safe
  move: (state: S, seat: number, action: A) => S // validate untrusted; throw OR return same state to reject
  bot: (state: S, seat: number) => A | null // return null if no action, including out of turn
  info: (state: S) => RoundInfo
  next: (state: S) => S // only when result&&!final; shell handles final by create
  tick?: (state: S, now: number) => S // host polls every ~250ms, return SAME reference when unchanged; use Date.now() in create/move
  Screen: ComponentType<GameProps<V, A>>
  Help: ComponentType
  ResultDetails?: ComponentType<{ view: V }>
}
export type AnyPlugin = Plugin<any, any, any>
