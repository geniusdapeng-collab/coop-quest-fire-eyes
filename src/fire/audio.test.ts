/// <reference types="node" />

import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FIRE_EVENTS } from './content'

const manifestPath = '/tmp/fire-audio-test-manifest.json'

describe('火眼金睛音频与素材绑定', () => {
  it('39 段当前台词均有独立 MP3，且没有一键多文', () => {
    execFileSync(process.execPath, ['scripts/export-fire-audio.mjs', manifestPath], { cwd: process.cwd(), stdio: 'pipe' })
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf-8')) as { tts: { key: string; text: string }[] }
    expect(manifest.tts).toHaveLength(39)
    const keys = new Set<string>()
    for (const entry of manifest.tts) {
      expect(keys.has(entry.key), `${entry.key}重复`).toBe(false)
      keys.add(entry.key)
      expect(entry.text.length).toBeGreaterThan(4)
      expect(existsSync(resolve(process.cwd(), 'public', 'audio', 'tts', `${entry.key}.mp3`)), `${entry.key}音频缺失`).toBe(true)
    }
  })

  it('所有事件图与场景 cue 都已打包', () => {
    for (const event of FIRE_EVENTS) {
      expect(existsSync(resolve(process.cwd(), 'public', event.image.slice(1))), `${event.id}图片缺失`).toBe(true)
      expect(existsSync(resolve(process.cwd(), 'public', 'audio', 'cues', `${event.cue}.mp3`)), `${event.id}音效缺失`).toBe(true)
    }
  })
})
