import type { AnyPlugin, PluginId } from './types'
const modules: Record<string, () => Promise<{ plugins: AnyPlugin[] }>> = {
  poker: () => import('../games/poker'),
  party: () => import('../games/party'),
  originals: () => import('../games/originals'),
  strategy: () => import('../games/strategy'),
  classics: () => import('./classics'),
}
export async function loadGame(id: PluginId) {
  const group = ['holdem', 'seven', 'badugi'].includes(id)
    ? 'poker'
    : ['onecard', 'bluff', 'bomb', 'speed', 'bigtwo'].includes(id)
      ? 'party'
      : ['indian', 'blackjack'].includes(id)
        ? 'classics'
        : ['vault', 'collapse', 'kingmaker', 'predator', 'market', 'bridge'].includes(id)
          ? 'strategy'
          : 'originals'
  const plugin = (await modules[group]()).plugins.find((game) => game.id === id)
  if (!plugin) throw new Error('게임을 불러올 수 없습니다.')
  return plugin
}
