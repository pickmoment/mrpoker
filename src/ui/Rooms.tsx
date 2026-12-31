import { lazy, Suspense, useState } from 'react'
import { catalog } from '../suite/catalog'
import { Copy, Plus } from 'lucide-react'
import { games, newCode, type GameId, type Route } from '../app/routes'
import { isRoomCode } from '../relay/codes'
import { portraits } from '../profile/images'
import type { Profile } from '../profile'
import { Dialog } from './Dialog'
const QR = lazy(() => import('qrcode.react').then((m) => ({ default: m.QRCodeSVG })))

export function Friends({
  game,
  close,
  enter,
}: {
  game: GameId | null
  close: () => void
  enter: (r: Route) => void
}) {
  const [code, setCode] = useState('')
  return (
    <Dialog title={game ? games[game] + ' · 친구와 대전' : '코드로 참여'} close={close}>
      {game && (
        <>
          <p>
            {catalog[game].min === catalog[game].max
              ? catalog[game].min
              : catalog[game].min + '~' + catalog[game].max}
            명이 함께합니다. 방장이 규칙을 설정하고 게임을 시작해요.
          </p>
          <button
            className="primary"
            onClick={() => enter({ game, entry: { host: true, code: newCode() } })}
          >
            <Plus />방 만들기
          </button>
          <div className="divider">또는</div>
        </>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (isRoomCode(code))
            enter({ game: code.startsWith('B') ? 'blackjack' : 'indian', entry: { code, host: false } })
        }}
      >
        <input
          autoCapitalize="characters"
          autoComplete="off"
          aria-label="방 코드"
          placeholder="방 코드 6자리"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
        />
        <button className="secondary" disabled={!isRoomCode(code)}>
          참여하기
        </button>
      </form>
      {code.startsWith('X') && (
        <button
          className="secondary"
          disabled={!isRoomCode(code)}
          onClick={() => enter({ game: game ?? 'indian', entry: { code, host: false, watch: true } })}
        >
          관전으로 입장
        </button>
      )}
      <small>코드를 아는 누구나 접근할 수 있는 공개 방입니다. 신뢰하는 친구와만 공유하세요.</small>
    </Dialog>
  )
}

type Connection = {
  status: string
  message: string
  seat: number
  pending: boolean
  profiles?: Profile[]
}
export function Waiting({
  view,
  code,
  exit,
  start,
}: {
  view: Connection
  code: string
  exit: () => void
  start?: () => void
}) {
  const [copied, setCopied] = useState('')
  const waiting = view.status === 'waiting'
  const host = waiting && view.seat === 0
  async function copy() {
    try {
      await navigator.clipboard.writeText(location.href)
      setCopied('링크를 복사했어요')
    } catch {
      setCopied('위의 방 코드 6자리를 공유하세요')
    }
  }
  return (
    <Dialog title={host ? '친구 초대' : view.status === 'error' ? '연결 종료' : '친구와 대전'}>
      <p role="status">{view.message}</p>
      {host && (
        <>
          <Suspense fallback={null}>
            <QR className="qr" value={location.href} marginSize={3} size={142} />
          </Suspense>
          <strong className="code">{code}</strong>
          <button className={start ? 'secondary' : 'primary'} onClick={copy}>
            <Copy size={18} />
            {copied || '초대 링크 복사'}
          </button>
        </>
      )}
      {waiting && view.profiles && (
        <>
          <small>참가자 {view.profiles.length} / 6</small>
          <div className="roster">
            {view.profiles.map((p, i) => (
              <span key={i}>
                <img src={portraits[p.avatar]} alt="" />
                {p.name}
              </span>
            ))}
          </div>
          {host && (
            <button
              className="primary"
              disabled={view.pending || view.profiles.length < 2}
              onClick={start}
            >
              게임 시작
            </button>
          )}
        </>
      )}
      <button className="secondary" onClick={exit}>
        로비로 돌아가기
      </button>
    </Dialog>
  )
}
