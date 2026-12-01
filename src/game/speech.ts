import feedbackCopy from './feedback-copy.json'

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
}

interface VoiceAsset {
  src: string
  volume: number
  voice: string
}

function excerpt(text: string): string {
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

  setMuted(value: boolean): void {
    this.muted = value
    if (value) this.cancel()
  }

  cancel(): void {
    this.pendingAsset = null
    this.activeVoice?.pause()
    this.activeVoice = null
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel()
  }

  speak(text: string, role: SpeechRole, mood: SpeechMood, queue = false): void {
    const spokenText = excerpt(text)
    const key = `${role}/${mood}/${spokenText}`
    const now = Date.now()
    if (key === this.lastKey && now - this.lastAt < 650) return
    this.lastKey = key
    this.lastAt = now

    const asset = this.findAsset(spokenText, role, mood)
    const profile = this.profile(role, mood)
    const supported = Boolean(asset) || (typeof window !== 'undefined' && 'speechSynthesis' in window)
    this.history.push({
      role, mood, text: spokenText, pitch: profile.pitch, rate: profile.rate, volume: profile.volume,
      voice: asset?.voice ?? '设备默认音色', supported, source: asset ? 'mp3' : supported ? 'web-speech' : 'none',
    })
    if (this.history.length > 20) this.history.shift()
    if (!supported || this.muted) return
    if (asset) {
      this.queueAsset(asset, queue)
      return
    }
    this.speakFallback(spokenText, role, mood, queue)
  }

  getHistory = (): SpeechRecord[] => [...this.history]

  getPlaybackState = (): { src: string; state: string; currentTime: number } => ({
    src: this.activeVoice?.src ?? '',
    state: this.activeVoice && !this.activeVoice.paused ? 'playing' : 'stopped',
    currentTime: this.activeVoice?.currentTime ?? 0,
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
    audio.onended = () => {
      if (this.activeVoice === audio) this.activeVoice = null
      const pending = this.pendingAsset
      this.pendingAsset = null
      if (pending && !this.muted) this.playAsset(pending)
    }
    void audio.play().catch(() => {
      if (this.activeVoice === audio) this.activeVoice = null
    })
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

  private findAsset(text: string, role: SpeechRole, mood: SpeechMood): VoiceAsset | null {
    const tts = (name: string, volume: number, voice: string): VoiceAsset => ({ src: `/audio/tts/${name}.mp3`, volume, voice })
    if (role === '节俭老丈人') {
      if (text.includes('支架')) return tts('father-stand', 0.92, 'MP3 · zh-CN-YunxiNeural')
      if (text.includes('480 元')) return tts('father-concert', 0.95, 'MP3 · zh-CN-YunxiNeural')
      if (text.includes('收纳箱')) return tts('father-storage', 0.95, 'MP3 · zh-CN-YunxiNeural')
      if (text.includes('900 元') || text.includes('外套')) return tts('father-coat', 0.95, 'MP3 · zh-CN-YunxiNeural')
      if (text.includes('现在的杯子') || text.includes('保温杯')) return tts('father-cup', 0.95, 'MP3 · zh-CN-YunxiNeural')
      return tts('father-upgrade', 0.95, 'MP3 · zh-CN-YunxiNeural')
    }
    if (role === '热心闺蜜') {
      if (text.includes('视频不晃')) return tts('friend-stand', 0.72, 'MP3 · zh-CN-XiaoyiNeural')
      if (text.includes('约好的现场')) return tts('friend-concert', 0.74, 'MP3 · zh-CN-XiaoyiNeural')
      if (text.includes('多一只备用')) return tts('friend-storage', 0.74, 'MP3 · zh-CN-XiaoyiNeural')
      if (text.includes('外套')) return tts('friend-coat', 0.74, 'MP3 · zh-CN-XiaoyiNeural')
      if (text.includes('出门还能喝到热的')) return tts('friend-cup', 0.74, 'MP3 · zh-CN-XiaoyiNeural')
      return tts('friend-upgrade', 0.74, 'MP3 · zh-CN-XiaoyiNeural')
    }
    if (role === '唠叨丈母娘') {
      if (text.includes('现在轮到我了')) return tts('mother-crash-v2', 1, 'MP3 · zh-CN-XiaoyiNeural')
      if (mood === 'sharp' || text.includes('轮到我念叨了')) return tts('mother-crash', 0.98, 'MP3 · zh-CN-XiaoyiNeural')
      for (const [day, successText] of Object.entries(feedbackCopy.food)) {
        if (text.includes(successText)) return tts(`mother-food-${day.padStart(2, '0')}`, 0.9, 'MP3 · zh-CN-XiaoxiaoNeural')
      }
      const sceneAssets: Array<[string, string, number]> = [
        [feedbackCopy.scenes.stand, 'mother-stand-v2', 0.88],
        [feedbackCopy.scenes.concert, 'mother-concert-v2', 0.9],
        [feedbackCopy.scenes.storage, 'mother-storage-v2', 0.88],
        [feedbackCopy.scenes.coat, 'mother-coat-v2', 0.9],
        [feedbackCopy.scenes['coat-follow'], 'mother-coat-follow-v2', 0.9],
        [feedbackCopy.scenes.cup, 'mother-cup-v2', 0.88],
      ]
      for (const [successText, name, volume] of sceneAssets) {
        if (text.includes(successText)) return tts(name, volume, 'MP3 · zh-CN-XiaoxiaoNeural')
      }
      if (text.includes('手机支架')) return tts('mother-stand-v2', 0.88, 'MP3 · zh-CN-XiaoxiaoNeural')
      if (text.includes('演出票')) return tts('mother-concert-v2', 0.9, 'MP3 · zh-CN-XiaoxiaoNeural')
      if (text.includes('收纳箱')) return tts('mother-storage-v2', 0.88, 'MP3 · zh-CN-XiaoxiaoNeural')
      if (text.includes('等待了一天')) return tts('mother-coat-follow-v2', 0.9, 'MP3 · zh-CN-XiaoxiaoNeural')
      if (text.includes('外套')) return tts('mother-coat-v2', 0.9, 'MP3 · zh-CN-XiaoxiaoNeural')
      if (text.includes('保温杯')) return tts('mother-cup-v2', 0.88, 'MP3 · zh-CN-XiaoxiaoNeural')
      if (text.includes('舒适角度')) return tts('mother-stand', 0.88, 'MP3 · zh-CN-XiaoxiaoNeural')
      if (text.includes('现场席位')) return tts('mother-concert', 0.9, 'MP3 · zh-CN-XiaoxiaoNeural')
      if (text.includes('收纳空间')) return tts('mother-storage', 0.88, 'MP3 · zh-CN-XiaoxiaoNeural')
      if (text.includes('仍然喜欢')) return tts('mother-coat-follow', 0.9, 'MP3 · zh-CN-XiaoxiaoNeural')
      if (text.includes('心动外套')) return tts('mother-coat', 0.9, 'MP3 · zh-CN-XiaoxiaoNeural')
      if (text.includes('随身温暖')) return tts('mother-cup', 0.88, 'MP3 · zh-CN-XiaoxiaoNeural')
      return tts('mother-upgrade', 0.9, 'MP3 · zh-CN-XiaoxiaoNeural')
    }
    return null
  }
}

export const characterSpeech = new CharacterSpeech()
