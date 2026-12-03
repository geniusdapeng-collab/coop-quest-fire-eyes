import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CASE_TOPICS, CASEBOOK_ID, CASEBOOK_SIZE, casebookSize, curatedCaseById, curatedCases, makeCasebookScene, makeCasebookSeed } from '../../contracts/casebook'
import { quoteScene } from '../../contracts/pricing'
import { PERSONA_MAP } from '../../contracts/personas'
import { visualForScene } from '../../src/generative/visuals'
import { ProductProfileSchema } from './schema'

const starter = [1, 2, 3].map((chapter) => makeCasebookScene('casebook-test', chapter, CASEBOOK_ID)!)

function correctLabel(scene: (typeof starter)[number]): string | undefined {
  const clue = scene.caseInfo!.clue
  return clue.options.find((option) => option.id === clue.correctOptionId)?.label
}

describe('火眼档案案例内容', () => {
  it('入门三案依次体验明码标价、可选加购和真实续费承诺', () => {
    const [cocoa, sketch, cinema] = starter
    expect(CASEBOOK_SIZE).toBe(3)
    expect(starter.map((scene) => scene.caseInfo?.topic)).toEqual(['total', 'upsell', 'renewal'])
    expect(quoteScene(cocoa)).toMatchObject({ payable: 19, futureTotal: 0, totalCommitment: 19 })
    expect(quoteScene(sketch)).toMatchObject({ payable: 19, futureTotal: 0 })
    expect(quoteScene(sketch, ['feedback'])).toMatchObject({ payable: 58, futureTotal: 0, totalCommitment: 58 })
    expect(quoteScene(cinema)).toMatchObject({ payable: 19, futureTotal: 78, totalCommitment: 97 })
    expect(cinema.futureCharges.map((charge) => [charge.kind, charge.amount, charge.dueChapter])).toEqual([
      ['subscription', 39, 5], ['subscription', 39, 7],
    ])
    expect(starter.map(correctLabel)).toEqual(['19 元', '19 元', '97 元'])
    expect(makeCasebookScene('casebook-test', 4)).toBeUndefined()
    expect(makeCasebookScene('casebook-test', 1.5)).toBeUndefined()
  })

  it('六类案例都可独立重开，证据有唯一正确答案，人物和商品素材存在', () => {
    expect(curatedCases.map(({ topic }) => topic)).toEqual([...CASE_TOPICS])
    expect(new Set(curatedCases.map(({ id }) => id)).size).toBe(CASE_TOPICS.length)
    for (const { id, topic } of curatedCases) {
      const scene = curatedCaseById(id, 'library-lookup', 9)!
      expect(scene.caseInfo?.topic).toBe(topic)
      expect(scene.caseInfo?.evidence).toEqual({ label: expect.any(String), text: expect.any(String) })
      const clue = scene.caseInfo!.clue
      expect(clue.options.filter(({ id }) => id === clue.correctOptionId)).toHaveLength(1)
      expect(ProductProfileSchema.safeParse(scene.productProfile).success).toBe(true)
      expect(scene.productProfile?.fulfillmentMethod === 'shipment' || scene.shipping === 0).toBe(true)
      expect(scene.futureCharges.every((charge) => charge.dueChapter > scene.chapter)).toBe(true)
      expect(new Set(scene.cast.map(({ roleId }) => roleId)).size).toBe(2)
      expect(scene.cast.every(({ roleId }) => PERSONA_MAP.has(roleId))).toBe(true)
      const image = visualForScene(scene)
      expect(image.key).toBe(scene.visualKey)
      expect(image.src && existsSync(resolve('public', image.src.slice(1)))).toBe(true)
    }
    expect(curatedCaseById('missing', 'library-lookup', 1)).toBeUndefined()
    expect(curatedCaseById(curatedCases[0].id, 'library-lookup', 0)).toBeUndefined()
  })

  it('分期、交付和售后分别用尾款、领取时间和退改截止判断', () => {
    const [projector, pottery, theatre] = curatedCases.slice(3).map(({ id }) => curatedCaseById(id, 'extra-topics', 1)!)
    expect(quoteScene(projector)).toMatchObject({ payable: 49, futureTotal: 178, totalCommitment: 227 })
    expect(correctLabel(projector)).toBe('178 元')
    expect(quoteScene(pottery)).toMatchObject({ payable: 68, futureTotal: 0 })
    expect(pottery.caseInfo?.evidence.text).toContain('约 14 天后')
    expect(correctLabel(pottery)).toBe('不合三天计划，约 14 天后自取')
    expect(theatre.productProfile?.afterSales).toContain('不足 24 小时不可改签或退款')
    expect(correctLabel(theatre)).toBe('改签和退款窗口都已关闭')
  })

  it('按上海午夜更换一案，连续六天覆盖全部类型', () => {
    expect(makeCasebookSeed('daily', new Date('2026-12-03T15:59:59Z'))).toBe(makeCasebookSeed('daily', '2026-12-03'))
    expect(makeCasebookSeed('daily', new Date('2026-12-03T16:00:00Z'))).toBe(makeCasebookSeed('daily', '2026-12-04'))
    expect(() => makeCasebookSeed('daily', '2026-02-31')).toThrow(RangeError)
    const topics = Array.from({ length: 6 }, (_, index) => {
      const seed = makeCasebookSeed('daily', new Date(Date.UTC(2026, 11, 1 + index)))
      expect(makeCasebookScene(seed, 2, 'daily')).toBeUndefined()
      return makeCasebookScene(seed, 1, 'daily')?.caseInfo?.topic
    })
    expect(new Set(topics)).toEqual(new Set(CASE_TOPICS))
  })

  it('一周内同一组案件，跨周可换题，重玩单案时保留商品和相对扣款节点', () => {
    const seed = makeCasebookSeed('weekly', '2026-12-04')
    const sunday = makeCasebookSeed('weekly', '2026-12-06')
    const nextMonday = makeCasebookSeed('weekly', '2026-12-07')
    expect(seed).toBe(sunday)
    expect(seed).not.toBe(nextMonday)
    expect(casebookSize('weekly')).toBe(3)
    const casesForWeek = (key: string) => [1, 2, 3].map((chapter) => makeCasebookScene(key, chapter, 'weekly')!)
    const firstWeek = casesForWeek(seed)
    expect(firstWeek).toEqual(casesForWeek(sunday))
    expect(new Set(firstWeek.map((scene) => scene.caseInfo?.topic)).size).toBe(3)
    expect(firstWeek.map((scene) => scene.caseInfo?.caseId)).not.toEqual(casesForWeek(nextMonday).map((scene) => scene.caseInfo?.caseId))
    const original = starter[2]
    const replay = curatedCaseById(original.caseInfo!.caseId, 'repeat-branch', 1)!
    expect(replay.caseInfo).toEqual(original.caseInfo)
    expect(replay.productProfile).toEqual(original.productProfile)
    expect(quoteScene(replay).totalCommitment).toBe(quoteScene(original).totalCommitment)
    expect(replay.futureCharges.map(({ dueChapter }) => dueChapter - replay.chapter)).toEqual([2, 4])
    replay.productProfile!.included.pop()
    expect(original.productProfile?.included).toHaveLength(1)
    expect(curatedCaseById(original.caseInfo!.caseId, 'another', 1)?.productProfile?.included).toHaveLength(1)
  })
})
