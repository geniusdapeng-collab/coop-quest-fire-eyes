import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { ChevronRight, Eye, Pause, Volume2, VolumeX, X } from 'lucide-react'
import { createCoopScene, type CoopScene, type SceneStats } from '@/game/scene'
import { AudioSystem, type SfxId } from '@/game/audio'
import { characterSpeech } from '@/game/speech'
import { fireStore } from '@/fire/store'
import { getFireSummary } from '@/fire/content'
import type { FireEvent } from '@/fire/types'
import { FirePauseScreen, FireScreen } from './FireScreens'

declare global {
  interface Window {
    __fireDebug?: typeof fireStore.getSnapshot
    __fireEvent?: () => string | null
    __fireCuePlayback?: () => ReturnType<AudioSystem['getCueState']>
    __fireSpeech?: typeof characterSpeech.getHistory
    __fireSpeechPlayback?: typeof characterSpeech.getPlaybackState
    __fireStats?: () => SceneStats
  }
}

export default function FireHome() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const audioRef = useRef<AudioSystem | null>(null)
  const snapshot = useSyncExternalStore(fireStore.subscribe, fireStore.getSnapshot, fireStore.getSnapshot)
  const [muted, setMuted] = useState(false)
  const [showSplash, setShowSplash] = useState(true)
  const [sceneApi, setSceneApi] = useState<CoopScene | null>(null)
  const [sceneError, setSceneError] = useState(false)

  useEffect(() => {
    const audio = new AudioSystem()
    audioRef.current = audio
    setMuted(audio.muted)
    characterSpeech.setMuted(audio.muted)
    if (canvasRef.current) {
      try {
        const scene = createCoopScene(canvasRef.current, {
          immersive: () => {
            const current = fireStore.getSnapshot()
            return Boolean(current.shop || current.feedback)
          },
        })
        setSceneApi(scene)
        window.__fireStats = () => scene.getStats()
      } catch (error) {
        console.error('Fire Eyes 3D initialization failed', error)
        setSceneError(true)
        window.__GAME_READY__ = true
      }
    }
    return () => {
      audio.dispose()
      characterSpeech.cancel()
      setSceneApi(null)
      delete window.__fireStats
    }
  }, [])

  useEffect(() => {
    window.__fireDebug = fireStore.getSnapshot
    window.__fireEvent = () => fireStore.getSnapshot().shop?.eventId ?? fireStore.getSnapshot().feedback?.eventId ?? null
    window.__fireCuePlayback = () => audioRef.current?.getCueState() ?? { cue: '', state: 'stopped', src: '', currentTime: 0, error: '', readyState: 0, networkState: 0, mediaError: 0 }
    window.__fireSpeech = () => characterSpeech.getHistory()
    window.__fireSpeechPlayback = () => characterSpeech.getPlaybackState()
    return () => {
      delete window.__fireDebug
      delete window.__fireEvent
      delete window.__fireCuePlayback
      delete window.__fireSpeech
      delete window.__fireSpeechPlayback
    }
  }, [])

  useEffect(() => {
    document.querySelector('.control-pane')?.scrollTo({ top: 0 })
    window.scrollTo({ top: 0 })
  }, [snapshot.screen, snapshot.shop?.eventId, snapshot.activeBranchId])

  useEffect(() => {
    if (!snapshot.notice) return
    const timer = window.setTimeout(() => fireStore.dismissNotice(), 4800)
    return () => window.clearTimeout(timer)
  }, [snapshot.notice])

  const branch = fireStore.getActiveBranch()
  const celebrating = snapshot.screen === 'settlement' && branch ? getFireSummary(branch).spottedCount >= 6 : false
  useEffect(() => {
    const mood = celebrating ? 'celebrate' : snapshot.screen === 'feedback' && snapshot.feedback?.kind === 'reveal' ? 'tension' : 'calm'
    audioRef.current?.setMood(mood)
  }, [snapshot.screen, celebrating])

  const beginAudio = () => audioRef.current?.startMusic()
  const playSound = (id: SfxId): void => { audioRef.current?.startMusic(); audioRef.current?.sfx(id) }

  let visualEvent: FireEvent | null = null
  if (snapshot.shop) visualEvent = fireStore.getEventById(snapshot.shop.eventId)
  else if (snapshot.feedback) visualEvent = fireStore.getEventById(snapshot.feedback.eventId)
  useEffect(() => {
    if (!visualEvent || snapshot.screen !== 'shop') return
    audioRef.current?.playCue(visualEvent.cue)
  }, [visualEvent?.id, snapshot.screen])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (showSplash && (event.code === 'Space' || event.key === 'Enter')) {
        event.preventDefault(); setShowSplash(false); beginAudio(); return
      }
      if (event.key === 'Escape') {
        if (snapshot.screen === 'paused') fireStore.resume()
        else if (!['title', 'intro'].includes(snapshot.screen)) fireStore.pause()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [showSplash, snapshot.screen])

  return <div className={`app-shell fire-app screen-${snapshot.screen} ${visualEvent ? 'immersive' : ''}`}>
    <header className="topbar">
      <div className="topbar-brand"><span className="fire-mini-eye"><Eye size={18} /></span><strong>小鸡下蛋 · 火眼金睛</strong><span className="demo-badge">消费陷阱免疫沙盒</span></div>
      <div className="topbar-actions">
        <button className="icon-button" aria-label={muted ? '开启声音' : '静音'} onClick={() => { const next = audioRef.current?.toggleMute() ?? false; setMuted(next); characterSpeech.setMuted(next); if (!next) beginAudio() }}>{muted ? <VolumeX size={19} /> : <Volume2 size={19} />}</button>
        {!['title', 'intro', 'paused'].includes(snapshot.screen) && <button className="icon-button" aria-label="暂停游戏" onClick={() => fireStore.pause()}><Pause size={19} /></button>}
      </div>
    </header>
    <main className="game-layout">
      <section className="scene-pane has-product-image" aria-label={visualEvent?.alt ?? '小鸡鸡舍'} style={visualEvent ? { '--event-image': `url("${visualEvent.image}")` } as CSSProperties : undefined}>
        <canvas id="game-canvas" ref={canvasRef} aria-hidden="true" />
        {sceneError && <div className="scene-fallback"><Eye size={22} /><span>当前设备未启用 3D，陷阱玩法和订单规则不受影响</span></div>}
        <div className="fire-scene-caption"><Eye size={15} /><span>黄鼠狼模拟商城</span><strong>不会发生真实购买</strong></div>
        <div className="scene-stamp">FIRE<br />EYES</div>
      </section>
      {visualEvent && sceneApi && !sceneError && <FireHeroHotspot scene={sceneApi} playSound={playSound} />}
      <section className="control-pane"><FireScreen /></section>
    </main>
    {snapshot.notice && <div className="toast" role="status"><span>{snapshot.notice}</span><button aria-label="关闭提示" onClick={() => fireStore.dismissNotice()}><X size={16} /></button></div>}
    {snapshot.screen === 'paused' && <FirePauseScreen />}
    {showSplash && <section className="splash-screen fire-splash" aria-label="小鸡下蛋之火眼金睛，游戏开屏">
      <img className="splash-art" src="./products/splash-dragon.webp" alt="小鸡护住钱袋，与消费恶龙搏斗" loading="eager" fetchPriority="high" />
      <div className="splash-vignette" />
      <div className="splash-content"><span className="fire-splash-kicker"><Eye size={24} />消费陷阱免疫沙盒</span><h1><span>小鸡下蛋之</span><strong>火眼金睛</strong></h1><p>坑先踩一遍，<br />现实少交学费。</p><button className="button splash-cta" autoFocus onClick={() => { beginAudio(); playSound('win'); setShowSplash(false) }}>开始练火眼金睛<ChevronRight size={20} /></button></div>
    </section>}
  </div>
}

function FireHeroHotspot({ scene, playSound }: { scene: CoopScene; playSound: (id: SfxId) => void }) {
  const buttonRef = useRef<HTMLButtonElement>(null)
  const drag = useRef({ active: false, startX: 0, startY: 0, startedAt: 0 })
  useEffect(() => { scene.attachHeroHotspot(buttonRef.current); return () => scene.attachHeroHotspot(null) }, [scene])
  return <button ref={buttonRef} type="button" className="hero-hotspot" aria-label="拖动小鸡，点按让它叫" onPointerDown={(event) => {
    event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { active: true, startX: event.clientX, startY: event.clientY, startedAt: performance.now() }
  }} onPointerMove={(event) => { if (drag.current.active) scene.dragHero(event.clientX, event.clientY) }} onPointerUp={(event) => {
    if (!drag.current.active) return
    const distance = Math.hypot(event.clientX - drag.current.startX, event.clientY - drag.current.startY)
    const duration = performance.now() - drag.current.startedAt
    drag.current.active = false
    if (distance < 12 && duration < 650) { scene.tapHero(); playSound('quack') }
  }} onPointerCancel={() => { drag.current.active = false }} onClick={(event) => event.preventDefault()}><span className="sr-only">小鸡可拖动</span></button>
}
