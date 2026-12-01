import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { CalendarDays, Download, Pause, Play, Save, Volume2, VolumeX, X } from 'lucide-react'
import { startGame, stopGame } from '@/game/boot'
import { AudioSystem, type SfxId } from '@/game/audio'
import { gameStore } from '@/game/store'
import { EventCharacterOverlay, GameScreen } from './GameScreens'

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

  useEffect(() => {
    const audio = new AudioSystem()
    audioRef.current = audio
    setMuted(audio.muted)
    const canvas = canvasRef.current
    if (canvas) {
      try {
        startGame(canvas)
      } catch {
        setSceneError(true)
        window.__GAME_READY__ = true
      }
    }
    return () => {
      stopGame()
      audio.dispose()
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
    audioRef.current?.setMood(crashing ? 'crash' : celebrating ? 'celebrate' : tension ? 'tension' : 'calm')
  }, [snapshot])

  const playSound = (id: SfxId): void => {
    audioRef.current?.startMusic()
    audioRef.current?.sfx(id)
  }
  const beginAudio = (): void => audioRef.current?.startMusic()

  const onNew = (): void => {
    beginAudio()
    if (gameStore.getSnapshot().branches.length) setConfirmNew(true)
    else gameStore.openOnboarding()
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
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
      if (snapshot.screen === 'event' && ['1', '2', '3'].includes(event.key)) {
        const current = gameStore.getNextEvent()
        const option = current?.options[Number(event.key) - 1]
        const branch = gameStore.getActiveBranch()
        if (current && option && branch) {
          const before = branch.records[branch.records.length - 1]?.after ?? 0
          if (current.kind === 'fixed' || before + option.amount >= 0) {
            if (current.kind === 'optional' && option.amount < 0) navigator.vibrate?.(35)
            playSound(current.kind === 'optional' && option.amount < 0 ? 'win' : 'ui')
            gameStore.choose(current.id, option.id)
          }
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [snapshot, confirmNew])

  const active = snapshot.branches.find((branch) => branch.id === snapshot.activeBranchId)
  const displaySnapshot = snapshot.screen === 'paused' ? { ...snapshot, screen: snapshot.resumeScreen } : snapshot
  const inGame = !['title', 'onboarding'].includes(snapshot.screen)

  return <div className={`app-shell screen-${snapshot.screen}`}>
    <header className="topbar">
      <div className="topbar-brand"><span className="mini-brand"><SparkleMark /></span><strong>小鸡下蛋</strong><span className="demo-badge">纯模拟原型</span></div>
      <div className="topbar-actions">
        {installPrompt && <button className="icon-button labeled" onClick={async () => { await installPrompt.prompt(); await installPrompt.userChoice; setInstallPrompt(null) }} title="安装到主屏幕"><Download size={17} /><span>安装</span></button>}
        {inGame && active?.status === 'playing' && !['map', 'paused'].includes(snapshot.screen) && <button className="icon-button" aria-label="查看发薪月" title="查看旅程日历与心动进度" onClick={() => gameStore.openMap()}><CalendarDays size={19} /></button>}
        <button className="icon-button" aria-label={muted ? '开启声音' : '静音'} title={muted ? '开启声音' : '静音'} onClick={() => { const next = audioRef.current?.toggleMute() ?? false; setMuted(next); if (!next) beginAudio() }}>{muted ? <VolumeX size={19} /> : <Volume2 size={19} />}</button>
        {inGame && snapshot.screen !== 'paused' && <button className="icon-button" aria-label="暂停游戏" title="暂停游戏（Esc）" onClick={() => gameStore.pause()}><Pause size={19} /></button>}
      </div>
    </header>

    <main className="game-layout">
      <section className="scene-pane" aria-label="微缩鸡舍场景">
        <canvas id="game-canvas" ref={canvasRef} aria-hidden="true" />
        <EventCharacterOverlay />
        {sceneError && <div className="scene-fallback"><SparkleMark /><span>当前设备未启用 3D，玩法和账务不受影响</span></div>}
        <div className="scene-caption"><span className="live-dot" />{snapshot.screen === 'title' ? '一只愿望小鸡，等你开局' : active ? `平行世界 · 第 ${active.number} 局` : '2026 年 12 月 · 演示账期'}</div>
        <div className="scene-stamp">PARALLEL<br />DECEMBER</div>
      </section>
      <section className="control-pane"><GameScreen snapshot={displaySnapshot} onNew={onNew} playSound={playSound} /></section>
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
  </div>
}

function SparkleMark() {
  return <span className="sparkle-mark" aria-hidden="true"><span /><span /><span /></span>
}
