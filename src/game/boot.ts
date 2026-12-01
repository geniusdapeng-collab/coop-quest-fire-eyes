import { createCoopScene, type CoopScene, type SceneStats } from './scene'
import { gameStore } from './store'
import type { GameSnapshot } from './types'

declare global {
  interface Window {
    __GAME_READY__?: boolean
    __coopStats?: () => SceneStats
    __coopDebug?: () => GameSnapshot
    __coopEvent?: () => string | null
  }
}

let session: CoopScene | null = null

export function startGame(canvas: HTMLCanvasElement): void {
  stopGame()
  session = createCoopScene(canvas)
  window.__coopStats = () => session?.getStats() ?? { fps: 0, calls: 0, triangles: 0, renderer: 'not mounted' }
  window.__coopDebug = () => gameStore.getSnapshot()
  window.__coopEvent = () => gameStore.getNextEvent()?.id ?? null
}

export function stopGame(): void {
  session?.dispose()
  session = null
  delete window.__coopStats
  delete window.__coopDebug
  delete window.__coopEvent
}
