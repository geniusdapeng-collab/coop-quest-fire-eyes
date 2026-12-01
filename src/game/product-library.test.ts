/// <reference types="node" />

import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { EVENT_MAP, EVENTS, FOOD_VARIANTS, getSoundCue, productMediaFor } from './content'
import { getBudgetProfile, getHighTierVariant, getMicroBatch, HIGH_TIER_LIBRARY, LIFE_THEMES, MICRO_LIBRARY } from './product-library'
import { GameStore } from './store'
import { routeOption } from './model'

function names(seed: number): string[] {
  return getMicroBatch(seed).map((item) => item.name)
}

describe('生活游戏库', () => {
  it('主题和预算档位完整', () => {
    expect(Object.keys(LIFE_THEMES)).toEqual(['eat', 'drink', 'wear', 'live', 'move', 'play', 'learn', 'beauty'])
    expect(FOOD_VARIANTS.every((item) => item.theme && item.priceTier)).toBe(true)
    expect(getBudgetProfile(2000).tiers).toEqual(['micro'])
    expect(getBudgetProfile(4000).tiers).toEqual(['micro', 'daily'])
    expect(getBudgetProfile(6000).tiers).toEqual(['micro', 'daily', 'wish'])
    expect(getBudgetProfile(12000).tiers).toEqual(['micro', 'daily', 'wish', 'premium'])
    expect(getBudgetProfile(6000).maxTicket).toBe(700)
  })

  it('批次确定、内容跨主题且微心动价格固定', () => {
    const first = getMicroBatch(2)
    const second = getMicroBatch(2)
    const third = getMicroBatch(3)
    expect(names(2)).toEqual(second.map((item) => item.name))
    expect(names(2)).not.toEqual(names(3))
    expect(first).toHaveLength(15)
    expect(new Set(first.map((item) => item.name)).size).toBe(15)
    expect(new Set(first.map((item) => item.theme)).size).toBeGreaterThan(4)
    expect(first.every((item) => item.price === 20)).toBe(true)
  })

  it('素材键只使用已打包图片', () => {
    const allowed = new Set(['upgrade', 'noodles', 'curry', 'burger', 'bbq', 'hotpot', 'taro', 'stand', 'concert', 'storage', 'coat', 'cup'])
    for (const item of [...MICRO_LIBRARY, ...HIGH_TIER_LIBRARY]) {
      expect(allowed.has(item.key), `${item.name}使用了未打包素材键 ${item.key}`).toBe(true)
    }
  })

  it('全部生活库素材路径与文件名一致', () => {
    const base = EVENT_MAP.get('cup-26')!
    for (const item of [...MICRO_LIBRARY, ...HIGH_TIER_LIBRARY]) {
      const media = productMediaFor({ ...base, food: item })
      expect(media?.src, `${item.name}的图片路径错误`).toBe(
        item.key === 'upgrade' ? '/products/upgrade.webp'
          : ['noodles', 'curry', 'burger', 'bbq', 'hotpot', 'taro'].includes(item.key)
            ? `/products/food-${item.key}.webp`
            : `/products/${item.key}.webp`,
      )
    }
  })

  it('所有生活库商品都有场景音效', () => {
    const base = EVENT_MAP.get('cup-26')!
    for (const item of [...MICRO_LIBRARY, ...HIGH_TIER_LIBRARY]) {
      expect(getSoundCue({ ...base, food: item }).length, `${item.name}缺少音效`).toBeGreaterThan(0)
    }
  })

  it('下单反馈去掉生硬套话，并使用不同的热烈赞美', () => {
    const items = [...MICRO_LIBRARY, ...HIGH_TIER_LIBRARY]
    expect(items.every((item) => !item.successText.includes('恭喜'))).toBe(true)
    expect(items.every((item) => item.successText.includes('你把'))).toBe(true)
    expect(new Set(items.map((item) => item.successText.split('！')[0])).size).toBe(8)
    expect(new Set(items.map((item) => item.successText)).size).toBe(items.length)
  })

  it('每个商品都有独立 cue 与成功语音，文件真实存在且 cue 不重复', () => {
    const specialProducts = EVENTS.filter((event) => event.food && !event.id.startsWith('upgrade')).map((event) => event.food!)
    const products = [...FOOD_VARIANTS, ...specialProducts, ...MICRO_LIBRARY, ...HIGH_TIER_LIBRARY]
    const cueOwners = new Map<string, string>()
    const voiceKeys = new Set<string>()
    const battleKeys = new Set<string>()
    for (const item of products) {
      expect(item.sound, `${item.name}缺少独立音效`).toBeTruthy()
      expect(item.voiceKey, `${item.name}缺少成功语音`).toBeTruthy()
      expect(item.battleKey, `${item.name}缺少 Battle 绑定`).toBeTruthy()
      const previousOwner = cueOwners.get(item.sound!)
      expect(previousOwner === undefined || previousOwner === item.name, `${item.sound}被不同商品共用`).toBe(true)
      cueOwners.set(item.sound!, item.name)
      voiceKeys.add(item.voiceKey!)
      battleKeys.add(item.battleKey!)
      const cuePath = resolve(process.cwd(), 'public', 'audio', 'cues', `${item.sound}.mp3`)
      const voicePath = resolve(process.cwd(), 'public', 'audio', 'tts', `${item.voiceKey}.mp3`)
      expect(existsSync(cuePath), `${item.name}的 cue 文件不存在`).toBe(true)
      expect(existsSync(voicePath), `${item.name}的成功语音不存在`).toBe(true)
    }
    expect(products).toHaveLength(65)
    expect(cueOwners.size).toBe(64)
    expect(voiceKeys.size).toBe(65)
    const cueHashes = new Set([...cueOwners.keys()].map((sound) => {
      const path = resolve(process.cwd(), 'public', 'audio', 'cues', `${sound}.mp3`)
      return createHash('sha256').update(readFileSync(path)).digest('hex')
    }))
    expect(cueHashes.size, '不同商品不能只是复用同一个音频文件').toBe(64)
    for (const key of battleKeys) {
      expect(existsSync(resolve(process.cwd(), 'public', 'audio', 'tts', `father-${key}.mp3`))).toBe(true)
      expect(existsSync(resolve(process.cwd(), 'public', 'audio', 'tts', `friend-${key}.mp3`))).toBe(true)
    }
  })

  it('固定支出与跳过反馈也绑定当前文案语音', () => {
    for (const event of EVENTS) {
      for (const option of event.options) {
        const voiceKey = option.id === 'buy' && event.kind === 'optional' ? event.food?.voiceKey : option.voiceKey
        expect(voiceKey, `${event.id}/${option.id}缺少语音绑定`).toBeTruthy()
        expect(existsSync(resolve(process.cwd(), 'public', 'audio', 'tts', `${voiceKey}.mp3`))).toBe(true)
      }
    }
    expect(existsSync(resolve(process.cwd(), 'public', 'audio', 'tts', 'mother-crash-v3.mp3'))).toBe(true)
  })

  it('高客单替代保持价格档', () => {
    expect(getHighTierVariant(2, 'daily').price).toBe(140)
    expect(getHighTierVariant(2, 'wish').price).toBe(480)
    expect(getHighTierVariant(2, 'premium').price).toBe(900)
  })
})

