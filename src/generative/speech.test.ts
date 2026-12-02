import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getPersona } from '@contracts/personas'
import { playGenerativeResponses, setGenerativeSpeechMuted, stopGenerativeSpeech } from './speech'

class TestAudio {
  static instances: TestAudio[] = []
  static playbackError: Error | null = null
  onplaying: (() => void) | null = null
  onended: (() => void) | null = null
  onerror: (() => void) | null = null
  onabort: (() => void) | null = null
  pause = vi.fn()
  play = vi.fn(async () => {
    if (TestAudio.playbackError) throw TestAudio.playbackError
  })

  constructor(readonly source: string) {
    TestAudio.instances.push(this)
  }
}

class TestUtterance {
  lang = ''
  pitch = 1
  rate = 1
  volume = 1
  onend: (() => void) | null = null
  onerror: (() => void) | null = null

  constructor(readonly text: string) {}
}

const synth = { speak: vi.fn<(utterance: TestUtterance) => void>(), cancel: vi.fn() }
const lines = [
  { roleId: 'host', line: '走，灯亮了。镜头往前推！', emotion: 'excited' as const },
  { roleId: 'father', line: '别急，按实际能用几次来算。', emotion: 'stern' as const },
]
const neural = { available: true, audioBase64: 'ZmFrZQ==', format: 'mp3' as const }
const noAudio = { available: false, audioBase64: null }

beforeEach(() => {
  TestAudio.instances = []
  TestAudio.playbackError = null
  vi.stubGlobal('window', { speechSynthesis: synth })
  vi.stubGlobal('Audio', TestAudio)
  vi.stubGlobal('SpeechSynthesisUtterance', TestUtterance)
  setGenerativeSpeechMuted(false)
})

afterEach(() => {
  stopGenerativeSpeech()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

describe('双角色语音播放顺序', () => {
  it('第一位实际结束后才请求和播放第二位，起播事件不会打断角色', async () => {
    const requestAudio = vi.fn().mockResolvedValue(neural)
    const done = playGenerativeResponses(lines, requestAudio)
    await vi.waitFor(() => expect(TestAudio.instances).toHaveLength(1))
    TestAudio.instances[0].onplaying?.()
    expect(requestAudio).toHaveBeenCalledTimes(1)
    expect(TestAudio.instances[0].pause).not.toHaveBeenCalled()

    TestAudio.instances[0].onended?.()
    await vi.waitFor(() => expect(TestAudio.instances).toHaveLength(2))
    expect(requestAudio.mock.calls.map(([line]) => line.roleId)).toEqual(['host', 'father'])
    TestAudio.instances[1].onplaying?.()
    TestAudio.instances[1].onended?.()
    await done
    expect(synth.speak).not.toHaveBeenCalled()
  })

  it('本地浏览器按顺序读完两位，并使用相应角色的音高和语速', async () => {
    const requestAudio = vi.fn().mockResolvedValue(noAudio)
    const done = playGenerativeResponses(lines, requestAudio)
    await vi.waitFor(() => expect(synth.speak).toHaveBeenCalledTimes(1))
    const host = synth.speak.mock.calls[0][0]
    expect(host).toMatchObject({ text: lines[0].line, pitch: getPersona('host').voice.pitch, rate: getPersona('host').voice.rate })
    expect(synth.cancel).not.toHaveBeenCalled()
    host.onend?.()

    await vi.waitFor(() => expect(synth.speak).toHaveBeenCalledTimes(2))
    const father = synth.speak.mock.calls[1][0]
    expect(father).toMatchObject({ text: lines[1].line, pitch: getPersona('father').voice.pitch, rate: getPersona('father').voice.rate })
    father.onend?.()
    await done
  })

  it('语音接口拒绝或媒体不能播放时走浏览器接力', async () => {
    TestAudio.playbackError = new Error('media blocked')
    const requestAudio = vi.fn().mockResolvedValueOnce(neural).mockRejectedValueOnce(new Error('unavailable'))
    const done = playGenerativeResponses(lines, requestAudio)
    await vi.waitFor(() => expect(synth.speak).toHaveBeenCalledTimes(1))
    synth.speak.mock.calls[0][0].onend?.()
    await vi.waitFor(() => expect(synth.speak).toHaveBeenCalledTimes(2))
    synth.speak.mock.calls[1][0].onend?.()
    await done
  })

  it('静音中断当前音频并避免后续发起合成请求', async () => {
    const requestAudio = vi.fn().mockResolvedValue(neural)
    const done = playGenerativeResponses(lines, requestAudio)
    await vi.waitFor(() => expect(TestAudio.instances).toHaveLength(1))
    setGenerativeSpeechMuted(true)
    await done
    expect(TestAudio.instances[0].pause).toHaveBeenCalledOnce()
    expect(requestAudio).toHaveBeenCalledOnce()
    expect(synth.speak).not.toHaveBeenCalled()
  })

  it('切换到新对话后，未返回的旧合成结果不会起播', async () => {
    let resolveOld: (value: typeof neural) => void = () => undefined
    const requestOldAudio = vi.fn(() => new Promise<typeof neural>((resolve) => { resolveOld = resolve }))
    const oldLine = playGenerativeResponses(lines, requestOldAudio)
    const nextLine = playGenerativeResponses([lines[1]], vi.fn().mockResolvedValue(noAudio))
    resolveOld(neural)
    await oldLine
    expect(TestAudio.instances).toHaveLength(0)
    const father = synth.speak.mock.calls[0][0]
    expect(father.text).toBe(lines[1].line)
    father.onend?.()
    await nextLine
  })

  it('长条款保留完整文字，直接由浏览器读出', async () => {
    const text = '完整条款'.repeat(62)
    const requestAudio = vi.fn()
    const done = playGenerativeResponses([{ ...lines[0], line: text }], requestAudio)
    expect(requestAudio).not.toHaveBeenCalled()
    const utterance = synth.speak.mock.calls[0][0]
    expect(utterance.text).toBe(text)
    utterance.onend?.()
    await done
  })
})
