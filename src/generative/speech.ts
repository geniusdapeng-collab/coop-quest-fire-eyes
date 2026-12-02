import { getPersona } from '@contracts/personas'

declare global {
  interface Window {
    __fireOfflineVoiceState?: () => { played: boolean; src: string; error: string }
    __fireSpeechLifecycle?: () => { mode: string; text: string; error: string }
  }
}

let lastOfflineVoice = ''
let speechLifecycle = { mode: 'idle', text: '', error: '' }
let lastOfflineVoiceError = ''
if (typeof window !== 'undefined') {
  window.__fireSpeechLifecycle = () => ({ ...speechLifecycle })
  window.__fireOfflineVoiceState = () => ({ played: lastOfflineVoice !== '', src: lastOfflineVoice, error: lastOfflineVoiceError })
}

let muted = false
let queue: { roleId: string; line: string }[] = []
let speaking = false
let currentAudio: HTMLAudioElement | null = null

export function setGenerativeSpeechMuted(value: boolean): void {
  muted = value
  if (muted) stopGenerativeSpeech()
}

export function stopGenerativeSpeech(): void {
  queue = []
  speaking = false
  currentAudio?.pause()
  currentAudio = null
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel()
}

export function speakGenerativeLines(lines: { roleId: string; line: string }[]): void {
  stopGenerativeSpeech()
  if (muted || typeof window === 'undefined' || !('speechSynthesis' in window)) return
  queue = [...lines]
  if (lines[0]) speechLifecycle = { mode: 'fallback', text: lines[0].line, error: '' }
  speaking = true
  speakNext()
}

function speakNext(): void {
  const next = queue.shift()
  if (!next) { speaking = false; return }
  const persona = getPersona(next.roleId)
  const utterance = new SpeechSynthesisUtterance(next.line)
  utterance.lang = 'zh-CN'
  utterance.pitch = persona.voice.pitch
  utterance.rate = persona.voice.rate
  utterance.volume = persona.voice.volume
  utterance.onend = speakNext
  utterance.onerror = speakNext
  window.speechSynthesis.speak(utterance)
}

export function generativeSpeechState(): { speaking: boolean; queued: number } {
  return { speaking, queued: queue.length }
}

export interface SpeechRecognitionResultEventLike {
  results: ArrayLike<{ 0: { transcript: string } }>
}

export interface SpeechRecognitionLike {
  lang: string
  interimResults: boolean
  continuous: boolean
  onresult: ((event: SpeechRecognitionResultEventLike) => void) | null
  onerror: (() => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

export function createSpeechRecognition(): SpeechRecognitionLike | null {
  if (typeof window === 'undefined') return null
  const scope = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike
    webkitSpeechRecognition?: new () => SpeechRecognitionLike
  }
  const Constructor = scope.SpeechRecognition ?? scope.webkitSpeechRecognition
  return Constructor ? new Constructor() : null
}

export function playGenerativeWav(audioBase64: string, format: 'wav' | 'mp3' = 'wav', text = ''): Promise<boolean> {
  stopGenerativeSpeech()
  if (muted) return Promise.resolve(false)
  const audio = new Audio(`data:audio/${format === 'mp3' ? 'mpeg' : 'wav'};base64,${audioBase64}`)
  lastOfflineVoiceError = ''
  speechLifecycle = { mode: 'loading', text, error: '' }
  currentAudio = audio
  return new Promise((resolve) => {
    let settled = false
    const finish = (played: boolean) => {
      if (settled) return
      settled = true
      if (!played) currentAudio = null
      lastOfflineVoice = played ? format === 'mp3' ? 'edge-tts-mp3' : 'sherpa-onnx-wav' : ''
      resolve(played)
    }
    audio.onplaying = () => { lastOfflineVoice = format === 'mp3' ? 'edge-tts-mp3' : 'sherpa-onnx-wav'; speechLifecycle = { mode: 'neural', text, error: '' }; finish(true) }
    audio.onended = () => { if (!settled) finish(false) }
    audio.onerror = () => { lastOfflineVoice = ''; lastOfflineVoiceError = audio.error?.message ?? 'media error'; speechLifecycle = { mode: 'error', text, error: lastOfflineVoiceError }; finish(false) }
    void audio.play().catch((reason: unknown) => { lastOfflineVoice = ''; lastOfflineVoiceError = String(reason); speechLifecycle = { mode: 'error', text, error: lastOfflineVoiceError }; finish(false) })
  })
}