describe('生活库接入分支', () => {
  it('换批次只换内容，不改金额或结局', () => {
    const store = new GameStore(false)
    const seed = store.getSnapshot().nextLibrarySeed
    expect(seed).toBe(1)
    store.rotateLibrarySeed()
    expect(store.getSnapshot().nextLibrarySeed).toBe(2)
    store.confirmNewMonth()
    const branch = store.getActiveBranch()!
    expect(branch.librarySeed).toBe(2)
    const next = store.getNextEvent()!
    expect(next.food?.name).not.toBe(FOOD_VARIANTS[0].name)
    expect(next.options[0].amount).toBe(-20)

    let guard = 0
    while (guard++ < 80 && branch.status === 'playing') {
      const event = store.getNextEvent()!
      store.choose(event.id, routeOption('A', event))
      if (store.getSnapshot().screen === 'feedback') store.continueAfterFeedback()
    }
    expect(store.getSummary()!.balance).toBe(1360)
    expect(store.getSummary()!.ending).toBe('double')
  })

  it('换批后下单记录、反馈与语音都使用当前商品', () => {
    const store = new GameStore(false)
    store.rotateLibrarySeed()
    store.confirmNewMonth()
    const event = store.getNextEvent()!
    const product = event.food!
    store.choose(event.id, 'buy', '真心喜欢')
    const snapshot = store.getSnapshot()
    const branch = store.getActiveBranch()!
    expect(snapshot.feedback?.text).toBe(`${product.successText} 你亲口选的理由是：“真心喜欢”。`)
    expect(snapshot.feedback?.voiceKey).toBe(product.voiceKey)
    expect(branch.records.at(-1)?.title).toBe(product.name)
    expect(branch.records.at(-1)?.optionLabel).toBe(event.options.find((option) => option.id === 'buy')?.label)
  })
})
