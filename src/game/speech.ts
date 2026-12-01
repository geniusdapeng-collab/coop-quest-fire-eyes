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

  setMuted(value: boolean): void {
    this.muted = value
    if (value) this.cancel()
  }

  cancel(): void {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel()
  }

  speak(text: string, role: SpeechRole, mood: SpeechMood, queue = false): void {
    const spokenText = excerpt(text)
    const key = `${role}/${mood}/${spokenText}`
    const now = Date.now()
    if (key === this.lastKey && now - this.lastAt < 650) return
    this.lastKey = key
    this.lastAt = now

    const supported = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined'
    const profile = this.profile(role, mood)
    const voice = supported ? this.pickVoice(role) : null
    this.history.push({
      role, mood, text: spokenText, pitch: profile.pitch, rate: profile.rate, volume: profile.volume,
      voice: voice?.name ?? '设备默认音色', supported,
    })
    if (this.history.length > 20) this.history.shift()
    if (!supported || this.muted) return

    if (!queue) window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(spokenText)
    if (voice) utterance.voice = voice
    utterance.lang = voice?.lang ?? 'zh-CN'
    utterance.pitch = profile.pitch
    utterance.rate = profile.rate
    utterance.volume = profile.volume
    window.speechSynthesis.speak(utterance)
  }

  getHistory = (): SpeechRecord[] => [...this.history]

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

  private pickVoice(role: SpeechRole): SpeechSynthesisVoice | null {
    if (!('speechSynthesis' in window)) return null
    const voices = window.speechSynthesis.getVoices()
    const chinese = voices.filter((voice) => voice.lang.toLowerCase().startsWith('zh'))
    const pool = chinese.length ? chinese : voices
    const hints = role === '节俭老丈人'
      ? ['yunxi', 'kangkang', 'male', '男']
      : role === '热心闺蜜'
        ? ['xiaoyi', 'xiaoxuan', 'xiaohan', 'female', '女']
        : ['xiaoxiao', 'xiaoyi', 'tingting', 'meijia', 'female', '女']
    const lowerHints = hints.map((hint) => hint.toLowerCase())
    return pool.find((voice) => lowerHints.some((hint) => voice.name.toLowerCase().includes(hint))) ?? pool[0] ?? null
  }
}

export const characterSpeech = new CharacterSpeech()
