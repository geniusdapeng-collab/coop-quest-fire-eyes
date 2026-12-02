import { getPersona } from '@contracts/personas'
import type { RoleEmotion } from '@contracts/generative'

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

type SpeechLine = { roleId: string; line: string; emotion?: RoleEmotion }
type SpeechAsset = { available: boolean; audioBase64: string | null; format?: 'wav' | 'mp3' }

let muted = false
let playbackVersion = 0
let cancelActive: (() => void) | undefined

export function setGenerativeSpeechMuted(value: boolean): void {
  muted = value
  if (muted) stopGenerativeSpeech()
}

export function stopGenerativeSpeech(): void {
  playbackVersion += 1
  cancelActive?.()
}

function speakInBrowser(line: SpeechLine): Promise<void> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return Promise.resolve()
  const synth = window.speechSynthesis
  const persona = getPersona(line.roleId)
  const utterance = new SpeechSynthesisUtterance(line.line)
  utterance.lang = 'zh-CN'
  utterance.pitch = persona.voice.pitch
  utterance.rate = persona.voice.rate
  utterance.volume = persona.voice.volume
  speechLifecycle = { mode: 'fallback', text: line.line, error: '' }
  return new Promise((resolve) => {
    function finish() {
      if (cancelActive === cancel) cancelActive = undefined
      utterance.onend = null
      utterance.onerror = null
      resolve()
    }
    function cancel() {
      finish()
      synth.cancel()
    }
    cancelActive = cancel
    utterance.onend = finish
    utterance.onerror = finish
    try {
      synth.speak(utterance)
    } catch {
      finish()
    }
  })
}

export async function playGenerativeResponses(lines: SpeechLine[], requestAudio: (line: SpeechLine) => Promise<SpeechAsset>): Promise<void> {
  stopGenerativeSpeech()
  const version = playbackVersion
  const isCurrent = () => version === playbackVersion && !muted
  for (const line of lines) {
    if (!isCurrent()) return
    if (line.line === '正在组织语言…') continue

    let asset: SpeechAsset | undefined
    if (line.line.length <= 240) {
      try {
        asset = await requestAudio(line)
      } catch {
        // A failed neural request still has a browser speech path.
      }
    }
    if (!isCurrent()) return

    if (asset?.available && asset.audioBase64) {
      const played = await playAudio(asset.audioBase64, asset.format ?? 'wav', line.line)
      if (played || !isCurrent()) continue
    }
    await speakInBrowser(line)
  }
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

function playAudio(audioBase64: string, format: 'wav' | 'mp3', text: string): Promise<boolean> {
  const audio = new Audio(`data:audio/${format === 'mp3' ? 'mpeg' : 'wav'};base64,${audioBase64}`)
  const engine = format === 'mp3' ? 'edge-tts-mp3' : 'sherpa-onnx-wav'
  lastOfflineVoiceError = ''
  speechLifecycle = { mode: 'loading', text, error: '' }
  return new Promise((resolve) => {
    let settled = false
    function finish(played: boolean) {
      if (settled) return
      settled = true
      if (cancelActive === cancel) cancelActive = undefined
      audio.onplaying = null
      audio.onended = null
      audio.onerror = null
      audio.onabort = null
      resolve(played)
    }
    function cancel() {
      finish(false)
      audio.pause()
    }
    function fail(error: string) {
      if (settled) return
      lastOfflineVoice = ''
      lastOfflineVoiceError = error
      speechLifecycle = { mode: 'error', text, error }
      finish(false)
    }
    cancelActive = cancel
    audio.onplaying = () => {
      lastOfflineVoice = engine
      speechLifecycle = { mode: 'neural', text, error: '' }
    }
    audio.onended = () => finish(true)
    audio.onerror = () => fail(audio.error?.message ?? 'media error')
    audio.onabort = () => fail('media aborted')
    try {
      void audio.play().catch((error: unknown) => fail(String(error)))
    } catch (error) {
      fail(String(error))
    }
  })
}
