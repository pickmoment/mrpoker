import { lazy, Suspense, useState } from 'react'
import { Copy, Eye, Play, Share2 } from 'lucide-react'
import { routeHash, type PracticeConfig } from '../app/routes'
import { portraits } from '../profile/images'
import { Dialog } from '../ui/Dialog'
import { catalog, ids, ruleOptions, ruleLabel } from './catalog'
import type { Desk, Frame } from './desk'
import { defaults, type PluginId, type Rules } from './types'
import { loadGame } from './load'
import type { AnyPlugin } from './types'

const QR = lazy(() => import('qrcode.react').then((m) => ({ default: m.QRCodeSVG })))
export function practiceCount(id: PluginId) {
  return id === 'blackjack' ? 1 : Math.min(catalog[id].max, 4)
}
function Settings({ game, rules, set }: { game: PluginId; rules: Rules; set: (r: Rules) => void }) {
  return catalog[game].rules.map((key) => (
    <div className="suite-option" key={key}>
      <b>{ruleOptions[key].name}</b>
      <div>
        {ruleOptions[key].values.map((n) => (
          <button key={n} aria-pressed={rules[key] === n} onClick={() => set({ ...rules, [key]: n })}>
            {ruleLabel(key, n)}
          </button>
        ))}
      </div>
      {key === 'bridge' && (
        <p>
          {rules.bridge
            ? '직접 비딩하고 정식 점수로 겨룹니다.'
            : '자동 비딩 후 바로 카드를 냅니다. 이긴 팀이 1점을 얻어요.'}
        </p>
      )}
    </div>
  ))
}
export function PracticeDialog({
  game,
  close,
  play,
}: {
  game: PluginId
  close: () => void
  play: (config: PracticeConfig) => void
}) {
  const [rules, set] = useState(defaults)
  const [count, select] = useState(() => practiceCount(game))
  const [plugin, show] = useState<AnyPlugin>()
  const [failed, fail] = useState(false)
  const { max, name, description } = catalog[game],
    min = game === 'blackjack' ? 1 : catalog[game].min
  return (
    <Dialog title={name} close={close}>
      <p>{description}</p>
      {game === 'bridge' && <p>AI 파트너와 한 팀이 되어 AI 두 명과 대결합니다.</p>}
      {game !== 'bridge' && max > min && (
        <div className="suite-option">
          <b>AI 상대</b>
          <div>
            {Array.from({ length: max - min + 1 }, (_, i) => min + i).map((n) => (
              <button key={n} aria-pressed={count === n} onClick={() => select(n)}>
                {n === 1 ? '없음' : n - 1 + '명'}
              </button>
            ))}
          </div>
        </div>
      )}
      <Settings {...{ game, rules, set }} />
      <details
        className="suite-help"
        onToggle={(e) => {
          if (e.currentTarget.open && !plugin)
            loadGame(game)
              .then(show)
              .catch(() => fail(true))
        }}
      >
        <summary>게임 규칙</summary>
        {plugin ? <plugin.Help /> : <p>{failed ? '규칙을 불러오지 못했습니다.' : '불러오는 중…'}</p>}
      </details>
      <button className="primary" onClick={() => play({ count, rules })}>
        <Play size={18} fill="currentColor" />
        {count === 1 ? '혼자 시작' : 'AI 연습 시작'}
      </button>
    </Dialog>
  )
}
export function Invite({ game, code }: { game: PluginId; code: string }) {
  const [message, notify] = useState('')
  const [watch, choose] = useState(false)
  const url = location.href.split('#')[0] + routeHash({ game, entry: { host: false, code, watch } })
  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      notify('복사했습니다')
    } catch {
      notify('방 코드를 공유하세요')
    }
  }
  return (
    <div className="suite-invite">
      <div className="suite-option">
        <div>
          {['참여 링크', '관전 링크'].map((label, i) => (
            <button
              key={i}
              aria-pressed={watch === !!i}
              onClick={() => {
                choose(!!i)
                notify('')
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <Suspense fallback={null}>
        <QR className="qr" value={url} marginSize={3} size={146} />
      </Suspense>
      <strong className="code">{code}</strong>
      <button className="secondary" onClick={copy}>
        <Copy size={16} />
        {message || '링크 복사'}
      </button>
      {typeof navigator.share === 'function' && (
        <button
          className="secondary"
          onClick={() => navigator.share({ title: 'Mr.Poker', url }).catch(() => {})}
        >
          <Share2 size={16} />
          공유
        </button>
      )}
      <small>코드를 아는 누구나 들어올 수 있어요. 신뢰하는 친구에게만 공유하세요.</small>
    </div>
  )
}
export function Waiting({ frame, desk, code }: { frame: Frame; desk: Desk; code: string }) {
  const { players, watching, game, seat } = frame
  const host = seat === 0
  const rules = frame.rules
  const set = (r: Rules) => desk.configure?.(r)
  const { name, min, max } = catalog[game]
  return (
    <div className="suite-wait">
      <div className="suite-room">
        <div>
          <h2>{name} · 대기실</h2>
          <p>
            {players.length} / {max}명 참여 중　
            <Eye size={16} /> 관전 {watching}명
          </p>
          <div className="suite-roster">
            {players.map((p, i) => (
              <span key={i}>
                <img src={portraits[p.avatar]} alt="" />
                {game === 'bridge' && (i < 2 ? 'A팀 ' : 'B팀 ')}
                {p.name}
                {i === 0 ? ' ♛' : ''}
                {i === seat ? ' (나)' : ''}
              </span>
            ))}
          </div>
          {game === 'bridge' && (
            <p>입장 순서대로 두 명씩 한 팀입니다. 2~3명이 시작하면 B팀의 빈자리는 AI가 채워요.</p>
          )}
          {host ? (
            <>
              <label className="suite-select">
                게임 선택
                <select value={game} onChange={(e) => desk.change(e.target.value as PluginId)}>
                  {ids.map((id) => (
                    <option key={id} value={id} disabled={catalog[id].max < players.length}>
                      {catalog[id].name} · 최대 {catalog[id].max}명
                    </option>
                  ))}
                </select>
              </label>
              <Settings {...{ game, rules, set }} />
              <button
                className="primary"
                disabled={!!frame.pause || players.length < min}
                onClick={() => desk.start(rules)}
              >
                {players.length < min ? min - players.length + '명 더 필요해요' : '게임 시작'}
              </button>
            </>
          ) : (
            <>
              <p>{seat < 0 ? '관전석에 있습니다. ' : ''}방장이 게임을 시작할 때까지 기다려 주세요.</p>
              {catalog[game].rules.map((k) => (
                <div className="record" key={k}>
                  <b>{ruleOptions[k].name}</b>
                  <strong>{ruleLabel(k, rules[k])}</strong>
                </div>
              ))}
              <button
                className="primary"
                disabled={seat < 0 && players.length >= max}
                onClick={() => desk.command({ kind: 'role', watch: seat >= 0 })}
              >
                {seat >= 0 ? '관전으로 전환' : players.length >= max ? '빈 자리 없음' : '게임에 참여'}
              </button>
            </>
          )}
        </div>
        <Invite game={game} code={code} />
      </div>
    </div>
  )
}
