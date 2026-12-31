import { Dialog } from './Dialog'
import type { Setting, Theme } from '../app/useSettings'
import { portraits } from '../profile/images'
import type { Profile } from '../profile'
import { ChevronRight } from 'lucide-react'

export const titles = {
  settings: '설정',
  exit: '로비로 돌아가기',
}
const labels = { sound: '효과음', vibrate: '진동', motion: '애니메이션' }
interface Props {
  theme: Theme
  selectTheme: (key: keyof Theme, v: number) => void
  panel: keyof typeof titles
  close: () => void
  settings: Record<Setting, boolean>
  toggle: (key: Setting) => void
  exit: () => void
  online: boolean
  playing: boolean
  profile: Profile
  edit: () => void
}

export function Panels({
  panel,
  close,
  settings,
  toggle,
  theme,
  selectTheme,
  exit,
  online,
  playing,
  profile,
  edit,
}: Props) {
  return (
    <Dialog title={titles[panel]} close={close}>
      {panel === 'settings' && (
        <>
          <button className="edit-profile" onClick={edit}>
            <img src={portraits[profile.avatar]} alt="" />
            <span>
              내 프로필<strong>{profile.name}</strong>
            </span>
            <ChevronRight />
          </button>
          {(Object.keys(labels) as Setting[]).map((k) => (
            <button
              className="setting"
              key={k}
              role="switch"
              aria-checked={settings[k]}
              onClick={() => toggle(k)}
            >
              {labels[k]}
              <i />
            </button>
          ))}
          {(['felt', 'back'] as const).map((k) => (
            <div key={k} className="suite-option">
              <b>{k === 'felt' ? '테이블' : '카드 뒷면'}</b>
              <div>
                {(k === 'felt'
                  ? ['숲', '바다', '자수정', '와인']
                  : ['기본', '루비', '민트', '골드']
                ).map((text, i) => (
                  <button key={i} aria-pressed={theme[k] === i} onClick={() => selectTheme(k, i)}>
                    {text}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <small>진동은 지원되는 기기에서만 작동합니다.</small>
          {playing && !online && (
            <button
              className="secondary"
              onClick={() => {
                close()
                location.reload()
              }}
            >
              처음부터 다시 시작
            </button>
          )}
        </>
      )}
      {panel === 'exit' && (
        <>
          <p>
            {online
              ? '참가자가 나가면 진행 중인 경기가 종료됩니다. 방장이 나가면 방이 닫힙니다. 관전자는 자유롭게 나갈 수 있어요.'
              : '로비로 돌아가면 진행 중인 경기가 종료됩니다.'}
          </p>
          <button className="primary" onClick={exit}>
            나가기
          </button>
        </>
      )}
    </Dialog>
  )
}
