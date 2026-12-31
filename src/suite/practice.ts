import { newId } from '../relay/codes'
import type { Profile } from '../profile'
import { fresh, Host, type Listeners, type Desk } from './desk'
import type { AnyPlugin, Rules } from './types'
const bots: Profile[] = [
  { name: '미스터 캣', avatar: 'cat' },
  { name: '루비', avatar: 'rabbit' },
  { name: '팬더킴', avatar: 'panda' },
  { name: '레드폭스', avatar: 'fox' },
  { name: '개굴왕', avatar: 'frog' },
  { name: '멍쨩', avatar: 'shiba' },
  { name: '모모', avatar: 'cat' },
]
export function practice(
  plugin: AnyPlugin,
  profile: Profile,
  count: number,
  rules: Rules,
  events: Listeners,
): Desk {
  const desk = new Host(
    fresh(
      plugin.id,
      [profile, ...bots.slice(0, count - 1)].map((profile) => ({ id: newId(), profile })),
    ),
    plugin,
  )
  const me = desk.data.members[0].id
  function publish() {
    desk.data.rev++
    events.publish(desk.frame(0))
  }
  function safe(move: () => boolean) {
    try {
      if (move()) publish()
      else events.alert('지금은 선택할 수 없는 행동입니다.')
    } catch (error) {
      events.alert(error instanceof Error ? error.message : '다시 선택하세요.')
    }
  }
  desk.start(rules, true)
  publish()
  let botAt = Date.now() + 1000
  const floorGame = ['market', 'collapse', 'kingmaker'].includes(plugin.id)
  const sequential =
    floorGame ||
    [
      'indian',
      'blackjack',
      'holdem',
      'seven',
      'badugi',
      'onecard',
      'bigtwo',
      'bomb',
      'bridge',
    ].includes(plugin.id)
  function scheduleBot() {
    // Keep timed decisions and simultaneous games at their original pace.
    const wait = floorGame
      ? 1550
      : sequential
        ? 1120
        : plugin.id === 'speed'
          ? 800
          : 550 + Math.random() * 600
    botAt = Date.now() + wait
  }
  if (sequential) scheduleBot()
  let pointer = 1
  const timer = setInterval(() => {
    if (desk.info?.result) return
    try {
      if (desk.tick(Date.now())) {
        publish()
        return
      }
      if (count < 2 || Date.now() < botAt) return
      for (let n = 1; n < count; n++) {
        const i = pointer
        pointer = (pointer % (count - 1)) + 1
        const action = plugin.bot(desk.data.state, i)
        if (action == null) continue
        if (desk.command(desk.data.members[i].id, { kind: 'move', action })) {
          scheduleBot()
          publish()
          break
        }
      }
    } catch {
      clearInterval(timer)
      events.error('연습 상대의 진행을 복구할 수 없습니다.')
    }
  }, 220)
  return {
    command(cmd) {
      if (cmd.kind === 'next' && desk.info?.result?.final) {
        desk.start(rules, true)
        if (sequential) scheduleBot()
        publish()
      } else
        safe(() => {
          const changed = desk.command(me, cmd)
          if (changed && sequential) scheduleBot()
          return changed
        })
    },
    start() {
      desk.start(rules, true)
      if (sequential) scheduleBot()
      publish()
    },
    change() {},
    profile(next) {
      desk.data.members[0].profile = next
      publish()
    },
    emote(text) {
      events.reaction(0, text)
    },
    leave() {
      clearInterval(timer)
    },
  }
}
