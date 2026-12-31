import { Component, useState, useEffect, useRef, type ReactNode } from 'react'
import { History, Smile, Users, LayoutGrid } from 'lucide-react'
import { routeHash, type PlayProps, type PracticeConfig } from '../app/routes'
import { audio } from '../audio'
import { Dialog } from '../ui/Dialog'
import { portraits } from '../profile/images'
import { catalog, ruleOptions } from './catalog'
import type { Desk, Frame, Listeners } from './desk'
import { loadGame } from './load'
import { online } from './network'
import { practice } from './practice'
import { defaults, type AnyPlugin, type PluginId } from './types'
import { Invite, practiceCount, Waiting } from './Setup'
import Records from './Records'
import { Outcome } from './Outcome'
import '../match/match.css'

type Props = PlayProps & { game: PluginId; config?: PracticeConfig; onGame: (id: PluginId) => void }
type Panel = 'emote' | 'history' | 'invite' | 'return' | 'summary'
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
function Room({ game, entry, profile, config, edit, exit, onGame, help, close }: Props) {
  const desk = useRef<Desk | null>(null)
  const [frame, update] = useState<Frame>()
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
        if (!stopped) update(f)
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
  return (
    <div className="suite-session">
      {active ? (
        <>
          <div className="suite-tools">
            <strong>
              {observer ? '관전 · ' : ''}
              {name} <span>#{active.round}</span>
            </strong>
            {entry && (
              <button aria-label="초대" onClick={() => open('invite')}>
                <Users />
                {frame.players.length}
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
            {classic && !entry && !result && (
              <span className="suite-training">
                {frame.players.length === 1
                  ? '딜러와 대결'
                  : 'AI 상대 ' + (frame.players.length - 1) + '명'}{' '}
                · 시작 {frame.rules.stack.toLocaleString()}칩
              </span>
            )}
            {result && (
              <button className="suite-advance" onClick={() => open('summary')}>
                결산
              </button>
            )}
          </div>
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
              tools={{ next, open, edit, bubble: seatBubble, online: !!entry }}
            />
          </div>
          <Outcome
            frame={frame}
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
              {catalog[id].rules.map((k) => ruleOptions[k].name + ' ' + frame.rules[k]).join(' · ')}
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
