import type { AnyPlugin, Plugin } from '../../suite/types'
import type { State, View, Action, Mode } from './model'
import { create, move, project, bot, info, next, tick } from './engine'
import { Screen } from './Screen'
import { Help } from './Help'

function plugin(id: Mode): Plugin<State, View, Action> {
  return {
    id,
    min: 2,
    max: id === 'holdem' ? 6 : 5,
    create: (count, rules) => create(id, count, rules),
    move,
    project,
    bot,
    info,
    next,
    tick,
    Screen,
    Help: Help[id],
  }
}
export const plugins: AnyPlugin[] = [plugin('holdem'), plugin('seven'), plugin('badugi')]
