import { useState } from 'react'
import { Check } from 'lucide-react'
import { avatars, validName, type Avatar, type Profile } from '../profile'
import { portraits } from '../profile/images'
import { Dialog } from './Dialog'

interface Props {
  profile: Profile
  apply: (next: Profile) => boolean
  close: () => void
}

export function ProfileEditor({ profile, apply, close }: Props) {
  const [name, setName] = useState(profile.name)
  const [avatar, select] = useState(profile.avatar)
  const [temporary, setTemporary] = useState(false)
  const valid = validName(name)
  return (
    <Dialog title="내 프로필" close={close}>
      <form
        className="profile-form"
        onSubmit={(e) => {
          e.preventDefault()
          if (valid && !apply({ name, avatar })) setTemporary(true)
        }}
      >
        <img className="preview-avatar" src={portraits[avatar]} alt={avatars[avatar]} />
        <div className="portrait-grid" role="group" aria-label="아바타 선택">
          {(Object.keys(avatars) as Avatar[]).map((id) => (
            <button
              type="button"
              key={id}
              aria-pressed={id === avatar}
              aria-label={avatars[id]}
              onClick={() => select(id)}
            >
              <img src={portraits[id]} alt="" />
              {id === avatar && <Check size={16} />}
            </button>
          ))}
        </div>
        <label htmlFor="nickname">
          닉네임 <span>{name.length} / 10</span>
        </label>
        <input
          id="nickname"
          autoComplete="off"
          spellCheck={false}
          autoCapitalize="none"
          aria-describedby="name-help"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={10}
          aria-invalid={!valid}
        />
        <small id="name-help">한글, 영문, 숫자로 2~10자를 입력하세요.</small>
        <small>친구 대전에서는 방에 접속한 사람에게 공개됩니다. 실명이나 개인정보는 쓰지 마세요.</small>
        {temporary && <small role="alert">기기 저장이 차단되어 이번 접속에만 적용했어요.</small>}
        <button className="primary" disabled={!valid}>
          <Check size={19} />
          저장
        </button>
      </form>
    </Dialog>
  )
}
