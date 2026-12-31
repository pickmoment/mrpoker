import { renderCue, sampleRate, type Cue } from './cues'

export type { Cue }

const pulses: Partial<Record<Cue, VibratePattern>> = {
  tap: 7,
  deal: 9,
  check: [9, 115, 8],
  chips: 14,
  unlock: [12, 95, 14, 135, 35],
  flip: 15,
  notify: 16,
  heartbeat: [26, 150, 18],
  allin: [22, 110, 50],
  win: [24, 58, 24, 58, 38],
}

let sound = true
let haptics = false
const samples = new Map<Cue, AudioBuffer>()
const active = new Set<AudioBufferSourceNode>()

function createOutput() {
  const context = new AudioContext({ latencyHint: 'interactive' })
  const volume = context.createGain()
  volume.gain.value = 0.62
  const limiter = context.createDynamicsCompressor()
  limiter.threshold.value = -5
  limiter.knee.value = 3
  limiter.ratio.value = 12
  limiter.attack.value = 0.002
  limiter.release.value = 0.11
  volume.connect(limiter).connect(context.destination)
  return { context, volume }
}

let output: ReturnType<typeof createOutput> | undefined
let resuming = false

function vibrate(pattern: VibratePattern) {
  try {
    navigator.vibrate?.(pattern)
  } catch {
    // A frame or device policy may disable vibration independently of audio.
  }
}

function stopAll() {
  for (const source of active) source.stop()
  active.clear()
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopAll()
  })
}

export const audio = {
  // Only create/resume the context in a trusted gesture, never from a network event.
  unlock() {
    if (!sound || typeof AudioContext === 'undefined') return
    try {
      if (!output || output.context.state === 'closed') output = createOutput()
      if (output.context.state !== 'running' && !resuming) {
        resuming = true
        // Let a cue triggered by this same tap queue before the context starts.
        void output.context
          .resume()
          .catch(stopAll)
          .finally(() => {
            resuming = false
          })
      }
    } catch {
      resuming = false
      // Web Audio can be unavailable in a restricted browser.
    }
  },

  setSound(enabled: boolean) {
    sound = enabled
    if (!sound) stopAll()
  },

  setHaptics(enabled: boolean) {
    if (haptics && !enabled) vibrate(0)
    haptics = enabled
  },

  play(cue: Cue, pan = 0) {
    if (typeof document === 'undefined' || document.hidden) return
    const pattern = pulses[cue]
    if (haptics && pattern) vibrate(pattern)
    if (!sound || !output) return
    const { context, volume } = output
    if ((!resuming && context.state !== 'running') || active.size >= 10) return

    let buffer = samples.get(cue)
    if (!buffer) {
      const pcm = renderCue(cue)
      buffer = context.createBuffer(1, pcm.length, sampleRate)
      buffer.getChannelData(0).set(pcm)
      samples.set(cue, buffer)
    }

    const source = context.createBufferSource()
    source.buffer = buffer
    if (['deal', 'fold', 'check', 'flip', 'chips'].includes(cue)) {
      source.playbackRate.value = 0.96 + 0.08 * Math.random()
    }
    const panner = context.createStereoPanner()
    panner.pan.value = Number.isFinite(pan) ? Math.max(-1, Math.min(1, pan)) : 0
    source.connect(panner).connect(volume)
    active.add(source)
    source.onended = () => {
      active.delete(source)
      source.disconnect()
      panner.disconnect()
    }
    source.start()
  },
}
