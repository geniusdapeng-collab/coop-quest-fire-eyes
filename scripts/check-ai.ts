import { generateObject, streamText } from 'ai'
import { listModels, classifyAiError } from '../api/ai/ai-client'
import { kimiGw } from '../api/ai/provider'
import { z } from 'zod'

const originalFetch = globalThis.fetch
let attributionMatches = false
globalThis.fetch = (input, init) => {
  const headers = new Headers(init?.headers)
  if (headers.get('X-Kimi-App-Id') === process.env.APP_ID) attributionMatches = true
  return originalFetch(input, init)
}

try {
  const { defaultModelId, models } = await listModels()
  console.log('Models available:', models.length)
  console.log('Default model selected:', Boolean(defaultModelId))

  const stream = streamText({
    model: kimiGw(defaultModelId),
    prompt: '请用一句自然的中文说：今天也要开心。',
    providerOptions: { 'kimi-gw': { max_completion_tokens: 256 } },
  })
  let text = ''
  for await (const part of stream.textStream) text += part
  if (!text.trim()) throw new Error('Stream ended without text')
  console.log('Stream completed:', text.trim())

  const result = await generateObject({
    model: kimiGw(defaultModelId),
    schema: z.object({ productName: z.string(), basePrice: z.number().positive(), ctaLabel: z.string() }),
    prompt: '生成一个虚构的 29 元保温杯模拟商品，返回 productName、basePrice、ctaLabel，不要其他文字。',
    providerOptions: { 'kimi-gw': { max_completion_tokens: 240 } },
  })
  console.log('Structured object:', JSON.stringify(result.object))
  console.log('Attribution header matches APP_ID:', attributionMatches)
} catch (error) {
  const classified = classifyAiError(error)
  console.error('AI CHECK FAILED:', classified.name, classified.message)
  process.exitCode = 1
} finally {
  globalThis.fetch = originalFetch
}
