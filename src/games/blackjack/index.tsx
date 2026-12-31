import { useEffect, useRef, useState } from 'react'
import type { PlayProps } from '../../app/routes'
import { audio } from '../../audio'
import { useMatch } from '../../match/Match'
import { Dialog } from '../../ui/Dialog'
import { Waiting } from '../../ui/Rooms'
import { act, dealerStep, isOver, newGame, nextRound, score, type Action, type Game } from './engine'
import { onlineBlackjack, type BlackjackRoom, type BlackjackView } from './room'
import { BlackjackHelp, BlackjackTable } from './ui'

function playSound(game: Game, prior: Game | null, seat: number) {
  if (prior === game || !prior) return
  if (game.phase === 'result') {
    const net = game.players[seat].net
    audio.play('flip')
    return window.setTimeout(() => audio.play(net > 0 ? 'win' : net < 0 ? 'lose' : 'tie'), 420)
  }
  const wagered = game.players[seat].stack < prior.players[seat].stack && game.round === prior.round
  if (wagered) audio.play(game.players[seat].stack === 0 ? 'allin' : 'chips')
  if (game.round !== prior.round || game.phase === 'betting') return
  else if (prior.phase === 'betting') audio.play('deal')
  else if (game.dealer.length !== prior.dealer.length) audio.play('flip')
  else if (prior.players.some((p, i) => game.players[i].stack < p.stack)) audio.play('deal')
  else if (game.turn !== prior.turn) audio.play('check')
  else audio.play('deal')
}

export default function Blackjack({ entry, profile, exit, edit, help, close }: PlayProps) {
  const [local, setLocal] = useState(() => newGame())
  const [remote, update] = useState<BlackjackView>()
  const session = useRef<BlackjackRoom | null>(null)
  const [bubble, setBubble] = useState<{ seat: number; text: string }>()
  const [locked, lock] = useState(false)
  const prior = useRef<Game | null>(null)
  function reaction(seat: number, text: string) {
    setBubble({ seat, text })
    audio.play('reaction')
  }
  useEffect(() => {
    if (!bubble) return
    const timer = setTimeout(() => setBubble(undefined), 2000)
    return () => clearTimeout(timer)
  }, [bubble])
  useEffect(() => {
    if (!entry) return
    const room = onlineBlackjack({ ...entry, onChange: update, onEmote: reaction })
    session.current = room
    return () => room.leave()
  }, [entry])
  useEffect(() => session.current?.setProfile(profile), [profile])
  useEffect(() => {
    if (entry || local.phase !== 'dealer') return
    const timer = setTimeout(() => setLocal(dealerStep(local)), 850)
    return () => clearTimeout(timer)
  }, [entry, local])
  const game = entry ? remote?.game : local
  const seat = remote?.seat ?? 0
  const profiles = remote?.profiles ?? [profile]
  const player = game?.players[seat]
  const final = !!game && isOver(game)
  const pending = !!remote?.pending
  const finished = game?.phase === 'result'
  useEffect(() => {
    if (!game || seat < 0) return
    const sound = playSound(game, prior.current, seat)
    prior.current = game
    return () => clearTimeout(sound)
  }, [game, seat])
  useEffect(() => {
    if (!finished) {
      lock(false)
      return
    }
    lock(true)
    const timer = setTimeout(() => lock(false), entry ? 1600 : 600)
    return () => clearTimeout(timer)
  }, [entry, finished])
  function emote(text: string) {
    reaction(seat, text)
    session.current?.emote(text)
  }
  function move(action: Action) {
    if (!game || pending) return
    if (entry) session.current?.act(action)
    else setLocal(act(game, 0, action))
  }
  function next() {
    if (!game || locked) return
    if (entry) session.current?.next()
    else setLocal(nextRound(game))
  }
  const match = useMatch({
    storageKey: entry ? 'match.bj.' + entry.code : null,
    round: game?.round ?? 0,
    seat,
    ready: remote?.rematch ?? [],
    pending: pending || locked,
    players:
      game?.players.map((p, i) => ({
        name: profiles[i]?.name ?? '플레이어' + (i + 1),
        balance: p.stack,
      })) ?? [],
    result:
      finished && player
        ? {
            round: game.round,
            balance: player.stack,
            net: player.net,
            final,
            detail:
              player.hands.map((h) => score(h.cards)).join(' + ') + ' / 딜러 ' + score(game.dealer),
          }
        : null,
    danger: !!player && player.stack <= 200,
    lastChance: !!player && player.stack === 0 && game?.phase === 'dealer',
    exit,
    next,
    emote,
  })
  if (entry && remote && remote.status !== 'playing')
    return (
      <Waiting view={remote} code={entry.code} exit={exit} start={() => session.current?.start()} />
    )
  if (!game || !player) return null
  return (
    <>
      <BlackjackTable
        game={game}
        seat={seat}
        profiles={profiles}
        disabled={pending || locked}
        act={move}
        next={match.advance}
        open={match.open}
        edit={edit}
        bubble={bubble}
      />
      {match.overlay}
      {help && (
        <Dialog title="블랙잭 규칙" close={close}>
          <BlackjackHelp />
        </Dialog>
      )}
    </>
  )
}
