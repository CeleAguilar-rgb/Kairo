// Los sonidos de Kairo, hechos con el audio del navegador (sin archivos ni librerías). Se pueden apagar en Perfil →
// Preferencias; es por aparato (localStorage). La alarma de un recordatorio suena aunque estén apagados.

const STORAGE_KEY = 'kairo-sounds'
const CHANGED = 'kairo-sounds-changed'

export type SoundName = 'done' | 'notice' | 'pomodoro' | 'alarm' | 'tap' | 'switchOn' | 'switchOff'

// Cada sonido: sus notas (Hz) y cuándo empieza cada una (segundos). Con `bubble`, la nota resbala rápido desde ahí
// hasta `bubble` veces su tono (más de 1 sube, menos baja): eso es lo que suena a burbuja.
const SOUNDS: Record<SoundName, { notes: [number, number][]; length: number; volume: number; bubble?: number }> = {
  // Los de la interfaz: muy cortos y bajitos, porque se oyen a cada rato.
  tap: { notes: [[360, 0]], length: 0.08, volume: 0.045, bubble: 1.8 },
  switchOn: { notes: [[392, 0], [587.33, 0.07]], length: 0.1, volume: 0.12, bubble: 2 },
  switchOff: { notes: [[900, 0], [620, 0.07]], length: 0.1, volume: 0.12, bubble: 0.5 },
  done: { notes: [[392, 0], [523.25, 0.08], [784, 0.16]], length: 0.13, volume: 0.2, bubble: 1.9 },
  notice: { notes: [[523.25, 0], [698.46, 0.12]], length: 0.18, volume: 0.2, bubble: 1.7 },
  pomodoro: { notes: [[523.25, 0], [659.25, 0.18], [783.99, 0.36], [1046.5, 0.54]], length: 0.7, volume: 0.25 },
  alarm: { notes: [[880, 0], [1174.66, 0.22]], length: 0.6, volume: 0.3 },
}

let context: AudioContext | null = null

// El navegador solo deja sonar después de que la persona toca algo en la página. Devuelve si ya se puede.
export async function unlockAudio(): Promise<boolean> {
  context ??= new AudioContext()
  if (context.state !== 'running') await context.resume().catch(() => undefined)
  return context.state === 'running'
}

export function audioReady(): boolean {
  context ??= new AudioContext()
  return context.state === 'running'
}

export function soundsOn(): boolean {
  return typeof window !== 'undefined' && window.localStorage.getItem(STORAGE_KEY) !== 'off'
}

export function setSoundsOn(on: boolean) {
  window.localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off')
  window.dispatchEvent(new Event(CHANGED))
}

export function subscribeSounds(onChange: () => void) {
  window.addEventListener(CHANGED, onChange)
  window.addEventListener('storage', onChange)
  return () => {
    window.removeEventListener(CHANGED, onChange)
    window.removeEventListener('storage', onChange)
  }
}

export function playSound(name: SoundName) {
  if (name !== 'alarm' && !soundsOn()) return
  context ??= new AudioContext()
  const audio = context
  if (audio.state !== 'running') {
    void audio.resume().catch(() => undefined)
    return
  }
  const { notes, length, volume, bubble } = SOUNDS[name]
  for (const [frequency, delay] of notes) {
    const start = audio.currentTime + delay
    const oscillator = audio.createOscillator()
    const gain = audio.createGain()
    oscillator.type = 'sine'
    oscillator.frequency.setValueAtTime(frequency, start)
    if (bubble) oscillator.frequency.exponentialRampToValueAtTime(frequency * bubble, start + length * 0.8)
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length)
    oscillator.connect(gain).connect(audio.destination)
    oscillator.start(start)
    oscillator.stop(start + length + 0.05)
  }
}
