import { useEffect, useRef, useState } from 'react'
import { audio } from '../audio'
import { isAllIn, type Game, type Seat } from '../game'
import { onlineRoom, type Room, type RoomView } from '../relay'
import { practice } from './practice'
import type { Profile } from '../profile'

import type { Entry } from './routes'

function cue(game: Game, seat: Seat) {
  if (game.phase === 'result') {
    audio.play('flip')
    return window.setTimeout(
      () => audio.play(game.winner === null ? 'tie' : game.winner === seat ? 'win' : 'lose'),
      420,
    )
  }
  if (!game.last) audio.play('deal')
  else {
    const { action, seat: actor } = game.last
    const sound = action.type === 'raise' || action.type === 'call' ? 'chips' : action.type
    audio.play(isAllIn(game) ? 'allin' : sound, actor === seat ? -0.42 : 0.42)
  }
  if (game.phase === 'reveal' && game.folded === null) audio.play('heartbeat')
}

export function useTable(profile: Profile, entry: Entry | null) {
  const [view, setView] = useState<RoomView>()
  const [bubble, setBubble] = useState<{ text: string; mine: boolean }>()
  const room = useRef<Room | null>(null)
  const bubbleTimer = useRef<number>(0)
  function reaction(text: string, mine = false) {
    audio.play('reaction', mine ? -0.5 : 0.5)
    setBubble({ text, mine })
    clearTimeout(bubbleTimer.current)
    bubbleTimer.current = window.setTimeout(() => setBubble(undefined), 2000)
  }

  useEffect(() => {
    let previous: Game | null = null
    let payoutTimer: number | undefined
    let delay: number | undefined
    let revealAt = 0
    function onChange(update: RoomView) {
      clearTimeout(delay)
      const { game, seat } = update
      if (game?.phase === 'result' && Date.now() < revealAt && update.status === 'playing') {
        delay = window.setTimeout(() => onChange(update), revealAt - Date.now())
        return
      }
      setView(update)
      if (!game || game === previous) return
      if (JSON.stringify(game) === JSON.stringify(previous)) return
      if (game.phase === 'reveal')
        revealAt = Date.now() + (game.stacks.includes(0) && game.folded === null ? 1480 : 740)
      clearTimeout(payoutTimer)
      payoutTimer = cue(game, seat)
      previous = game
    }
    room.current = entry ? onlineRoom({ ...entry, onChange, onEmote: reaction }) : practice(onChange)
    return () => {
      room.current?.leave()
      clearTimeout(delay)
      clearTimeout(payoutTimer)
      clearTimeout(bubbleTimer.current)
    }
  }, [entry])

  // Keep the current seat, hand and socket when the player edits their profile.
  useEffect(() => {
    room.current?.setProfile?.(profile)
  }, [entry, profile])

  function emote(text: string) {
    room.current?.emote(text)
    reaction(text, true)
  }
  return { room, view, emote, bubble }
}
