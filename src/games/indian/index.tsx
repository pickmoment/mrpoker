import { useTable } from '../../app/useTable'
import type { PlayProps } from '../../app/routes'
import { Table } from '../../table/Table'
import { Actions } from '../../table/Actions'
import { useMatch } from '../../match/Match'
import { Dialog } from '../../ui/Dialog'
import { Waiting } from '../../ui/Rooms'
import { INITIAL_STACK } from '../../game'
import { Rules } from './Rules'

export default function Indian({ profile, entry, edit, exit, help, close }: PlayProps) {
  const { room, view, emote, bubble } = useTable(profile, entry)
  const game = view?.game
  const seat = view?.seat ?? 0
  const balance = game?.stacks[seat] ?? INITIAL_STACK
  const final = !!game?.stacks.includes(0)
  const net = game?.winner == null ? 0 : game.winner === seat ? game.bets[1 - seat] : -game.bets[seat]
  const result =
    game?.phase === 'result'
      ? {
          round: game.hand,
          net,
          balance,
          final,
          detail:
            game.cards?.[seat] +
            ' / ' +
            game.cards?.[1 - seat] +
            (game.folded !== null ? ' · 폴드' : ''),
        }
      : null
  const match = useMatch({
    storageKey: entry ? 'match.indian.' + entry.code : null,
    round: game?.hand ?? 0,
    result,
    seat,
    ready: view?.rematch ?? [],
    players:
      game?.stacks.map((balance, i) => ({
        balance,
        name:
          i === seat ? profile.name : (view?.opponentProfile?.name ?? (entry ? '친구' : '미스터 캣')),
      })) ?? [],
    pending: !!view?.pending,
    danger: balance <= 200,
    lastChance: game?.phase === 'reveal' && final && game.folded === null,
    emote,
    next: () => room.current?.next(),
    exit,
  })
  if (entry && view && view.status !== 'playing')
    return <Waiting view={view} code={entry.code} exit={exit} />
  if (!view || !game || !view.opponentCard) return null
  return (
    <>
      <Table
        seat={seat}
        game={game}
        opponentCard={view.opponentCard}
        online={!!entry}
        profile={profile}
        opponent={view.opponentProfile}
        edit={edit}
        bubble={bubble}
      />
      <Actions
        game={game}
        seat={seat}
        disabled={view.pending}
        act={(action) => room.current?.act(action)}
        next={match.advance}
        open={match.open}
      />
      {match.overlay}
      {help && (
        <Dialog title="인디언 포커 규칙" close={close}>
          <Rules />
        </Dialog>
      )}
    </>
  )
}
