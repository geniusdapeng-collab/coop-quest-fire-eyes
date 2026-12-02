import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { ChevronRight as ChevronRightIcon, Download, Pause, Play, Save, Volume2, VolumeX, X } from 'lucide-react'
import { startGame, stopGame } from '@/game/boot'
import type { CoopScene } from '@/game/scene'
import { AudioSystem, type SfxId } from '@/game/audio'
import { characterSpeech } from '@/game/speech'
import { gameStore } from '@/game/store'
import { getSoundCue, productMediaFor } from '@/game/content'
import type { EventDef } from '@/game/types'
import { EventCharacterOverlay, GameScreen } from './GameScreens'
import { LibraryModal } from './LibraryModal'

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export default function Home() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const audioRef = useRef<AudioSystem | null>(null)
  const snapshot = useSyncExternalStore(gameStore.subscribe, gameStore.getSnapshot, gameStore.getSnapshot)
  const [muted, setMuted] = useState(false)
  const [confirmNew, setConfirmNew] = useState(false)
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null)
  const [sceneError, setSceneError] = useState(false)
  const [sceneApi, setSceneApi] = useState<CoopScene | null>(null)
  const [showSplash, setShowSplash] = useState(true)
  const [showLibrary, setShowLibrary] = useState(false)

  useEffect(() => {
    const audio = new AudioSystem()
    audioRef.current = audio
    setMuted(audio.muted)
    characterSpeech.setMuted(audio.muted)
    const canvas = canvasRef.current
    if (canvas) {
      try {
        setSceneApi(startGame(canvas))
      } catch (error) {
        console.error('3D scene initialization failed', error)
        setSceneError(true)
        window.__GAME_READY__ = true
      }
    }
    return () => {
      stopGame()
      setSceneApi(null)
      audio.dispose()
      characterSpeech.cancel()
      audioRef.current = null
    }
  }, [])

  useEffect(() => {
    const listener = (event: Event) => {
      event.preventDefault()
      setInstallPrompt(event as InstallPromptEvent)
    }
    window.addEventListener('beforeinstallprompt', listener)
    return () => window.removeEventListener('beforeinstallprompt', listener)
  }, [])

  useEffect(() => {
    document.querySelector('.control-pane')?.scrollTo({ top: 0 })
    window.scrollTo({ top: 0 })
  }, [snapshot.screen, snapshot.activeBranchId])

  useEffect(() => {
    if (!snapshot.notice) return
    const timer = window.setTimeout(() => gameStore.dismissNotice(), 4500)
    return () => window.clearTimeout(timer)
  }, [snapshot.notice])

  useEffect(() => {
    const branch = snapshot.branches.find((item) => item.id === snapshot.activeBranchId)
    const crashing = branch?.ending === 'crash' && snapshot.screen === 'settlement'
    const celebrating = branch?.ending === 'double' && ['settlement', 'compare'].includes(snapshot.screen)
    const tension = snapshot.screen === 'event' && gameStore.getNextEvent()?.scene === 'coat'
    const mood = crashing ? 'crash' as const : celebrating ? 'celebrate' as const : tension ? 'tension' as const : 'calm' as const
    audioRef.current?.setMood(mood)
    window.__coopMusicMood = mood
    window.__coopAudioState = () => audioRef.current?.getMusicState() ?? { mood, state: 'stopped', src: '', volume: 0 }
  }, [snapshot])

  const playSound = (id: SfxId): void => {
    audioRef.current?.startMusic()
    audioRef.current?.sfx(id)
  }
  const beginAudio = (): void => {
    audioRef.current?.startMusic()
    window.__coopAudioState = () => audioRef.current?.getMusicState() ?? { mood: 'calm', state: 'stopped', src: '', volume: 0 }
  }

  const onNew = (): void => {
    beginAudio()
    if (gameStore.getSnapshot().branches.length) setConfirmNew(true)
    else gameStore.openOnboarding()
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (showSplash && (event.code === 'Space' || event.key === 'Enter')) {
        event.preventDefault()
        setShowSplash(false)
        beginAudio()
        return
      }
      const target = event.target as HTMLElement | null
      const editing = target?.tagName === 'TEXTAREA' || target?.tagName === 'INPUT' || target?.tagName === 'SELECT'
      if (event.key === 'Escape') {
        if (confirmNew) setConfirmNew(false)
        else if (snapshot.screen === 'paused') gameStore.resume()
        else if (!['title', 'onboarding'].includes(snapshot.screen)) gameStore.pause()
        return
      }
      if (editing) return
      if (event.code === 'Space' && snapshot.screen === 'title') {
        event.preventDefault()
        beginAudio()
        if (snapshot.branches.length) gameStore.continueGame()
        else onNew()
      }
      if (event.key === 'Enter' && snapshot.screen === 'map') gameStore.goToNextEvent()
      if (event.key === 'Enter' && snapshot.screen === 'feedback') gameStore.continueAfterFeedback()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [snapshot, confirmNew, showSplash])

  const active = snapshot.branches.find((branch) => branch.id === snapshot.activeBranchId)
  let visualEvent: EventDef | null = null
  if (snapshot.screen === 'event') visualEvent = gameStore.getNextEvent()
  else if (snapshot.screen === 'feedback' && snapshot.feedback) visualEvent = gameStore.getEventById(snapshot.feedback.eventId)
  else if ((snapshot.screen === 'product-detail' || snapshot.screen === 'battle') && snapshot.detailEventId) visualEvent = gameStore.getEventById(snapshot.detailEventId)
  else if (snapshot.screen === 'settlement' && active?.ending === 'crash') {
    const lastOptional = [...active.records].reverse().find((record) => record.kind === 'optional')
    visualEvent = lastOptional ? gameStore.getEventById(lastOptional.eventId) : null
  }
  const media = visualEvent?.kind === 'optional' ? productMediaFor(visualEvent) : undefined
  useEffect(() => {
    if (snapshot.screen === 'settlement' && active?.ending === 'crash' && visualEvent) {
      characterSpeech.cancel()
      audioRef.current?.playCue('roar')
      window.__coopCueState = 'roar'
      window.__coopCuePlayback = () => audioRef.current?.getCueState() ?? { cue: 'roar', state: 'stopped', src: '', currentTime: 0, error: '', readyState: 0, networkState: 0, mediaError: 0 }
      return
    }
    if (!media || !visualEvent || !['event', 'product-detail'].includes(snapshot.screen)) return
    const cue = getSoundCue(visualEvent)
    audioRef.current?.playCue(cue)
    window.__coopCueState = cue
    window.__coopCuePlayback = () => audioRef.current?.getCueState() ?? { cue, state: 'stopped', src: '', currentTime: 0, error: '', readyState: 0, networkState: 0, mediaError: 0 }
  }, [media?.src, snapshot.screen, visualEvent?.id])
  const displaySnapshot = snapshot.screen === 'paused' ? { ...snapshot, screen: snapshot.resumeScreen } : snapshot
  const inGame = !['title', 'onboarding'].includes(snapshot.screen)

  return <div className={`app-shell screen-${snapshot.screen} ${media ? 'immersive' : ''}`}>
    <header className="topbar">
      <div className="topbar-brand"><span className="mini-brand"><SparkleMark /></span><strong>小鸡下蛋</strong><span className="demo-badge">纯模拟原型</span></div>
      <div className="topbar-actions">
        {installPrompt && <button className="icon-button labeled" onClick={async () => { await installPrompt.prompt(); await installPrompt.userChoice; setInstallPrompt(null) }} title="安装到主屏幕"><Download size={17} /><span>安装</span></button>}
        <button className="icon-button" aria-label={muted ? '开启声音' : '静音'} title={muted ? '开启声音' : '静音'} onClick={() => { const next = audioRef.current?.toggleMute() ?? false; setMuted(next); characterSpeech.setMuted(next); if (!next) beginAudio() }}>{muted ? <VolumeX size={19} /> : <Volume2 size={19} />}</button>
        {inGame && snapshot.screen !== 'paused' && <button className="icon-button" aria-label="暂停游戏" title="暂停游戏（Esc）" onClick={() => gameStore.pause()}><Pause size={19} /></button>}
      </div>
    </header>

    <main className="game-layout">
      <section className={`scene-pane ${media ? 'has-product-image' : ''}`} aria-label={media ? media.alt : '微缩鸡舍场景'} style={media ? { '--event-image': `url("${media.src}")` } as CSSProperties : undefined}>
        <canvas id="game-canvas" ref={canvasRef} aria-hidden="true" />
        <EventCharacterOverlay />
        {sceneError && <div className="scene-fallback"><SparkleMark /><span>当前设备未启用 3D，玩法和账务不受影响</span></div>}
        <div className="scene-caption"><span className="live-dot" />{snapshot.screen === 'title' ? '一只愿望小鸡，等你开局' : active ? `平行世界 · 第 ${active.number} 局` : '2026 年 12 月 · 演示账期'}</div>
        <div className="scene-stamp">PARALLEL<br />DECEMBER</div>
      </section>
      {media && active?.ending !== 'crash' && sceneApi && !sceneError && <HeroHotspot scene={sceneApi} playSound={playSound} />}
      <section className="control-pane"><GameScreen snapshot={displaySnapshot} onNew={onNew} playSound={playSound} onLibrary={() => setShowLibrary(true)} /></section>
    </main>

    {snapshot.notice && snapshot.screen !== 'paused' && <div className="toast" role="status"><span>{snapshot.notice}</span><button aria-label="关闭提示" onClick={() => gameStore.dismissNotice()}><X size={16} /></button></div>}

    {snapshot.screen === 'paused' && <div className="modal-backdrop" role="presentation">
      <div className="pause-modal" role="dialog" aria-modal="true" aria-labelledby="pause-title">
        <span className="eyebrow">这一局已经保存在本机</span><h2 id="pause-title">先歇一会儿</h2><p>回来时仍是同一个模拟日、同一笔余额。真实账户始终没有接入。</p>
        <button className="button primary large full" autoFocus onClick={() => { playSound('ui'); gameStore.resume() }}><Play size={18} />继续这一局</button>
        <button className="button secondary full" onClick={() => gameStore.saveAndExit()}><Save size={18} />保存并回到首页</button>
      </div>
    </div>}

    {confirmNew && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setConfirmNew(false) }}>
      <div className="pause-modal" role="dialog" aria-modal="true" aria-labelledby="new-title">
        <span className="eyebrow">需要二次确认</span><h2 id="new-title">清空后重新开始？</h2><p>这会删除本机所有模拟分支和决定卡。若只想改一个选择，请先继续游戏，再使用“回到决定前”。</p>
        <button className="button primary large full" onClick={() => { gameStore.resetAll(); setConfirmNew(false); gameStore.openOnboarding() }}>确认清空并新开</button>
        <button className="button secondary full" autoFocus onClick={() => setConfirmNew(false)}>取消，保留本机进度</button>
      </div>
    </div>}

    {showLibrary && <LibraryModal seed={snapshot.nextLibrarySeed} onClose={() => setShowLibrary(false)} onRotate={() => gameStore.rotateLibrarySeed()} />}
    {showSplash && <section className="splash-screen" aria-label="小鸡下蛋之十恶大败痛改前非，游戏开屏">
      <img className="splash-art" src="./products/splash-dragon.webp" alt="小鸡护住钱袋，与由购物袋和促销元素组成的恶龙搏斗" loading="eager" fetchPriority="high" />
      <div className="splash-vignette" />
      <div className="splash-content">
        <h1 aria-label="小鸡下蛋之十恶大败痛改前非"><span>小鸡下蛋之</span><strong>十恶大败</strong><strong>痛改前非</strong></h1>
        <p>别人只想让你消费，<br />我只想帮你省钱。</p>
        <button className="button splash-cta" autoFocus onClick={() => { beginAudio(); playSound('win'); setShowSplash(false) }}>开始守护钱袋<ChevronRightIcon /></button>
      </div>
    </section>}
  </div>
}

