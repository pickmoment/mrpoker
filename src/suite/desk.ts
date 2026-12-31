import type { Profile } from '../profile'
import { newId } from '../relay/codes'
import { defaults, type AnyPlugin, type PluginId, type RoundInfo, type Rules } from './types'

export interface Frame {
  game: PluginId
  rules: Rules
  players: Profile[]
  humans?: number
  watching: number
  seat: number
  ready: number[]
  match: string
  rev: number
  step: number
  info: RoundInfo | null
  view: unknown
  pause: string
}
export type Command =
  { kind: 'move'; action: unknown } | { kind: 'next' } | { kind: 'role'; watch: boolean }
export interface Desk {
  command(cmd: Command): void
  configure?(rules: Rules): void
  start(rules: Rules): void
  change(id: PluginId): void
  profile(value: Profile): void
  emote(text: string): void
  leave(): void
}
export interface Listeners {
  publish: (frame: Frame) => void
  alert: (text: string) => void
  error: (text: string) => void
  reaction: (seat: number, text: string) => void
}
export type Loader = (id: PluginId) => Promise<AnyPlugin>
export type Member = { id: string; profile: Profile }
export interface DeskState {
  id: PluginId
  rules: Rules
  members: Member[]
  watch: Member[]
  state: unknown
  match: string
  rev: number
  step: number
  votes: number[]
}
export function fresh(id: PluginId, members: Member[]): DeskState {
  return {
    id,
    members,
    watch: [],
    state: null,
    match: newId(),
    rev: 0,
    step: 0,
    rules: { ...defaults },
    votes: [],
  }
}
export class Host {
  constructor(
    public data: DeskState,
    public plugin: AnyPlugin,
  ) {}
  get active() {
    return this.data.state !== null
  }
  get info() {
    return this.active ? this.plugin.info(this.data.state) : null
  }
  seat(id: string) {
    return this.data.members.findIndex((p) => p.id === id)
  }
  frame(seat: number, pause = ''): Frame {
    const d = this.data
    const players = d.members.map((m) => m.profile)
    const computers = this.active
      ? this.plugin.computers?.slice(0, this.plugin.max - players.length)
      : undefined
    return {
      game: d.id,
      seat,
      players: computers ? [...players, ...computers] : players,
      ...(computers?.length ? { humans: players.length } : {}),
      watching: d.watch.length,
      rules: d.rules,
      ready: d.votes,
      match: d.match,
      rev: d.rev,
      step: d.step,
      pause,
      info: this.info,
      view: this.active ? this.plugin.project(d.state, seat) : null,
    }
  }
  start(rules: Rules, practice = false) {
    const count = this.data.members.length
    if (count < this.plugin.min || count > this.plugin.max) throw Error('참가 인원을 확인하세요.')
    const state = this.plugin.create(count, rules, practice)
    this.data = { ...this.data, rules, match: newId(), votes: [], step: 0, state }
  }
  switch(plugin: AnyPlugin) {
    const d = this.data
    if (d.members.length > plugin.max) throw Error('일부 참가자가 관전으로 전환해야 합니다.')
    this.data = { ...fresh(plugin.id, d.members), rev: d.rev, watch: d.watch }
    this.plugin = plugin
  }
  join(member: Member, watch: boolean) {
    const d = this.data
    const previous = [...d.members, ...d.watch].find((m) => m.id === member.id)
    if (previous) {
      const changed =
        previous.profile.name !== member.profile.name ||
        previous.profile.avatar !== member.profile.avatar
      previous.profile = member.profile
      return changed
    }
    if (this.active || watch || d.members.length >= this.plugin.max) d.watch.push(member)
    else d.members.push(member)
    return true
  }
  remove(id: string) {
    const d = this.data
    if (this.seat(id) >= 0 && this.active) {
      d.state = null
      d.votes = []
      d.match = newId()
    }
    d.members = d.members.filter((m) => m.id !== id)
    d.watch = d.watch.filter((m) => m.id !== id)
  }
  update(state: unknown) {
    if (!state || state === this.data.state) return false
    this.data.state = state
    this.data.step++
    return true
  }
  command(id: string, cmd: Command) {
    const seat = this.seat(id),
      d = this.data
    if (cmd.kind === 'role' && !this.active && seat !== 0) {
      const p = [...d.members, ...d.watch].find((m) => m.id === id)
      if (!p || (!cmd.watch && seat < 0 && d.members.length >= this.plugin.max)) return false
      this.remove(id)
      this.join(p, cmd.watch)
      return true
    }
    if (seat < 0 || !this.active) return false
    const result = this.info?.result
    if (cmd.kind === 'next' && result) {
      if (!result.final) return this.update(this.plugin.next(d.state))
      if (d.votes.includes(seat)) return false
      d.votes = [...d.votes, seat]
      if (d.votes.length === d.members.length) this.start(d.rules)
      return true
    }
    if (result || cmd.kind !== 'move') return false
    return this.update(this.plugin.move(d.state, seat, cmd.action))
  }
  tick(now: number) {
    return this.active && !this.info?.result && this.plugin.tick
      ? this.update(this.plugin.tick(this.data.state, now))
      : false
  }
}
