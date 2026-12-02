import { createOpenAICompatible } from '@ai-sdk/openai-compatible'
import { createKimiGateway } from './ai-client'

let cached: ReturnType<typeof createKimiGateway> | undefined
let customGateway: ReturnType<typeof createOpenAICompatible> | undefined

function createCustomGateway() {
  const baseURL = process.env.OPENAI_COMPATIBLE_BASE_URL
  const apiKey = process.env.OPENAI_COMPATIBLE_API_KEY
  if (!baseURL || !apiKey) return undefined
  customGateway ??= createOpenAICompatible({
    name: 'custom-openai-compatible',
    baseURL: baseURL.replace(/\/+$/, ''),
    apiKey,
    includeUsage: true,
    supportsStructuredOutputs: true,
  })
  return customGateway
}

export function kimiGw(modelId: string) {
  const custom = createCustomGateway()
  if (custom) return custom(modelId)
  cached ??= createKimiGateway()
  return cached(modelId)
}

export function customModelId(): string | undefined {
  return process.env.OPENAI_COMPATIBLE_MODEL || undefined
}