function HeroHotspot({ scene, playSound }: { scene: CoopScene; playSound: (id: SfxId) => void }) {
  const buttonRef = useRef<HTMLButtonElement>(null)
  const drag = useRef({ active: false, startX: 0, startY: 0, startedAt: 0, pointerId: 0 })
  useEffect(() => {
    scene.attachHeroHotspot(buttonRef.current)
    return () => scene.attachHeroHotspot(null)
  }, [scene])
  return <button
    ref={buttonRef}
    type="button"
    className="hero-hotspot"
    aria-label="拖动小鸡到新的位置，点按让它叫"
    onPointerDown={(event) => {
      event.preventDefault()
      event.currentTarget.setPointerCapture(event.pointerId)
      drag.current = { active: true, startX: event.clientX, startY: event.clientY, startedAt: performance.now(), pointerId: event.pointerId }
    }}
    onPointerMove={(event) => {
      if (!drag.current.active) return
      event.preventDefault()
      scene.dragHero(event.clientX, event.clientY)
    }}
    onPointerUp={(event) => {
      if (!drag.current.active) return
      event.preventDefault()
      event.currentTarget.releasePointerCapture(event.pointerId)
      const distance = Math.hypot(event.clientX - drag.current.startX, event.clientY - drag.current.startY)
      const duration = performance.now() - drag.current.startedAt
      drag.current.active = false
      if (distance < 12 && duration < 650) {
        scene.tapHero()
        playSound('quack')
      }
    }}
    onPointerCancel={() => { drag.current.active = false }}
    onClick={(event) => event.preventDefault()}
    onKeyDown={(event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        scene.tapHero()
        playSound('quack')
      }
    }}
  >
    <span className="sr-only">小鸡可拖动</span>
  </button>
}

function SparkleMark() {
  return <span className="sparkle-mark" aria-hidden="true"><span /><span /><span /></span>
}
