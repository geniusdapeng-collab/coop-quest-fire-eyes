import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createServer } from 'vite'

const root = resolve(new URL('../', import.meta.url).pathname)
const output = resolve(process.argv[2] || '/tmp/coop-audio-manifest.json')
const server = await createServer({
  root,
  configFile: false,
  logLevel: 'silent',
  appType: 'custom',
  server: { middlewareMode: true },
})

try {
  const content = await server.ssrLoadModule('/src/game/content.ts')
  const library = await server.ssrLoadModule('/src/game/product-library.ts')
  const { excerpt } = await server.ssrLoadModule('/src/game/speech.ts')
  const products = []
  const tts = new Map()
  const cues = new Map()

  function voiceProfile(role, key) {
    if (role === '节俭老丈人') return { voice: 'zh-CN-YunxiNeural', rate: '-10%', pitch: '-8Hz' }
    if (role === '热心闺蜜') return { voice: 'zh-CN-XiaoyiNeural', rate: '-6%', pitch: '+5Hz' }
    if (key.startsWith('mother-crash')) return { voice: 'zh-CN-XiaoyiNeural', rate: '+12%', pitch: '+10Hz' }
    return { voice: 'zh-CN-XiaoxiaoNeural', rate: '+8%', pitch: '+5Hz' }
  }

  function addTts(key, text, role) {
    if (!key || !text || tts.has(key)) return
    tts.set(key, { key, text: excerpt(text), role, ...voiceProfile(role, key) })
  }

  function addProduct({ name, key, theme, sound, voiceKey, successText }) {
    if (!sound || !voiceKey || !successText) return
    const cue = { name, key, theme: theme || 'live', sound, index: cues.size }
    if (!cues.has(sound)) cues.set(sound, cue)
    products.push({ name, sound, voiceKey })
    addTts(voiceKey, successText, '唠叨丈母娘')
  }

  for (const event of content.EVENTS) {
    const buy = event.options.find((option) => option.id === 'buy')
    if (event.food && buy && event.kind === 'optional') {
      addProduct({ ...event.food, successText: buy.feedback })
    }
    for (const option of event.options) addTts(option.voiceKey, option.feedback, option.role)
  }
  for (const item of [...library.MICRO_LIBRARY, ...library.HIGH_TIER_LIBRARY]) addProduct(item)

  const battleCopies = new Map()
  for (const event of content.EVENTS) {
    const key = event.food?.battleKey
    if (key && !battleCopies.has(key)) battleCopies.set(key, content.battleCopyFor(event))
  }
  for (const [key, copy] of Object.entries(content.TIER_BATTLE_COPY)) {
    if (!battleCopies.has(key)) battleCopies.set(key, copy)
  }
  for (const [key, copy] of battleCopies) {
    addTts(`father-${key}`, copy.father, '节俭老丈人')
    addTts(`friend-${key}`, copy.friend, '热心闺蜜')
  }

  addTts(
    'mother-crash-v3',
    '现在轮到我了。刚才那一串“就想奖励自己”，我可是一次没落地记着呢。别拿这句话当万能挡箭牌，快乐收好了，接下来的饭和生活，你自己说怎么办？',
    '唠叨丈母娘',
  )

  const manifest = {
    products,
    cues: [...cues.values()],
    tts: [...tts.values()],
  }
  writeFileSync(output, JSON.stringify(manifest, null, 2))
  console.log(`Audio manifest: ${output}`)
  console.log(`Unique product cues: ${manifest.cues.length}`)
  console.log(`Explicit dialogue MP3s: ${manifest.tts.length}`)
} finally {
  await server.close()
}
