import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { ChevronRight, Eye, Pause, Volume2, VolumeX, X } from 'lucide-react'
import { createCoopScene, type CoopScene, type SceneStats } from '@/game/scene'
import { AudioSystem, type SfxId } from '@/game/audio'
import { createSpeechRecognition, setGenerativeSpeechMuted, stopGenerativeSpeech, type SpeechRecognitionLike } from '@/generative/speech'
import { intentFromText } from '@/generative/intent'
import { cueForScene, visualForScene } from '@/generative/visuals'
import type { FinalSummary, IntentType, InteractionChannel, RunState } from '@contracts/generative'
import { trpc } from '@/providers/trpc'
import { GenerativeFeedback, GenerativePause, GenerativeSettlement, GenerativeShop, GenerativeStart, RoleConversationModal } from './GenerativeScreens'

declare global {
  interface Window {
    __fireRunDebug?: () => { state: RunState | null; screen: string; summary: FinalSummary | null }
    __fireRunStats?: () => SceneStats
    __fireAudioState?: () => ReturnType<AudioSystem['getMusicState']>
    __fireCuePlayback?: () => ReturnType<AudioSystem['getCueState']>
  }
}

type LocalScreen = 'intro' | 'shop' | 'feedback' | 'settlement' | 'paused'

export default function GenerativeHome() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const audioRef = useRef<AudioSystem | null>(null)
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null)
  const versionRef = useRef(0)
  const runRef = useRef<RunState | null>(null)
  const screenRef = useRef<LocalScreen>('intro')
  const [state, setState] = useState<RunState | null>(null)
  const [summary, setSummary] = useState<FinalSummary | null>(null)
  const [screen, setScreen] = useState<LocalScreen>('intro')
  const [selected, setSelected] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [listening, setListening] = useState(false)
  const [muted, setMuted] = useState(false)
  const [showSplash, setShowSplash] = useState(true)
  const [sceneApi, setSceneApi] = useState<CoopScene | null>(null)
  const [sceneError, setSceneError] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [conversationOpen, setConversationOpen] = useState(false)
  const createRun = trpc.fireRun.create.useMutation()
  const act = trpc.fireRun.act.useMutation()
  const prefetch = trpc.fireRun.prefetch.useMutation()

  useEffect(() => { runRef.current = state }, [state])
  useEffect(() => { screenRef.current = screen }, [screen])
  useEffect(() => {
    window.__fireRunDebug = () => ({ state: runRef.current, screen: screenRef.current, summary })
    return () => { delete window.__fireRunDebug }
  }, [summary])

  useEffect(() => {
    const audio = new AudioSystem()
    audioRef.current = audio
    window.__fireAudioState = () => audio.getMusicState()
    window.__fireCuePlayback = () => audio.getCueState()
    setMuted(audio.muted)
    setGenerativeSpeechMuted(audio.muted)
    if (canvasRef.current) {
      try {
        const scene = createCoopScene(canvasRef.current, {
          immersive: () => ['shop', 'feedback'].includes(screenRef.current),
        })
        setSceneApi(scene)
        window.__fireRunStats = () => scene.getStats()
      } catch (error) {
        console.error('Generative scene initialization failed', error)
        setSceneError(true)
        window.__GAME_READY__ = true
      }
    }
    return () => {
      audio.dispose()
      recognitionRef.current?.stop()
      stopGenerativeSpeech()
      setSceneApi(null)
      delete window.__fireRunStats
      delete window.__fireAudioState
      delete window.__fireCuePlayback
    }
  }, [])

  useEffect(() => {
    if (!state) return
    setSelected(state.currentScene.upsells.filter((item) => item.selectedByDefault).map((item) => item.id))
  }, [state?.currentScene.id])

  useEffect(() => {
    if (!state) return
    setNotice(state.generation.notice)
  }, [state?.generation.generatedCount, state?.generation.active])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 3600)
    return () => window.clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    if (screen === 'settlement') setNotice(null)
  }, [screen])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio || !state) return
    audio.setMood(screen === 'settlement' ? 'crash' : state.chapter >= 11 ? 'tension' : state.combo >= 3 ? 'celebrate' : 'calm')
    if (screen === 'shop') audio.playCue(cueForScene(state.currentScene))
  }, [state?.currentScene.id, screen])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (showSplash && (event.code === 'Space' || event.key === 'Enter')) {
        event.preventDefault(); setShowSplash(false); audioRef.current?.startMusic(); return
      }
      if (conversationOpen) {
        if (event.key === 'Escape') { event.preventDefault(); setConversationOpen(false) }
        return
      }
      if (event.key === 'Escape') {
        if (screen === 'paused') setScreen('shop')
        else if (screen !== 'intro' && screen !== 'settlement') setScreen('paused')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [showSplash, screen, conversationOpen])

  async function prefetchRun(runId: string): Promise<void> {
    const version = versionRef.current
    try {
      const response = await prefetch.mutateAsync({ runId })
      if (versionRef.current === version) setState(response.state)
    } catch {
      if (versionRef.current === version) setNotice('后台生成暂时失败，但本地无限副本仍可继续。')
    }
  }

  async function start(salary: number): Promise<void> {
    setBusy(true)
    try {
      const response = await createRun.mutateAsync({ salary })
      versionRef.current += 1
      setState(response.state)
      setSummary(null)
      setScreen('shop')
      void prefetchRun(response.state.id)
    } finally { setBusy(false) }
  }

  async function handleIntent(type: IntentType, channel: InteractionChannel, text?: string): Promise<void> {
    const current = runRef.current
    if (!current || busy) return
    setBusy(true)
    versionRef.current += 1
    if (type === 'chat') {
      setConversationOpen(true)
      const pendingId = `pending-${Date.now()}`
      setState({
        ...current,
        conversation: [...current.conversation, {
          id: pendingId,
          chapter: current.chapter,
          question: text?.trim() || '你为什么推荐这个？',
          answer: '正在组织语言…',
          roleId: current.currentScene.cast[0]?.roleId ?? 'merchant',
          channel,
          suggestions: current.suggestions,
        }],
      })
    } else {
      setConversationOpen(false)
    }
    try {
      const response = await act.mutateAsync({ runId: current.id, type, channel, text, upsellIds: type === 'buy' ? selected : undefined })
      setState(response.state)
      setSummary(response.summary)
      if (type === 'end') setScreen('settlement')
      else if (type === 'resume' || type === 'chat') setScreen('shop')
      else setScreen('feedback')
      if (type !== 'end') void prefetchRun(current.id)
    } catch (error) {
      console.error('Run action failed', error)
      setNotice('这次连接没有成功，请再试一次；当前商品和订单仍然保留。')
      setConversationOpen(false)
      setState((current) => current ? { ...current, conversation: current.conversation.filter((turn) => !turn.id.startsWith('pending-')) } : current)
    } finally { setBusy(false) }
  }

  function handleVoice(): void {
    stopGenerativeSpeech()
    if (listening) { recognitionRef.current?.stop(); setListening(false); return }
    if (!recognitionRef.current) {
      const recognition = createSpeechRecognition()
      if (!recognition) { setNotice('当前浏览器不支持语音识别，可以直接打字或点击下单。'); return }
      recognition.lang = 'zh-CN'
      recognition.interimResults = false
      recognition.continuous = false
      recognition.onresult = (event) => {
        const text = event.results[0][0].transcript
        void handleIntent(intentFromText(text), 'voice', text)
      }
      recognition.onerror = () => { setListening(false); setNotice('这次没有听清，可以再试一次，或者直接打字。') }
      recognition.onend = () => setListening(false)
      recognitionRef.current = recognition
    }
    try { recognitionRef.current.start(); setListening(true) } catch { setNotice('麦克风暂时无法启动，请检查浏览器授权。') }
  }

  const visual = state ? visualForScene(state.currentScene) : null
  return <div className={`app-shell fire-app generative-app screen-${screen} ${visual ? 'immersive has-product-image' : ''}`} style={visual ? { '--event-image': `url("${visual.image}")` } as CSSProperties : undefined}>
    <header className="topbar">
      <div className="topbar-brand"><span className="fire-mini-eye"><Eye size={18} /></span><strong>小鸡下蛋 · 火眼金睛</strong><span className="demo-badge">生成式消费过山车</span></div>
      <div className="topbar-actions">
        <button className="icon-button" aria-label={muted ? '开启声音' : '静音'} onClick={() => { const next = audioRef.current?.toggleMute() ?? false; setMuted(next); setGenerativeSpeechMuted(next); if (!next) audioRef.current?.startMusic() }}>{muted ? <VolumeX size={19} /> : <Volume2 size={19} />}</button>
        {!['intro', 'settlement', 'paused'].includes(screen) && <button className="icon-button" aria-label="暂停游戏" onClick={() => setScreen('paused')}><Pause size={19} /></button>}
      </div>
    </header>
    <main className="game-layout">
      <section className="scene-pane has-product-image" aria-label={visual?.alt ?? '小鸡鸡舍'} style={visual ? { '--event-image': `url("${visual.image}")` } as CSSProperties : undefined}>
        <canvas id="game-canvas" ref={canvasRef} aria-hidden="true" />
        {sceneError && <div className="scene-fallback"><Eye size={22} /><span>当前设备未启用 3D，生成玩法和订单规则不受影响</span></div>}
        <div className="fire-scene-caption"><Eye size={15} /><span>{state ? `第 ${state.chapter} 章 · 快乐连击 × ${state.combo}` : '生成式商城'}</span><strong>不会发生真实购买</strong></div>
        <div className="scene-stamp">INFINITE<br />FIRE EYES</div>
      </section>
      {visual && sceneApi && !sceneError && <GenerativeHeroHotspot scene={sceneApi} playSound={(id) => { audioRef.current?.startMusic(); audioRef.current?.sfx(id) }} />}
      <section className="control-pane">
        {!state && <GenerativeStart onStart={start} busy={busy || createRun.isPending} />}
        {state && screen === 'shop' && <GenerativeShop scene={state.currentScene} selected={selected} onSelect={setSelected} onIntent={handleIntent} busy={busy} listening={listening} onVoice={handleVoice} onOpenConversation={() => setConversationOpen(true)} generationMode={state.currentScene.generationMode} conversation={state.conversation} suggestions={state.suggestions} generation={state.generation} />}
        {state && screen === 'feedback' && <GenerativeFeedback state={state} onContinue={() => setScreen('shop')} />}
        {state && summary && screen === 'settlement' && <GenerativeSettlement state={state} summary={summary} onResume={() => handleIntent('resume', 'click')} onRestart={() => { setState(null); setSummary(null); setScreen('intro') }} />}
      </section>
    </main>
    {conversationOpen && state && <RoleConversationModal scene={state.currentScene} turn={state.conversation.at(-1)?.chapter === state.chapter ? state.conversation.at(-1) : undefined} suggestions={state.suggestions} busy={busy} onClose={() => setConversationOpen(false)} onIntent={handleIntent} />}
    {notice && <div className="toast" role="status"><span>{notice}</span><button aria-label="关闭提示" onClick={() => setNotice(null)}><X size={16} /></button></div>}
    {screen === 'paused' && <GenerativePause onResume={() => setScreen('shop')} onExit={() => { setState(null); setSummary(null); setScreen('intro') }} />}
    {showSplash && <section className="splash-screen fire-splash" aria-label="小鸡下蛋之火眼金睛，生成式商城开屏">
      <img className="splash-art" src="./products/splash-dragon.webp" alt="小鸡护住钱袋，与消费恶龙搏斗" loading="eager" fetchPriority="high" />
      <div className="splash-vignette" />
      <div className="splash-content"><span className="fire-splash-kicker"><Eye size={24} />生成式消费过山车</span><h1><span>小鸡下蛋之</span><strong>火眼金睛</strong></h1><p>先痛快买，<br />再慢慢算。</p><button className="button splash-cta" autoFocus onClick={() => { audioRef.current?.startMusic(); setShowSplash(false) }}>开始无限买买买<ChevronRight size={20} /></button></div>
    </section>}
  </div>
}

function GenerativeHeroHotspot({ scene, playSound }: { scene: CoopScene; playSound: (id: SfxId) => void }) {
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
