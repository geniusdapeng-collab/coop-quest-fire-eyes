export type SpeechRole = '节俭老丈人' | '唠叨丈母娘' | '热心闺蜜' | '发薪月旁白'
export type SpeechMood = 'stern' | 'happy' | 'sharp' | 'soft' | 'neutral'

export interface SpeechRecord {
  role: SpeechRole
  mood: SpeechMood
  text: string
  pitch: number
  rate: number
  volume: number
  voice: string
  supported: boolean
  source: 'mp3' | 'web-speech' | 'none'
  assetId?: string
}

interface VoiceAsset {
  id: string
  src: string
  volume: number
  voice: string
}

export function excerpt(text: string): string {
  const sentences = text.match(/[^。！？；]+[。！？；]?/g)?.map((item) => item.trim()).filter(Boolean) ?? [text]
  let result = sentences[0] ?? text
  if (result.length < 18 && sentences[1]) result += sentences[1]
  return result
}

export class CharacterSpeech {
  private muted = false
  private lastKey = ''
  private lastAt = 0
  private history: SpeechRecord[] = []
  private activeVoice: HTMLAudioElement | null = null
  private pendingAsset: VoiceAsset | null = null
  private playbackError = ''

  setMuted(value: boolean): void {
    this.muted = value
    if (value) this.cancel()
  }

  cancel(): void {
    this.pendingAsset = null
    this.activeVoice?.pause()
    this.activeVoice = null
    this.playbackError = ''
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel()
  }

  speak(text: string, role: SpeechRole, mood: SpeechMood, queue = false, voiceKey?: string): void {
    const spokenText = excerpt(text)
    const key = `${voiceKey ?? 'fallback'}/${role}/${mood}/${spokenText}`
    const now = Date.now()
    if (key === this.lastKey && now - this.lastAt < 650) return
    this.lastKey = key
    this.lastAt = now

    const asset = this.findAsset(voiceKey, role, mood)
    const profile = this.profile(role, mood)
    const supported = Boolean(asset) || (typeof window !== 'undefined' && 'speechSynthesis' in window)
    this.history.push({
      role, mood, text: spokenText, pitch: profile.pitch, rate: profile.rate, volume: profile.volume,
      voice: asset?.voice ?? '设备默认音色', supported, source: asset ? 'mp3' : supported ? 'web-speech' : 'none',
      assetId: asset?.id,
    })
    if (this.history.length > 30) this.history.shift()
    if (!supported || this.muted) return
    if (asset) {
      this.queueAsset(asset, queue)
      return
    }
    // 没有显式绑定的音频时，只读当前文字；绝不猜测并播放其他场景的旧 MP3。
    this.speakFallback(spokenText, role, mood, queue)
  }

  getHistory = (): SpeechRecord[] => [...this.history]

  getPlaybackState = (): { src: string; state: string; currentTime: number; error: string } => ({
    src: this.activeVoice?.src ?? '',
    state: this.activeVoice && !this.activeVoice.paused ? 'playing' : 'stopped',
    currentTime: this.activeVoice?.currentTime ?? 0,
    error: this.playbackError,
  })

  private queueAsset(asset: VoiceAsset, queue: boolean): void {
    if (!queue) this.cancel()
    if (queue && this.activeVoice && !this.activeVoice.paused && !this.activeVoice.ended) {
      this.pendingAsset = asset
      return
    }
    this.pendingAsset = null
    this.playAsset(asset)
  }

  private playAsset(asset: VoiceAsset): void {
    const audio = new Audio(asset.src)
    audio.preload = 'auto'
    audio.volume = this.muted ? 0 : asset.volume
    this.activeVoice = audio
    this.playbackError = ''
    audio.onplaying = () => { this.playbackError = '' }
    audio.onended = () => {
      if (this.activeVoice === audio) this.activeVoice = null
      this.playPending()
    }
    audio.onerror = () => this.failAsset(audio, `无法播放 ${asset.id}`)
    void audio.play().catch((error: unknown) => {
      this.failAsset(audio, error instanceof Error ? error.message : String(error))
    })
  }

  private failAsset(audio: HTMLAudioElement, message: string): void {
    if (this.activeVoice !== audio) return
    this.activeVoice = null
    this.playbackError = message
    this.playPending()
  }

  private playPending(): void {
    const pending = this.pendingAsset
    this.pendingAsset = null
    if (pending && !this.muted) this.playAsset(pending)
  }

  private speakFallback(text: string, role: SpeechRole, mood: SpeechMood, queue: boolean): void {
    const supported = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined'
    if (!supported) return
    const profile = this.profile(role, mood)
    if (!queue) window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = 'zh-CN'
    utterance.pitch = profile.pitch
    utterance.rate = profile.rate
    utterance.volume = profile.volume
    window.speechSynthesis.speak(utterance)
  }

  private profile(role: SpeechRole, mood: SpeechMood): Pick<SpeechRecord, 'pitch' | 'rate' | 'volume'> {
    if (role === '节俭老丈人') return { pitch: 0.62, rate: 0.86, volume: 0.96 }
    if (role === '热心闺蜜') return { pitch: 1.24, rate: 0.9, volume: 0.72 }
    if (role === '唠叨丈母娘') {
      return mood === 'sharp'
        ? { pitch: 0.92, rate: 1.08, volume: 1 }
        : { pitch: 1.18, rate: 1.12, volume: 0.94 }
    }
    return { pitch: 1, rate: 1, volume: 0.82 }
  }

  private findAsset(voiceKey: string | undefined, role: SpeechRole, mood: SpeechMood): VoiceAsset | null {
    if (!voiceKey || !/^[a-z0-9-]+$/.test(voiceKey)) return null
    const profile = this.profile(role, mood)
    const voice = role === '节俭老丈人'
      ? 'MP3 · zh-CN-YunxiNeural'
      : role === '热心闺蜜' || voiceKey.startsWith('mother-crash')
        ? 'MP3 · zh-CN-XiaoyiNeural'
        : 'MP3 · zh-CN-XiaoxiaoNeural'
    return {
      id: voiceKey,
      src: `/audio/tts/${voiceKey}.mp3`,
      volume: profile.volume,
      voice,
    }
  }
}

export const characterSpeech = new CharacterSpeech()
