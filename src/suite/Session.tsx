import { Component, useState, useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { History, Smile, Users, LayoutGrid, List, ChevronDown } from 'lucide-react'
import { routeHash, type PlayProps, type PracticeConfig } from '../app/routes'
import { audio } from '../audio'
import { Dialog } from '../ui/Dialog'
import { portraits } from '../profile/images'
import { catalog, ruleOptions, ruleLabel } from './catalog'
import type { Desk, Listeners } from './desk'
import { recordActivity, type Activity } from './activity'
import { loadGame } from './load'
import { online } from './network'
import { practice } from './practice'
import { defaults, type AnyPlugin, type PluginId } from './types'
import { Invite, practiceCount, Waiting } from './Setup'
import Records from './Records'
import { Outcome } from './Outcome'
import '../match/match.css'

type Props = PlayProps & {
  game: PluginId
  config?: PracticeConfig
  onGame: (id: PluginId) => void
  toolbar: HTMLElement | null
}
type Panel = 'emote' | 'history' | 'invite' | 'return' | 'summary' | 'activity'
export class Guard extends Component<{ children: ReactNode; exit: () => void }, { broken: boolean }> {
  state = { broken: false }
  static getDerivedStateFromError() {
    return { broken: true }
  }
  render() {
    return this.state.broken ? (
      <Dialog title="게임 화면을 표시할 수 없습니다">
        <button className="primary" onClick={this.props.exit}>
          돌아가기
        </button>
      </Dialog>
    ) : (
      this.props.children
    )
  }
}
export default function Session(props: Props) {
  return (
    <Guard exit={props.exit}>
      <Room {...props} />
    </Guard>
  )
}
const phrases = {
  shiba: '멍멍! 한 판 더!',
  cat: '다 보인다냥',
  fox: '내 꾀에 넘어왔군!',
  panda: '대나무 걸고 승부!',
  rabbit: '두근두근 깡총!',
  frog: '개굴! 대박!',
}
// Keep quick consecutive public actions readable without delaying the table or its controls.
function LiveLine({
  activity,
  render,
}: {
  activity: Activity
  render: (event: Activity['events'][number]) => ReactNode
}) {
  const { frame, action, events } = activity
  const [queue, setQueue] = useState<{ event: NonNullable<Activity['action']>; step: number }[]>([])
  const timed = frame.game === 'speed' || frame.game === 'bluff'
  useLayoutEffect(() => {
    if (!action || timed || document.hidden) return
    setQueue((items) => {
      if (items.at(-1)?.step === frame.step) return items
      // If a burst arrives, finish the current line and keep the most recent moves.
      const pending = items.length >= 4 ? [items[0], ...items.slice(-2)] : items
      return [...pending, { event: action, step: frame.step }]
    })
  }, [action, timed, frame.step])
  const current = queue[0]
  useEffect(() => {
    if (!current) return
    const id = window.setTimeout(() => setQueue((items) => items.slice(1)), 1050)
    return () => window.clearTimeout(id)
  }, [current])
  const event = current?.event ?? events[0]
  if (!event) return null
  return (
    <span
      className="suite-event"
      data-actor={event.seat !== undefined}
      key={current?.step ?? frame.step}
    >
      {render(event)}
      {queue.length > 1 && <small>+{queue.length - 1}</small>}
    </span>
  )
}
function Room({ game, entry, profile, config, edit, exit, onGame, help, close, toolbar }: Props) {
  const desk = useRef<Desk | null>(null)
  const [activity, update] = useState<Activity>()
  const frame = activity?.frame
  const [plugin, select] = useState<AnyPlugin>()
  const [error, fail] = useState('')
  const [notice, notify] = useState('')
  const [bubble, react] = useState<{ seat: number; text: string }>()
  const [panel, open] = useState<Panel | null>(null)
  const [connected, ready] = useState(false)
  const dismiss = () => open(null)
  const id = frame?.game ?? game
  const active = frame?.info
  const result = active?.result
  const host = entry?.host
  const observer = (frame?.seat ?? 0) < 0
  const classic = id === 'indian' || id === 'blackjack'
  const seatBubble = classic && !observer && bubble && bubble.text.length <= 4 ? bubble : undefined
  useEffect(() => {
    if (entry && frame)
      history.replaceState(
        history.state,
        '',
        routeHash({ game: id, entry: { ...entry, watch: observer } }),
      )
  }, [entry, id, observer, !!frame])
  useEffect(() => {
    let stopped = false
    const events: Listeners = {
      publish: (f) => {
        if (!stopped) update((prev) => recordActivity(prev, f))
      },
      error: fail,
      alert: notify,
      reaction: (seat, text) => {
        audio.play('reaction')
        react({ seat, text })
      },
    }
    async function start() {
      const api = entry
        ? await online({ ...entry, game, profile, load: loadGame, ...events })
        : practice(
            await loadGame(game),
            profile,
            config?.count ?? practiceCount(game),
            config?.rules ?? defaults,
            events,
          )
      if (stopped) return api.leave()
      desk.current = api
      ready(true)
    }
    start().catch((e) => fail(e instanceof Error ? e.message : '테이블을 열지 못했습니다.'))
    return () => {
      stopped = true
      desk.current?.leave()
    }
  }, [])
  useEffect(() => {
    if (connected) desk.current?.profile(profile)
  }, [profile, connected])
  useEffect(() => {
    onGame(id)
    let cancelled = false
    loadGame(id)
      .then((p) => {
        if (!cancelled) select(p)
      })
      .catch(() => fail('게임 파일을 불러오지 못했습니다.'))
    return () => {
      cancelled = true
    }
  }, [id, onGame])
  useEffect(() => {
    const t = setTimeout(() => notify(''), 2400)
    return () => clearTimeout(t)
  }, [notice])
  useEffect(() => {
    const t = setTimeout(() => react(undefined), 2000)
    return () => clearTimeout(t)
  }, [bubble])
  useEffect(() => {
    dismiss()
    react(undefined)
  }, [frame?.match, active?.round])
  if (error)
    return (
      <Dialog title="연결 종료">
        <p>{error}</p>
        <button className="primary" onClick={exit}>
          로비로 돌아가기
        </button>
      </Dialog>
    )
  const api = desk.current
  if (!api || !frame || !plugin || plugin.id !== id)
    return (
      <div className="loading" role="status">
        테이블 준비 중…
      </div>
    )
  const { Screen, Help } = plugin
  const advance = () => {
    if (!observer && !frame.pause) {
      dismiss()
      api.command({ kind: 'next' })
    }
  }
  const next = () => (result?.final ? open('summary') : advance())
  const disabled = observer || !!frame.pause
  const name = catalog[id].name
  const speaker = bubble && frame.players[bubble.seat]
  const eventLine = ({ seat, text }: Activity['events'][number]) => {
    const player = seat === undefined ? undefined : frame.players[seat]
    return (
      <>
        {player && (
          <>
            <img src={portraits[player.avatar]} alt="" />
            <b>{seat === frame.seat ? '나' : player.name}</b>
          </>
        )}
        <span>{text}</span>
      </>
    )
  }
  return (
    <div className="suite-session">
      {active ? (
        <>
          {toolbar &&
            createPortal(
              <div className="suite-tools">
                <strong>
                  {observer ? '관전 · ' : ''}
                  <span>R{active.round}</span>
                </strong>
                <button
                  className="suite-live"
                  aria-label="이번 라운드 진행 기록"
                  title="이번 라운드 진행 기록"
                  aria-live="polite"
                  aria-atomic="true"
                  onClick={() => open('activity')}
                >
                  <List />
                  <LiveLine
                    key={frame.match + '-' + active.round}
                    activity={activity}
                    render={eventLine}
                  />
                  <ChevronDown />
                </button>
                {entry && (
                  <button aria-label="초대" onClick={() => open('invite')}>
                    <Users />
                    {frame.humans ?? frame.players.length}
                    {frame.watching ? ' + ' + frame.watching : ''}
                  </button>
                )}
                {host && (
                  <button onClick={() => open('return')} aria-label="대기실로">
                    <LayoutGrid />
                    <span>게임 변경</span>
                  </button>
                )}
                {!observer && !classic && (
                  <button onClick={() => open('emote')} aria-label="리액션 보내기">
                    <Smile />
                  </button>
                )}
                {(!classic || observer) && (
                  <button onClick={() => open('history')} aria-label="기록 보기">
                    <History />
                  </button>
                )}
                {result && (
                  <button className="suite-advance" onClick={() => open('summary')}>
                    결산
                  </button>
                )}
              </div>,
              toolbar,
            )}
          <div className="suite-stage">
            <Screen
              key={frame.match}
              view={frame.view}
              profiles={frame.players}
              seat={frame.seat}
              disabled={disabled}
              send={(action) => {
                if (!disabled) api.command({ kind: 'move', action })
              }}
              tools={{
                next,
                summary: () => open('summary'),
                open,
                edit,
                bubble: seatBubble,
                online: !!entry,
              }}
            />
          </div>
          <Outcome
            frame={frame}
            details={result && plugin.ResultDetails && <plugin.ResultDetails view={frame.view} />}
            online={!!entry}
            shown={panel === 'summary'}
            reveal={() => open((prev) => prev ?? 'summary')}
            dismiss={dismiss}
            advance={advance}
            exit={exit}
            change={host ? () => open('return') : undefined}
          />
        </>
      ) : (
        entry && <Waiting key={frame.match} frame={frame} desk={api} code={entry.code} />
      )}
      {help && (
        <Dialog title={name + ' 규칙'} close={close}>
          <Help />
          {catalog[id].rules.length > 0 && (
            <small>
              {active ? '이번 경기' : '대기실 설정'} ·{' '}
              {catalog[id].rules
                .map((k) => ruleOptions[k].name + ' ' + ruleLabel(k, frame.rules[k]))
                .join(' · ')}
            </small>
          )}
        </Dialog>
      )}
      {panel === 'invite' && entry && (
        <Dialog title="친구 초대" close={dismiss}>
          <Invite code={entry.code} game={id} />
        </Dialog>
      )}
      {panel === 'return' && (
        <Dialog title="대기실로 돌아가기" close={dismiss}>
          <p>
            현재 경기가 종료됩니다. 참가자와 방 코드는 유지되고, 대기실에서 게임과 규칙을 바꿀 수
            있습니다.
          </p>
          <button
            className="primary"
            onClick={() => {
              dismiss()
              api.change(id)
            }}
          >
            대기실로
          </button>
        </Dialog>
      )}
      {panel === 'history' && <Records close={dismiss} match={frame.match} />}
      {panel === 'activity' && active && (
        <Dialog title={active.round + '라운드 진행 기록'} close={dismiss}>
          <small>최근 60개까지 최신순으로 표시합니다.</small>
          {activity.events.map((event, i) => (
            <div className="suite-event" key={activity.events.length - i}>
              {eventLine(event)}
            </div>
          ))}
        </Dialog>
      )}
      {panel === 'emote' && (
        <Dialog title="리액션" close={dismiss}>
          <div className="emotes">
            {['😎', '🤩', '😱', '😅', '👏', '💪', '🔥', '💥'].map((t) => (
              <button
                key={t}
                onClick={() => {
                  api.emote(t)
                  dismiss()
                }}
              >
                {t}
              </button>
            ))}
          </div>
          {id === 'kingmaker' && entry && (
            <div className="suite-diplomacy">
              {['♠ 제국', '♥ 성국', '♦ 공화국', '♣ 연방'].map((realm) =>
                ['지원', '공격'].map((intent) => (
                  <button
                    key={realm + intent}
                    onClick={() => {
                      api.emote(realm + ' ' + intent + '해요!')
                      dismiss()
                    }}
                  >
                    {realm} {intent}
                  </button>
                )),
              )}
            </div>
          )}
          <button
            className="secondary"
            onClick={() => {
              api.emote(phrases[profile.avatar])
              dismiss()
            }}
          >
            <img height={36} src={portraits[profile.avatar]} alt="" />
            {phrases[profile.avatar]}
          </button>
        </Dialog>
      )}
      {speaker && !seatBubble && (
        <div className="suite-bubble" role="status">
          <img src={portraits[speaker.avatar]} alt="" />
          {speaker.name}
          <b>{bubble.text}</b>
        </div>
      )}
      {(frame.pause || notice) && (
        <div className="suite-notice" role="status">
          {frame.pause || notice}
        </div>
      )}
    </div>
  )
}
