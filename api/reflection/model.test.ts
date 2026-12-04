import { afterEach, describe, expect, it, vi } from 'vitest'
import { createReflection } from './engine'
import { privateText, readPlayer } from './model'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

function configured() {
  vi.stubEnv('OPENAI_COMPATIBLE_API_KEY', 'test-provider-key')
  vi.stubEnv('OPENAI_COMPATIBLE_BASE_URL', 'https://api.deepseek.com')
  vi.stubEnv('OPENAI_COMPATIBLE_MODEL', 'deepseek-flash')
}

describe('结构化对话模型的 HTTP 边界', () => {
  it('接受结构化回复和模型回执，遮盖模型输入中的联系方式', async () => {
    configured()
    const fetch = vi.fn(async () => new Response(JSON.stringify({
      id: 'test-response', model: 'deepseek-flash',
      choices: [{ message: { content: JSON.stringify({
        reflection: '想为家人留出时间', tags: ['关系需求', '长期意愿'], horizon: 'long', signal: 'vision',
      }) } }],
    })))
    vi.stubGlobal('fetch', fetch)
    const state = createReflection(crypto.randomUUID(), 'test-owner')
    const result = await readPlayer('联系 demo@example.test，我希望以后每周陪家人出去走走', state)
    expect(result?.receipt).toEqual({ model: 'deepseek-flash', responseId: 'test-response' })
    expect(result?.reading.horizon).toBe('long')
    const call = (fetch.mock.calls as unknown[][])[0]
    const request = call[1] as RequestInit
    expect(request.body).toContain('已隐去邮箱')
    expect(request.body).not.toContain('demo@example.test')
    expect(request.body).toContain('"response_format":{"type":"json_object"}')
  })

  it('拒绝模型声称已付款或提供新金额的自由文本', async () => {
    configured()
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      id: 'test-rejected', model: 'deepseek-flash', choices: [{ message: { content: JSON.stringify({
        reflection: '已付款 ¥200，按这个记。', tags: [], horizon: 'unknown', signal: 'buy',
      }) } }],
    }))))
    expect(await readPlayer('想买一份', createReflection(crypto.randomUUID(), 'test-owner'))).toBeUndefined()
    expect(privateText('发邮件到 a@b.test')).toContain('已隐去邮箱')
  })
})
