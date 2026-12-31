// One mono take per cue. Web Audio resamples to the device rate at playback.
export const sampleRate = 24000

const lengths = {
  deal: 0.25,
  fold: 0.34,
  flip: 0.28,
  check: 0.32,
  chips: 0.45,
  unlock: 1.14,
  allin: 0.85,
  heartbeat: 0.47,
  win: 1.15,
  lose: 0.85,
  tie: 0.68,
  tap: 0.09,
  reaction: 0.28,
  notify: 0.42,
}

export type Cue = keyof typeof lengths

export function renderCue(cue: Cue) {
  const data = new Float32Array(Math.ceil(sampleRate * lengths[cue]))

  // Damped resonances. Bend is the initial pitch offset in Hz, settling in ~60 ms.
  function ring(at: number, tail: number, hz: number, gain: number, bend = 0, attack = 0.002) {
    const start = Math.round(at * sampleRate)
    const count = Math.min(Math.round(tail * sampleRate), data.length - start)
    const step = (2 * Math.PI) / sampleRate
    const decay = Math.exp(-6 / count)
    const settle = Math.exp(-1 / (0.018 * sampleRate))
    let phase = 0
    for (let i = 0; i < count; i++) {
      phase += (hz + bend) * step
      bend *= settle
      const envelope = Math.min(1, i / (attack * sampleRate), (count - i) / 32)
      data[start + i] = data[start + i]! + gain * envelope * Math.sin(phase)
      gain *= decay
    }
  }

  // Difference of two low-pass filters gives a band of friction noise.
  function brush(at: number, tail: number, gain: number, lo: number, hi: number, rise = 0.06) {
    const start = Math.round(at * sampleRate)
    const count = Math.min(Math.round(tail * sampleRate), data.length - start)
    const slow = 1 - Math.exp((-2 * Math.PI * lo) / sampleRate)
    const fast = 1 - Math.exp((-2 * Math.PI * hi) / sampleRate)
    let low = 0
    let high = 0
    for (let i = 0; i < count; i++) {
      const x = Math.random() * 2 - 1
      low += slow * (x - low)
      high += fast * (x - high)
      const t = i / count
      const envelope = t < rise ? t / rise : ((1 - t) / (1 - rise)) ** 3
      data[start + i] = data[start + i]! + gain * envelope * (high - low)
    }
  }

  function knock(at: number, volume: number) {
    brush(at, 0.027, 0.3 * volume, 180, 2700)
    ring(at, 0.14, 176, 0.38 * volume, 60)
    ring(at, 0.085, 401, 0.15 * volume)
  }

  function chips(at: number, count: number, spacing: number) {
    for (let i = 0; i < count; i++) {
      const hit = at + spacing * (i + Math.random() * 0.75)
      const hz = 1150 + Math.random() * 550
      const volume = (1 - (0.65 * i) / count) * (0.65 + 0.35 * Math.random())
      brush(hit, 0.026, 0.42 * volume, 450, 7500)
      ring(hit, 0.059, hz * 0.38, 0.15 * volume)
      ring(hit, 0.098, hz, 0.15 * volume)
      ring(hit, 0.061, hz * 1.63, 0.1 * volume)
      ring(hit, 0.045, hz * 2.81, 0.07 * volume)
    }
  }

  function chime(at: number, hz: number, tail: number, volume = 0.21) {
    ring(at, tail, hz, volume, 0, 0.008)
    ring(at, tail * 0.73, hz * 2.002, volume * 0.33)
    ring(at, tail * 0.45, hz * 3.01, volume * 0.13)
  }

  switch (cue) {
    case 'deal':
      brush(0, 0.18, 0.22, 740, 6200, 0.39)
      brush(0.112, 0.07, 0.48, 280, 4900)
      knock(0.115, 0.48)
      break
    case 'fold':
      brush(0, 0.28, 0.23, 360, 3800, 0.31)
      brush(0.055, 0.25, 0.16, 750, 6200, 0.54)
      knock(0.2, 0.27)
      break
    case 'flip':
      ring(0, 0.066, 460, 0.16, 240)
      brush(0, 0.19, 0.36, 1000, 8200, 0.47)
      brush(0.136, 0.06, 0.52, 390, 5100)
      knock(0.137, 0.67)
      break
    case 'check':
      knock(0, 0.93)
      knock(0.132, 0.73)
      break
    case 'chips':
      brush(0, 0.28, 0.22, 280, 2000, 0.32)
      chips(0.065, 7, 0.04)
      break
    case 'unlock':
      // Two tumblers, the bolt, then the payout as the crest pops up.
      knock(0, 0.45)
      knock(0.11, 0.52)
      ring(0.24, 0.34, 98, 0.4, 80)
      chips(0.27, 10, 0.039)
      chime(0.31, 587.33, 0.36)
      chime(0.405, 880, 0.39)
      chime(0.52, 1174.66, 0.6, 0.14)
      break
    case 'heartbeat':
      ring(0, 0.24, 62, 0.6, 64, 0.009)
      ring(0, 0.15, 130, 0.25, 35)
      ring(0.176, 0.28, 55, 0.44, 62, 0.009)
      ring(0.176, 0.19, 115, 0.19, 30)
      break
    case 'allin':
      brush(0, 0.46, 0.36, 100, 4200, 0.34)
      ring(0.145, 0.68, 61, 0.53, 125)
      knock(0.147, 0.59)
      chips(0.158, 17, 0.033)
      break
    case 'win':
      chips(0, 5, 0.041)
      chime(0.02, 392, 0.46)
      chime(0.106, 493.88, 0.52)
      chime(0.196, 587.33, 0.58)
      chime(0.304, 880, 0.81, 0.17)
      chime(0.304, 392, 0.79, 0.14)
      break
    case 'lose':
      chime(0, 329.63, 0.44, 0.18)
      chime(0.155, 246.94, 0.68)
      break
    case 'tie':
      chime(0, 392, 0.46, 0.16)
      chime(0.129, 392, 0.54, 0.16)
      break
    case 'tap':
      knock(0, 0.37)
      ring(0, 0.049, 940, 0.07)
      break
    case 'reaction':
      ring(0, 0.155, 700, 0.17, -320)
      ring(0.073, 0.192, 925, 0.13, -225)
      break
    case 'notify':
      chime(0, 659.25, 0.22, 0.12)
      chime(0.09, 880, 0.32, 0.13)
      break
  }
  return data
}
