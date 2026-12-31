import { drawCard, isCard } from '../game'
import type { Card, Seat } from '../game'
import { PROGRAM_ID, isId, isObject } from './transport'

import { newId } from './codes'
export { createRoomCode, isRoomCode, newId } from './codes'
export type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

// Keep the opponent's rank on this device through reloads and radio dropouts.
// This id identifies a seat across reconnects, never authenticates it.
export function localSeat(code: string, seat: Seat, storage?: Store) {
  const key = ['mrpoker', PROGRAM_ID, code, seat].join(':')
  let id = newId()
  let deal = ''
  let rank: Card | null = null
  try {
    storage ??= window.sessionStorage
    const saved: unknown = JSON.parse(storage.getItem(key) ?? 'null')
    if (isObject(saved) && isId(saved.id)) {
      id = saved.id
      if (isId(saved.deal) && isCard(saved.rank)) {
        deal = saved.deal
        rank = saved.rank
      }
    }
  } catch {
    /* In-memory fallback when storage is disabled. */
  }

  function save() {
    try {
      storage?.setItem(key, JSON.stringify({ id, deal, rank }))
    } catch {
      /* memory only */
    }
  }
  save()
  return {
    id,
    rankFor(handId: string) {
      if (deal !== handId || rank === null) {
        deal = handId
        rank = drawCard()
        save()
      }
      return rank
    },
    clear() {
      try {
        storage?.removeItem(key)
      } catch {
        /* memory only */
      }
    },
  }
}
