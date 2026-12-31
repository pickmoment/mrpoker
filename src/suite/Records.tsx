import { useState, useEffect, useRef, Component, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Play, Pause, X, Clapperboard } from 'lucide-react'
import { catalog, ids } from './catalog'
import { loadGame } from './load'
import type { AnyPlugin } from './types'
import { Dialog } from '../ui/Dialog'
import { readBook, readClips, text, type Clip, type Counts } from './ledger'

class SafeReplay extends Component<{ children: ReactNode; exit: () => void }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? (
      <Dialog title="이전 기록을 재생할 수 없습니다" close={this.props.exit}>
        <p>저장된 경기 정보를 확인하세요.</p>
      </Dialog>
    ) : (
      this.props.children
    )
  }
}
function Replay({ clip, exit }: { clip: Clip; exit: () => void }) {
  const [index, go] = useState(0)
  const [playing, play] = useState(true)
  const [plugin, select] = useState<AnyPlugin>()
  const [error, fail] = useState(false)
  const ref = useRef<HTMLDialogElement>(null)
  const end = clip.steps.length - 1
  const step = clip.steps[index]
  useEffect(() => {
    const dlg = ref.current!
    dlg.showModal()
    loadGame(clip.game)
      .then(select)
      .catch(() => fail(true))
    return () => dlg.close()
  }, [clip.game])
  useEffect(() => {
    if (!playing || !plugin) return
    if (index === end) {
      play(false)
      return
    }
    const t = setTimeout(() => go((i) => i + 1), 1150)
    return () => clearTimeout(t)
  }, [index, playing, plugin, end])
  function seek(i: number) {
    play(false)
    go(i)
  }
  return (
    <dialog aria-label="하이라이트" className={'suite-replay ' + clip.game} ref={ref} onCancel={exit}>
      <div className="suite-tools">
        <strong>{catalog[clip.game].name} · 다시 보기</strong>
        <button onClick={exit} aria-label="다시 보기 닫기">
          <X />
        </button>
      </div>
      <div inert className="suite-stage">
        {plugin ? (
          <plugin.Screen
            disabled
            view={step.view}
            seat={clip.seat}
            profiles={clip.players}
            send={() => {}}
          />
        ) : error ? (
          '게임을 불러오지 못했습니다.'
        ) : (
          '재생 준비 중…'
        )}
      </div>
      <div className="suite-reel">
        <p>
          {index + 1} / {end + 1}　{step.label}
        </p>
        <button disabled={!index} onClick={() => seek(index - 1)} aria-label="이전 장면">
          <ChevronLeft />
        </button>
        <button
          onClick={() => {
            if (index === end) go(0)
            play(!playing)
          }}
          aria-label={playing ? '일시정지' : '재생'}
        >
          {playing ? <Pause /> : <Play />}
        </button>
        <button disabled={index === end} onClick={() => seek(index + 1)} aria-label="다음 장면">
          <ChevronRight />
        </button>
        <input
          type="range"
          aria-label="다시 보기 위치"
          min={0}
          max={end}
          value={index}
          onChange={(e) => seek(Number(e.target.value))}
        />
      </div>
    </dialog>
  )
}
function stats(c: Counts) {
  return c.win + '승 ' + c.tie + '무 ' + c.lose + '패'
}
export default function Records({ match, close }: { match?: string; close: () => void }) {
  const [book] = useState(readBook)
  const [clips] = useState(readClips)
  const [clip, watch] = useState<Clip>()
  const [tab, choose] = useState(0)
  const rounds = book.rounds.filter((r) => !match || r.match === match)
  if (clip)
    return (
      <SafeReplay exit={() => watch(undefined)}>
        <Replay clip={clip} exit={() => watch(undefined)} />
      </SafeReplay>
    )
  const current = book.current.id === match ? book.current.stats : null
  return (
    <Dialog title={match ? '경기 기록' : '내 전적'} close={close}>
      <div className="suite-option">
        <div>
          {['라운드', '게임별', '친구별'].map((label, i) => (
            <button key={i} aria-pressed={tab === i} onClick={() => choose(i)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      {tab === 0 ? (
        <>
          {current && (
            <div className="round-summary">
              <span>
                승리<b>{current.win}</b>
              </span>
              <span>
                무승부<b>{current.tie}</b>
              </span>
              <span>
                패배<b>{current.lose}</b>
              </span>
              <span>
                최고 연승<b>{current.record}</b>
              </span>
              <small>
                승률 {Math.round((current.win * 100) / (current.win + current.lose + current.tie))}% ·
                최고 수익 +{current.best}칩 · 위기 탈출 {current.recoveries}회
              </small>
            </div>
          )}
          <small>
            {rounds.length
              ? '최근 100라운드까지 저장합니다. 다시 보기는 최근 8개 라운드에서 내게 보인 장면만 재생합니다.'
              : '아직 완료한 라운드가 없어요.'}
          </small>
          {rounds.map((r) => {
            const replay = clips.find((c) => c.id === r.id)
            return (
              <div key={r.id} className="suite-row">
                <div>
                  <b>
                    {catalog[r.game].name} · {r.round}R
                  </b>
                  <small>
                    {r.online ? '친구' : '연습'} · {r.detail}
                  </small>
                </div>
                <strong data-outcome={r.verdict}>
                  {text[r.verdict]}
                  {r.gain ? ' ' + (r.gain > 0 ? '+' : '') + r.gain : ''}
                </strong>
                {replay && (
                  <button
                    className="icon"
                    aria-label={catalog[r.game].name + ' ' + r.round + '라운드 다시 보기'}
                    onClick={() => watch(replay)}
                  >
                    <Clapperboard />
                  </button>
                )}
              </div>
            )
          })}
        </>
      ) : tab === 1 ? (
        <>
          <small>이 기기의 연습과 친구 대전을 모두 합산합니다.</small>
          {ids.map((id) => {
            const c = book.games[id]
            return (
              <div className="suite-row" key={id}>
                <b>{catalog[id].name}</b>
                <div>
                  {c ? stats(c) : '—'}
                  {c && <small>최고 {c.record}연승</small>}
                </div>
              </div>
            )
          })}
        </>
      ) : (
        <>
          <small>
            같이 플레이한 친구의 닉네임별 기록입니다. 각 라운드의 칩 손익이나 승리 여부로 상대 전적을
            계산합니다. 같은 이름은 하나로 합쳐집니다.
          </small>
          {Object.entries(book.friends).map(([key, c]) => (
            <div className="suite-row" key={key}>
              <b>{key.slice(1)}</b>
              <div>
                {stats(c)}
                <small>최고 {c.record}연승</small>
              </div>
            </div>
          ))}
          {!Object.keys(book.friends).length && <small>친구와 한 판을 마치면 여기에 표시됩니다.</small>}
        </>
      )}
    </Dialog>
  )
}
