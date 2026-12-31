export interface Round {
  round: number
  net: number
  balance: number
  detail: string
  final: boolean
}
export interface Stats {
  count: number
  wins: number
  losses: number
  best: number
  recoveries: number
  inDanger: boolean
  recent: Round[]
}
export function emptyStats(): Stats {
  return { count: 0, wins: 0, losses: 0, best: 0, recoveries: 0, inDanger: false, recent: [] }
}
export function accumulate(stats: Stats, result: Round): Stats {
  if (stats.recent[0]?.round === result.round) return stats
  const recovered = stats.inDanger && result.balance >= 1000
  return {
    count: stats.count + 1,
    wins: stats.wins + Number(result.net > 0),
    losses: stats.losses + Number(result.net < 0),
    best: Math.max(stats.best, result.net),
    recoveries: stats.recoveries + Number(recovered),
    inDanger: result.balance <= 200 || (stats.inDanger && !recovered),
    recent: [result, ...stats.recent].slice(0, 30),
  }
}

export function restoreStats(key: string | null): Stats {
  try {
    const s = key && JSON.parse(sessionStorage.getItem(key) ?? 'null')
    if (
      s &&
      [s.count, s.wins, s.losses, s.best, s.recoveries].every(Number.isSafeInteger) &&
      Array.isArray(s.recent) &&
      s.recent.length <= 30 &&
      s.recent.every(
        (r: Round) =>
          r && typeof r.detail === 'string' && [r.net, r.round, r.balance].every(Number.isSafeInteger),
      )
    )
      return s
  } catch {
    /* no stored score */
  }
  return emptyStats()
}
