import { createCoopScene, type CoopScene, type SceneStats } from './scene'
import { gameStore } from './store'
import { characterSpeech, type SpeechRecord } from './speech'
import type { MusicMood } from './audio'
import type { GameSnapshot } from './types'

declare global {
  interface Window {
    __GAME_READY__?: boolean
    __coopStats?: () => SceneStats
    __coopDebug?: () => GameSnapshot
    __coopEvent?: () => string | null
    __coopSpeech?: () => SpeechRecord[]
    __coopSpeechPlayback?: () => { src: string; state: string; currentTime: number; error: string }
    __coopMusicMood?: MusicMood
    __coopAudioState?: () => { mood: MusicMood; state: string; src: string; volume: number }
    __coopCueState?: string
    __coopCuePlayback?: () => { cue: string; state: string; src: string; currentTime: number; error: string; readyState: number; networkState: number; mediaError: number }
  }
}

let session: CoopScene | null = null

export function startGame(canvas: HTMLCanvasElement): CoopScene {
  stopGame()
  window.__coopStats = () => session?.getStats() ?? { fps: 0, calls: 0, triangles: 0, renderer: 'not mounted' }
  window.__coopDebug = () => gameStore.getSnapshot()
  window.__coopEvent = () => gameStore.getNextEvent()?.id ?? null
  window.__coopSpeech = () => characterSpeech.getHistory()
  window.__coopSpeechPlayback = () => characterSpeech.getPlaybackState()
  session = createCoopScene(canvas)
  return session
}

export function stopGame(): void {
  session?.dispose()
  session = null
  delete window.__coopStats
  delete window.__coopDebug
  delete window.__coopEvent
  delete window.__coopSpeech
  delete window.__coopSpeechPlayback
  delete window.__coopAudioState
  delete window.__coopCueState
  delete window.__coopCuePlayback
}
