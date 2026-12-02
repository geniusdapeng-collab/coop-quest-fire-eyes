import { existsSync } from 'node:fs'
import { readFile, unlink } from 'node:fs/promises'
import { resolve } from 'node:path'
import sherpa_onnx from 'sherpa-onnx-node'
import { getPersona } from '../../contracts/personas'

const MODEL_DIR = process.env.SHERPA_ONNX_ZH_LL_DIR || resolve('models/sherpa-onnx-vits-zh-ll')
let tts: InstanceType<typeof sherpa_onnx.OfflineTts> | null = null
let queue: Promise<unknown> = Promise.resolve()

export function voiceStatus(): { available: boolean; engine: string } {
  const available = existsSync(resolve(MODEL_DIR, 'model.onnx')) && existsSync(resolve(MODEL_DIR, 'tokens.txt')) && existsSync(resolve(MODEL_DIR, 'lexicon.txt'))
  return { available, engine: available ? 'sherpa-onnx-vits-zh-ll' : 'web-speech-fallback' }
}

function speakerId(roleId: string): number {
  const ids = ['chicken', 'friend', 'mother', 'father', 'merchant', 'dragon']
  const index = ids.indexOf(roleId)
  return index >= 0 ? index % 5 : Math.abs(roleId.split('').reduce((sum, char) => sum + char.charCodeAt(0), 0)) % 5
}

function createTts(): InstanceType<typeof sherpa_onnx.OfflineTts> {
  if (!voiceStatus().available) throw new Error('Offline Chinese voice model is not installed')
  tts ??= new sherpa_onnx.OfflineTts({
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
    ruleFsts: [
      resolve(MODEL_DIR, 'date.fst'),
      resolve(MODEL_DIR, 'phone.fst'),
      resolve(MODEL_DIR, 'number.fst'),
    ].join(','),
  })
  return tts
}

export async function synthesizeChinese(text: string, roleId: string): Promise<{ audioBase64: string; sampleRate: number }> {
  const persona = getPersona(roleId)
  const task = queue.then(async () => {
    const engine = createTts()
    const generationConfig = new sherpa_onnx.GenerationConfig({ sid: speakerId(roleId), speed: persona.voice.rate, silenceScale: 0.2 })
    const audio = engine.generate({ text, generationConfig })
    const filename = `/tmp/fire-voice-${crypto.randomUUID()}.wav`
    sherpa_onnx.writeWave(filename, { samples: audio.samples, sampleRate: audio.sampleRate })
    const data = await readFile(filename)
    await unlink(filename)
    return { audioBase64: data.toString('base64'), sampleRate: audio.sampleRate }
  })
  queue = task.catch(() => undefined)
  return task
}
