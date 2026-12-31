import { Table } from '../table/Table'
import { Actions } from '../table/Actions'
import { Rules } from '../games/indian/Rules'
import { BlackjackHelp, BlackjackTable } from '../games/blackjack/ui'
import type { Action as IndianAction } from '../game'
import type { Action as BlackjackAction, Game as BlackjackGame } from '../games/blackjack/engine'
import type { AnyPlugin, GameProps } from './types'
import { indianEngine, blackjackEngine, type IndianView } from './classicEngines'

function noop() {}

function Indian({ view, seat, profiles, disabled, send, tools }: GameProps<IndianView, IndianAction>) {
  const watching = seat !== 0 && seat !== 1
  const focus = seat === 1 ? 1 : 0
  const { game, opponentCard } = view
  const bubble = tools?.bubble
  return (
    <div className="classic-stage">
      <Table
        {...{ game, opponentCard, watching }}
        seat={focus}
        profile={profiles[focus]}
        opponent={profiles[1 - focus]}
        online={tools?.online ?? true}
        edit={tools?.edit ?? noop}
        bubble={bubble ? { mine: bubble.seat === focus, text: bubble.text } : undefined}
      />
      {watching ? (
        <footer>
          <div className="controls">관전 중 · 승부가 끝나면 카드가 공개됩니다</div>
        </footer>
      ) : (
        <Actions
          {...{ game, disabled }}
          seat={focus}
          act={send}
          next={tools?.next ?? noop}
          open={tools?.open ?? noop}
        />
      )}
    </div>
  )
}

function Blackjack({
  view,
  seat,
  profiles,
  disabled,
  send,
  tools,
}: GameProps<BlackjackGame, BlackjackAction>) {
  const watching = seat < 0
  return (
    <div className="classic-stage">
      <BlackjackTable
        game={view}
        seat={watching ? 0 : seat}
        profiles={profiles}
        watching={watching}
        disabled={watching || disabled}
        act={send}
        next={tools?.next ?? noop}
        open={tools?.open ?? noop}
        edit={tools?.edit ?? noop}
        bubble={tools?.bubble}
      />
    </div>
  )
}

export const plugins: AnyPlugin[] = [
  { ...indianEngine, Screen: Indian, Help: Rules },
  { ...blackjackEngine, Screen: Blackjack, Help: BlackjackHelp },
]
