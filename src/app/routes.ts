import { createRoomCode, isRoomCode } from '../relay/codes'
import type { Profile } from '../profile'
import { catalog, ids, isGameId, isRules } from '../suite/catalog'
import type { PluginId, Rules } from '../suite/types'
export type GameId = PluginId
export const games = Object.fromEntries(ids.map((id) => [id, catalog[id].name])) as Record<
  GameId,
  string
>
export type Entry = { code: string; host: boolean; watch?: boolean }
export type PracticeConfig = { count: number; rules: Rules }
export type Route = { game: GameId; entry: Entry | null; config?: PracticeConfig }
export interface PlayProps {
  entry: Entry | null
  profile: Profile
  edit: () => void
  exit: () => void
  help: boolean
  close: () => void
}
export function readRoute(hash = location.hash, state = history.state): Route | null {
  const params = new URLSearchParams(hash.slice(1))
  const code = params.get('room'),
    game = params.get('game')
  if (code && isRoomCode(code)) {
    const modern = code.startsWith('X'),
      host = state?.hostCode === code
    return {
      game: modern && isGameId(game) ? game : game === 'blackjack' ? 'blackjack' : 'indian',
      entry: { code, host, ...(modern && !host && params.get('watch') === '1' ? { watch: true } : {}) },
    }
  }
  if (!isGameId(game)) return null
  const c = state?.practice
  if (
    c?.game === game &&
    Number.isInteger(c.count) &&
    c.count >= (game === 'blackjack' ? 1 : catalog[game].min) &&
    c.count <= catalog[game].max &&
    isRules(c.rules)
  ) {
    return { game, entry: null, config: { count: c.count, rules: c.rules } }
  }
  return { game, entry: null }
}
export function newCode() {
  return 'X' + createRoomCode().slice(1)
}
export function routeHash({ game, entry }: Route) {
  return '#game=' + game + (entry ? '&room=' + entry.code + (entry.watch ? '&watch=1' : '') : '')
}
