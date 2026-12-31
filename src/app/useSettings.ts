import { useState } from 'react'
import { audio } from '../audio'

export type Setting = 'sound' | 'vibrate' | 'motion'
function read(key: Setting, fallback: boolean) {
  try {
    return (localStorage.getItem('poker.' + key) ?? String(fallback)) === 'true'
  } catch {
    return fallback
  }
}
export type Theme = Record<'felt' | 'back', number>
export function useSettings() {
  const [theme, setTheme] = useState<Theme>(() => {
    const def = { felt: 0, back: 0 }
    try {
      const t = JSON.parse(localStorage.getItem('poker.theme') || 'null')
      if ([0, 1, 2, 3].includes(t?.felt) && [0, 1, 2, 3].includes(t?.back)) return t
    } catch {
      /* default theme */
    }
    return def
  })
  function selectTheme(key: keyof Theme, value: number) {
    const next = { ...theme, [key]: value }
    setTheme(next)
    try {
      localStorage.setItem('poker.theme', JSON.stringify(next))
    } catch {
      /* current tab only */
    }
  }
  const [settings, set] = useState(() => {
    const sound = read('sound', true)
    const vibrate = read('vibrate', false)
    audio.setSound(sound)
    audio.setHaptics(vibrate)
    return {
      sound,
      vibrate,
      motion: read('motion', !matchMedia('(prefers-reduced-motion: reduce)').matches),
    }
  })
  function toggle(key: Setting) {
    const value = !settings[key]
    set({ ...settings, [key]: value })
    try {
      localStorage.setItem('poker.' + key, String(value))
    } catch {
      /* current tab only */
    }
    if (key === 'sound') {
      audio.setSound(value)
      if (value) audio.unlock()
    }
    if (key === 'vibrate') audio.setHaptics(value)
    audio.play('tap')
  }
  return { settings, toggle, theme, selectTheme }
}
