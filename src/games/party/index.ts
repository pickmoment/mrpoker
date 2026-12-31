import type { Plugin } from '../../suite/types'
import { engines } from './engine'
import { PartyScreen } from './PartyScreen'
import { helpFor } from './Help'
import type { State, View, Action } from './model'

export const plugins: Plugin<State, View, Action>[] = engines.map((engine) => ({
  ...engine,
  Screen: PartyScreen,
  Help: helpFor(engine.id as State['id']),
}))
