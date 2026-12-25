const STORAGE_KEY = "pos.station-alarm"

/** One switch, the alarm button, covers order and payment sounds. */
export function soundsOn() {
  return localStorage.getItem(STORAGE_KEY) === "on"
}

export function saveSoundsOn(on: boolean) {
  localStorage.setItem(STORAGE_KEY, on ? "on" : "off")
}

const ALARM_AUDIO_URL = "/universfield-digital-alarm-clock-151927.mp3"
const ALARM_DURATION_MS = 3000
let audio: HTMLAudioElement | null = null
let stopTimer: ReturnType<typeof setTimeout> | undefined

export function unlockStationChime() {
  if (typeof Audio === "undefined") return null
  audio ??= new Audio(ALARM_AUDIO_URL)
  audio.preload = "auto"
  return audio
}

export function stopStationChime() {
  if (stopTimer !== undefined) clearTimeout(stopTimer)
  stopTimer = undefined
  if (audio) {
    audio.pause()
    audio.currentTime = 0
  }
}

export function playStationChime() {
  const current = unlockStationChime()
  if (!current) return
  stopStationChime()
  current.loop = false
  // Start during the alarm button's user gesture to unlock later alerts.
  void current.play().catch(() => undefined)
  stopTimer = setTimeout(stopStationChime, ALARM_DURATION_MS)
}

let tones: AudioContext | null = null

/** Browsers allow sound only after a tap, so prepare it with the alarm. */
export function unlockPaymentChime() {
  if (typeof AudioContext === "undefined") return null
  tones ??= new AudioContext()
  if (tones.state === "suspended") void tones.resume().catch(() => undefined)
  return tones
}

/** Two short rising notes: money arrived. Nothing like the order alarm. */
export function playPaymentChime() {
  const context = unlockPaymentChime()
  if (!context) return
  for (const [index, frequency] of [880, 1318.5].entries()) {
    const start = context.currentTime + index * 0.16
    const note = context.createOscillator()
    const volume = context.createGain()
    note.frequency.value = frequency
    volume.gain.setValueAtTime(0.0001, start)
    volume.gain.exponentialRampToValueAtTime(0.4, start + 0.02)
    volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.35)
    note.connect(volume).connect(context.destination)
    note.start(start)
    note.stop(start + 0.36)
  }
}
