import { existsSync } from 'node:fs'
import { readFile, unlink } from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { resolve } from 'node:path'
import type { OfflineTts } from 'sherpa-onnx-node'
import { getPersona } from '../../contracts/personas'
import type { RoleEmotion } from '../../contracts/generative'

const MODEL_DIR = process.env.SHERPA_ONNX_ZH_LL_DIR || resolve('models/sherpa-onnx-vits-zh-ll')
const execFileAsync = promisify(execFile)
type Sherpa = typeof import('sherpa-onnx-node')['default']
let tts: OfflineTts | null = null
let nativeModule: Promise<Sherpa | undefined> | undefined
let edgeAvailable: Promise<boolean> | null = null
let queue: Promise<unknown> = Promise.resolve()

function sherpaAvailable(): boolean {
  return existsSync(resolve(MODEL_DIR, 'model.onnx')) && existsSync(resolve(MODEL_DIR, 'tokens.txt')) && existsSync(resolve(MODEL_DIR, 'lexicon.txt'))
}

async function loadSherpa(): Promise<Sherpa | undefined> {
  if (!sherpaAvailable()) return undefined
  nativeModule ??= import('sherpa-onnx-node').then(module => module.default).catch(() => undefined)
  return nativeModule
}

function canUseEdgeTts(): Promise<boolean> {
  edgeAvailable ??= execFileAsync('python3', ['-c', 'import edge_tts; print("ok")'], { timeout: 12_000 })
    .then(() => true)
    .catch(() => false)
  return edgeAvailable
}

export async function voiceStatus(): Promise<{ available: boolean; engine: string }> {
  const edge = await canUseEdgeTts()
  if (edge) return { available: true, engine: 'edge-tts-neural' }
  if (await loadSherpa()) return { available: true, engine: 'sherpa-onnx-vits-zh-ll' }
  return { available: false, engine: 'web-speech-fallback' }
}

function speakerId(roleId: string): number {
  const ids = ['chicken', 'friend', 'mother', 'father', 'merchant', 'dragon']
  const index = ids.indexOf(roleId)
  return index >= 0 ? index % 5 : Math.abs(roleId.split('').reduce((sum, char) => sum + char.charCodeAt(0), 0)) % 5
}

function createTts(sherpa: Sherpa): OfflineTts {
  tts ??= new sherpa.OfflineTts({
    model: {
      vits: {
        model: resolve(MODEL_DIR, 'model.onnx'),
        tokens: resolve(MODEL_DIR, 'tokens.txt'),
        lexicon: resolve(MODEL_DIR, 'lexicon.txt'),
      },
      debug: false,
      numThreads: 2,
      provider: 'cpu',
    },
    maxNumSentences: 2,
    ruleFsts: [resolve(MODEL_DIR, 'date.fst'), resolve(MODEL_DIR, 'phone.fst'), resolve(MODEL_DIR, 'number.fst')].join(','),
  })
  return tts
}

function voiceFor(roleId: string): string {
  if (['chicken', 'friend', 'blindbox', 'quiz'].includes(roleId)) return 'zh-CN-XiaoyiNeural'
  if (roleId === 'mother') return 'zh-CN-XiaoxiaoNeural'
  if (['merchant', 'host', 'upsell', 'group'].includes(roleId)) return 'zh-CN-YunjianNeural'
  if (roleId === 'dragon') return 'zh-CN-YunyangNeural'
  return 'zh-CN-YunxiNeural'
}

function emotionProfile(roleId: string, emotion: RoleEmotion): { rate: string; pitch: string; volume: string } {
  const persona = getPersona(roleId)
  let rate = Math.round((persona.voice.rate - 1) * 100)
  let pitch = Math.round((persona.voice.pitch - 1) * 12)
  let volume = Math.round((persona.voice.volume - 1) * 100)
  if (emotion === 'happy') { rate += 4; pitch += 4 }
  if (emotion === 'excited') { rate += 8; pitch += 5; volume += 10 }
  if (emotion === 'stern') { rate -= 8; pitch -= 8 }
  if (emotion === 'sharp') { rate += 10; pitch += 6; volume += 10 }
  if (emotion === 'soft') { rate -= 8; pitch += 2; volume -= 15 }
  if (emotion === 'sly') { rate -= 2; pitch -= 3 }
  const percent = (value: number) => `${value >= 0 ? '+' : ''}${value}%`
  return { rate: percent(rate), pitch: `${pitch >= 0 ? '+' : ''}${pitch}Hz`, volume: percent(volume) }
}

async function synthesizeEdge(text: string, roleId: string, emotion: RoleEmotion): Promise<{ audioBase64: string; format: 'mp3'; engine: string }> {
  const profile = emotionProfile(roleId, emotion)
  const output = `/tmp/fire-voice-${crypto.randomUUID()}.mp3`
  await execFileAsync('python3', [
    resolve('scripts/edge-tts-worker.py'),
    JSON.stringify({ text, output, voice: voiceFor(roleId), ...profile }),
  ], { timeout: 90_000, maxBuffer: 1024 * 1024 })
  const data = await readFile(output)
  await unlink(output)
  return { audioBase64: data.toString('base64'), format: 'mp3', engine: 'edge-tts-neural' }
}

async function synthesizeSherpa(text: string, roleId: string): Promise<{ audioBase64: string; format: 'wav'; engine: string }> {
  const sherpa = await loadSherpa()
  if (!sherpa) throw new Error('Offline Chinese voice model or its native runtime is unavailable')
  const persona = getPersona(roleId)
  const generationConfig = new sherpa.GenerationConfig({ sid: speakerId(roleId), speed: persona.voice.rate, silenceScale: 0.2 })
  const audio = createTts(sherpa).generate({ text, generationConfig })
  const filename = `/tmp/fire-voice-${crypto.randomUUID()}.wav`
  sherpa.writeWave(filename, { samples: audio.samples, sampleRate: audio.sampleRate })
  const data = await readFile(filename)
  await unlink(filename)
  return { audioBase64: data.toString('base64'), format: 'wav', engine: 'sherpa-onnx-vits-zh-ll' }
}

type SpeechResult = { audioBase64: string; format: 'mp3' | 'wav'; engine: string }
const speechCache = new Map<string, Promise<SpeechResult>>()

export async function synthesizeSpeech(text: string, roleId: string, emotion: RoleEmotion = 'neutral'): Promise<SpeechResult> {
  const key = `${roleId}|${emotion}|${text}`
  const cached = speechCache.get(key)
  if (cached) return cached
  const task = queue.then(async () => {
    if (await canUseEdgeTts()) {
      try { return await synthesizeEdge(text, roleId, emotion) } catch { /* fall through to local VITS */ }
    }
    return synthesizeSherpa(text, roleId)
  })
  queue = task.catch(() => undefined)
  speechCache.set(key, task)
  if (speechCache.size > 100) speechCache.delete(speechCache.keys().next().value!)
  return task.catch((error) => { speechCache.delete(key); throw error })
}

export function warmSpeech(scenes: { cast: { roleId: string; line: string; emotion?: RoleEmotion }[] }[]): void {
  for (const scene of scenes) {
    for (const line of scene.cast) {
      void synthesizeSpeech(line.line, line.roleId, line.emotion ?? 'neutral').catch(() => undefined)
    }
  }
}
