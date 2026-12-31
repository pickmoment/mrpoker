export const avatars = {
  shiba: '시바견',
  cat: '검은 고양이',
  panda: '판다',
  rabbit: '토끼',
  fox: '여우',
  frog: '개구리',
} as const
export type Avatar = keyof typeof avatars
export interface Profile {
  name: string
  avatar: Avatar
}

export function validName(name: string) {
  return /^[가-힣a-zA-Z0-9]{2,10}$/.test(name)
}

export function isProfile(value: unknown): value is Profile {
  if (!value || typeof value !== 'object' || Object.keys(value).length !== 2) return false
  return (
    'name' in value &&
    typeof value.name === 'string' &&
    validName(value.name) &&
    'avatar' in value &&
    typeof value.avatar === 'string' &&
    Object.hasOwn(avatars, value.avatar)
  )
}

const key = 'poker.profile'
export function saveProfile(profile: Profile) {
  if (!isProfile(profile)) return false
  try {
    localStorage.setItem(key, JSON.stringify(profile))
    return true
  } catch {
    return false
  }
}

export function loadProfile(): Profile {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (isProfile(stored)) return stored
  } catch {
    /* storage can be blocked */
  }
  const fresh: Profile = { name: '포커' + Math.floor(100 + Math.random() * 900), avatar: 'shiba' }
  saveProfile(fresh)
  return fresh
}
