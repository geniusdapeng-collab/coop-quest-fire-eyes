import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { BookOpen, Egg, Eye, Pause, Play, Volume2, VolumeX, X } from 'lucide-react'
import { AudioSystem } from '@/game/audio'
import { createSpeechRecognition, setGenerativeSpeechMuted, stopGenerativeSpeech, type SpeechRecognitionLike } from '@/generative/speech'
import { intentFromText } from '@/generative/intent'
import { visualForScene } from '@/generative/visuals'
import {
  eggBalance, equipAccessory, gameDate, isCasebookStorage, readCasebook, recordDiscovery, saveCasebook,
  sortedDiscoveries, trackCasebook, type CasebookProfile, type CaseDiscovery, type DecisionAttempt, type GameCheckpoint,
} from '@/generative/casebook-progress'
import type { FinalSummary, IntentType, InteractionChannel, RunResponse, RunState, SceneSpec } from '@contracts/generative'
import { curatedCases } from '@contracts/casebook'
import { quoteScene } from '@contracts/pricing'
import { trpc } from '@/providers/trpc'
import { CasebookJournal, CasebookLobby, DecorationPreview, type StartCasebook } from './CasebookHub'
import { GenerativeFeedback, GenerativePause, GenerativeSettlement, GenerativeShop, RoleConversationModal } from './GenerativeScreens'

declare global {
  interface Window {
    __fireRunDebug?: () => { state: RunState | null; screen: string; summary: FinalSummary | null }
    __fireAudioState?: () => ReturnType<AudioSystem['getMusicState']>
    __fireCuePlayback?: () => ReturnType<AudioSystem['getCueState']>
  }
}

type LocalScreen = 'intro' | 'shop' | 'feedback' | 'settlement' | 'paused'

export default function GenerativeHome() {
  const [profile, setProfile] = useState(readCasebook)
  const profileRef = useRef(profile)
  const storageWorks = useRef(true)
  const audioRef = useRef<AudioSystem | null>(null)
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null)
  const versionRef = useRef(0)
  const operationBusy = useRef(false)
  const seenInteractive = useRef(false)
  const seenPreview = useRef(false)
  const screenBeforePause = useRef<'shop' | 'feedback'>('shop')
  const runRef = useRef<RunState | null>(null)
  const [state, setState] = useState<RunState | null>(null)
  const [decidedScene, setDecidedScene] = useState<SceneSpec | null>(null)
  const [summary, setSummary] = useState<FinalSummary | null>(null)
  const [screen, setScreen] = useState<LocalScreen>('intro')
  const [selected, setSelected] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [chatBusy, setChatBusy] = useState(false)
  const chatInFlight = useRef(false)
  const [listening, setListening] = useState(false)
  const [muted, setMuted] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [conversationOpen, setConversationOpen] = useState(false)
  const [journalOpen, setJournalOpen] = useState(false)
  const [comparison, setComparison] = useState<CaseDiscovery>()
  const [previewOpen, setPreviewOpen] = useState(false)
  const [previewEligible, setPreviewEligible] = useState(false)
  const createRun = trpc.fireRun.create.useMutation()
  const act = trpc.fireRun.act.useMutation()
  const prefetch = trpc.fireRun.prefetch.useMutation()
  const { client } = trpc.useUtils()

  const showingFeedback = screen === 'feedback' || (screen === 'paused' && screenBeforePause.current === 'feedback')
  const displayedScene = screen === 'settlement' ? null : (showingFeedback ? decidedScene : null) ?? state?.currentScene
  const visual = displayedScene ? visualForScene(displayedScene) : null
  const cue = visual?.cue
  const today = gameDate()
  const previewOffered = screen === 'settlement' && previewEligible && profile.previewDate !== today
  const casebookActive = !!state?.casebook && state.casebook.completedCases < state.casebook.totalCases
  const casebookDone = !!state?.casebook && state.casebook.completedCases >= state.casebook.totalCases
  const showcaseLabel = profile.equipped === 'amber' ? '小鸡已戴上蜜糖扣环' : profile.equipped === 'mint'
    ? '小鸡已戴上薄荷星扣' : `蜜糖扣环 ${Math.min(eggBalance(profile), 2)}/2`

  function updateProfile(transform: (value: CasebookProfile) => CasebookProfile): CasebookProfile {
    const source = storageWorks.current ? readCasebook() : profileRef.current
    const next = transform(source)
    profileRef.current = next
    storageWorks.current = saveCasebook(next)
    setProfile(next)
    return next
  }

  function checkpoint(transform: (value: GameCheckpoint) => GameCheckpoint) {
    const live = runRef.current
    if (!live) return
    updateProfile(current => ({
      ...current,
      checkpoint: transform(current.checkpoint?.runId === live.id ? current.checkpoint : { runId: live.id, screen: 'shop' }),
    }))
  }

  function useResponse(response: RunResponse) {
    runRef.current = response.state
    setState(response.state)
    setSummary(response.summary)
  }

  useEffect(() => {
    window.__fireRunDebug = () => ({ state: runRef.current, screen, summary })
    window.__GAME_READY__ = true
    return () => { delete window.__fireRunDebug }
  }, [screen, summary])

  useEffect(() => {
    const audio = new AudioSystem()
    audioRef.current = audio
    window.__fireAudioState = () => audio.getMusicState()
    window.__fireCuePlayback = () => audio.getCueState()
    setMuted(audio.muted)
    setGenerativeSpeechMuted(audio.muted)
    const current = profileRef.current
    storageWorks.current = saveCasebook(current)
    function syncProfile(event: StorageEvent) {
      if (!isCasebookStorage(event)) return
      const restored = readCasebook()
      profileRef.current = restored
      setProfile(restored)
    }
    window.addEventListener('storage', syncProfile)
    return () => {
      audio.dispose()
      audioRef.current = null
      recognitionRef.current?.stop()
      stopGenerativeSpeech()
      window.removeEventListener('storage', syncProfile)
      delete window.__fireAudioState
      delete window.__fireCuePlayback
    }
  }, [])

  useEffect(() => {
    trackCasebook('landing_view')
    const remaining = Math.max(0, profileRef.current.openedAt + 300_000 - Date.now())
    const timeout = window.setTimeout(() => setPreviewEligible(true), remaining)
    return () => window.clearTimeout(timeout)
  }, [])

  const selectionSceneId = state?.currentScene.id
  useEffect(() => {
    const scene = runRef.current?.currentScene
    const pending = profileRef.current.checkpoint?.pending
    setSelected(pending && pending.scene.id === scene?.id ? pending.selected
      : scene?.upsells.filter(item => item.selectedByDefault).map(item => item.id) ?? [])
  }, [selectionSceneId])

  useEffect(() => {
    if (screen === 'shop' && !seenInteractive.current) {
      seenInteractive.current = true
      trackCasebook('first_interactive')
    }
    if (screen === 'shop' || screen === 'feedback' || screen === 'intro' || screen === 'settlement') {
      window.scrollTo(0, 0)
      document.querySelector('.control-pane')?.scrollTo(0, 0)
    }
  }, [screen])

  useEffect(() => {
    if (previewOffered && !seenPreview.current) {
      seenPreview.current = true
      trackCasebook('ad_offer_seen', { simulated: true })
    }
  }, [previewOffered])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio || !state) return
    audio.setMood(screen === 'settlement' ? 'calm' : state.chapter >= 11 ? 'tension' : state.combo >= 3 ? 'celebrate' : 'calm')
    if (screen === 'shop' && cue) audio.playCue(cue)
    else audio.stopCue()
  }, [state?.currentScene.id, screen, cue])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== 'Escape' || conversationOpen || journalOpen || previewOpen) return
      if (screen === 'paused') setScreen(screenBeforePause.current)
      if (screen === 'shop' || screen === 'feedback') {
        screenBeforePause.current = screen
        setScreen('paused')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [screen, conversationOpen, journalOpen, previewOpen])

  function returnHome() {
    versionRef.current += 1
    runRef.current = null
    setState(null)
    setSummary(null)
    setDecidedScene(null)
    setConversationOpen(false)
    setNotice(storageWorks.current ? null : '浏览器未能保存调查记录。请保持此标签页开启。')
    setScreen('intro')
  }

  async function prefetchRun(runId: string) {
    const version = versionRef.current
    try {
      const response = await prefetch.mutateAsync({ runId })
      const current = runRef.current
      if (versionRef.current === version && current?.id === runId && response.state.revision >= current.revision) useResponse(response)
    } catch (error) {
      console.warn('Unable to prefetch scenes', error)
    }
  }

  async function start(options: StartCasebook = {}) {
    if (operationBusy.current) return
    operationBusy.current = true
    versionRef.current += 1
    setBusy(true)
    setNotice(null)
    setJournalOpen(false)
    audioRef.current?.startMusic()
    try {
      const response = await createRun.mutateAsync({
        salary: options.salary && options.salary >= 1000 && options.salary <= 1_000_000 ? options.salary : 6000,
        playMode: options.infinite ? 'infinite' : 'casebook',
        casebookId: options.book,
        casebookDate: options.date ?? gameDate(),
        replayCaseId: options.replay,
      })
      useResponse(response)
      updateProfile(current => ({ ...current, checkpoint: { runId: response.state.id, screen: 'shop', sceneId: response.state.currentScene.id, chapter: response.state.chapter } }))
      setDecidedScene(null)
      setScreen('shop')
      trackCasebook('challenge_started', { book: options.replay ? 'replay' : options.book ?? 'infinite' })
      void prefetchRun(response.state.id)
    } catch (error) {
      console.warn('Unable to start a game', error)
      setNotice('没能打开价签。点击「翻开第一张价签」再试一次。')
    } finally {
      operationBusy.current = false
      setBusy(false)
    }
  }

  function showEvidence(scene: SceneSpec) {
    if (profileRef.current.checkpoint?.evidenceSceneId === scene.id) return
    checkpoint(value => ({ ...value, evidenceSceneId: scene.id }))
    trackCasebook('evidence_revealed', { topic: scene.caseInfo?.topic ?? 'general', chapter: scene.chapter })
  }

  function applyConfirmedDecision(response: RunResponse, attempt: DecisionAttempt) {
    const committed = response.state.feedback?.decision
    if (!committed || committed.sceneId !== attempt.scene.id || committed.type !== attempt.type) return false
    const upsellLabels = response.state.orders.find(order => order.id === committed.orderId)?.upsellLabels
    const comparison = quoteScene(attempt.scene, attempt.selected)
    const bought = attempt.type === 'buy'
    const previous = profileRef.current
    const next = updateProfile(current => {
      const previousCheckpoint = current.checkpoint?.runId === response.state.id ? current.checkpoint : undefined
      const reviewed = attempt.reviewed || (attempt.scene.caseInfo && Object.hasOwn(current.discoveries, attempt.scene.caseInfo.caseId))
      let result = reviewed ? recordDiscovery(current, attempt.scene, {
        action: attempt.type, now: committed.amount, upsellLabels, future: bought ? comparison.futureTotal : 0,
        total: committed.amount + (bought ? comparison.futureTotal : 0),
      }) : current
      if (!result.accessories.includes('amber') && eggBalance(result) >= 2) result = equipAccessory(result, 'amber')
      return {
        ...result,
        checkpoint: {
          ...previousCheckpoint, runId: response.state.id, sceneId: response.state.currentScene.id,
          screen: 'feedback', chapter: attempt.scene.chapter, confirmedScene: attempt.scene, pending: undefined,
          judgments: (previousCheckpoint?.judgments ?? 0) + (attempt.reviewed && attempt.scene.caseInfo ? 1 : 0),
        },
      }
    })
    if (Object.keys(next.discoveries).length > Object.keys(previous.discoveries).length) trackCasebook('reward_granted', { source: 'discovery' })
    if (!previous.equipped && next.equipped) trackCasebook('cosmetic_equipped', { item: next.equipped })
    setDecidedScene(attempt.scene)
    setScreen('feedback')
    return true
  }

  async function restore() {
    const saved = profileRef.current.checkpoint
    if (operationBusy.current || !saved) return
    operationBusy.current = true
    versionRef.current += 1
    setBusy(true)
    setNotice(null)
    try {
      const response = await client.fireRun.get.query({ runId: saved.runId })
      useResponse(response)
      const recovered = saved.pending && applyConfirmedDecision(response, saved.pending)
      if (!recovered) {
        const feedbackScene = response.state.feedback?.decision?.sceneId
        const keepFeedback = saved.screen === 'feedback' && saved.confirmedScene?.id === feedbackScene
        setDecidedScene(keepFeedback ? saved.confirmedScene ?? null : null)
        const restored = response.state.status === 'settled' ? 'settlement' : keepFeedback ? 'feedback' : 'shop'
        setScreen(restored)
        checkpoint(value => ({ ...value, screen: restored, sceneId: response.state.currentScene.id, chapter: keepFeedback ? saved.confirmedScene?.chapter : response.state.chapter }))
      }
      trackCasebook('resume_result', { result: response.persistence === 'memory' ? 'memory' : 'success' })
      if (response.persistence === 'memory') setNotice('这一局暂存在服务进程中。图鉴保存在此浏览器。')
      audioRef.current?.startMusic()
    } catch (error) {
      console.warn('Unable to resume saved game', error)
      trackCasebook('resume_result', { result: 'unavailable' })
      setNotice('暂时找不到这局。可以再试一次，或翻一张新的价签。图鉴仍保存在本机。')
    } finally {
      operationBusy.current = false
      setBusy(false)
    }
  }

  async function chat(current: RunState, channel: InteractionChannel, text?: string) {
    if (chatInFlight.current) return
    const version = versionRef.current
    chatInFlight.current = true
    setChatBusy(true)
    setConversationOpen(true)
    const pendingId = `pending-${Date.now()}`
    setState({
      ...current,
      conversation: [...current.conversation, {
        id: pendingId, chapter: current.chapter, question: text?.trim() || '你为什么推荐这个？',
        answer: '正在组织语言…', roleId: current.currentScene.cast[0]?.roleId ?? 'merchant',
        channel, suggestions: current.suggestions,
      }],
    })
    try {
      const response = await act.mutateAsync({
        runId: current.id, sceneId: current.currentScene.id, type: 'chat', channel, text, upsellIds: selected,
      })
      if (version === versionRef.current) useResponse(response)
    } catch (error) {
      console.warn('Unable to get a role reply', error)
      if (version === versionRef.current) {
        setState(runRef.current)
        setConversationOpen(false)
        setNotice('角色这次没接上。价签和下单仍然可用。')
      }
    } finally {
      chatInFlight.current = false
      setChatBusy(false)
    }
  }

  async function handleIntent(type: IntentType, channel: InteractionChannel, text?: string) {
    const current = runRef.current
    if (!current || operationBusy.current) return
    if (type === 'chat') return chat(current, channel, text)
    operationBusy.current = true
    versionRef.current += 1
    setBusy(true)
    setNotice(null)
    setConversationOpen(false)
    let attempt: DecisionAttempt | undefined
    if (type === 'buy' || type === 'skip') {
      const prior = profileRef.current.checkpoint?.pending
      attempt = prior?.scene.id === current.currentScene.id ? prior : {
        id: crypto.randomUUID(), scene: current.currentScene, type,
        reviewed: profileRef.current.checkpoint?.evidenceSceneId === current.currentScene.id,
        selected, channel, text,
      }
      if (attempt.type !== type) {
        setNotice('上一笔选择仍待确认，请先重试刚才的选择。')
        operationBusy.current = false
        setBusy(false)
        return
      }
      const chosen = attempt
      checkpoint(value => ({ ...value, pending: chosen }))
    }
    try {
      const response = await act.mutateAsync({
        runId: current.id, sceneId: current.currentScene.id, actionId: attempt?.id, type,
        channel: attempt?.channel ?? channel, text: attempt ? attempt.text : text,
        upsellIds: type === 'buy' ? attempt?.selected ?? selected : undefined,
      })
      useResponse(response)
      if (attempt && applyConfirmedDecision(response, attempt)) {
        trackCasebook('decision_committed', { type, chapter: current.chapter, channel })
        if (response.state.casebook?.completedCases === response.state.casebook?.totalCases && current.casebook) {
          trackCasebook('challenge_completed', { book: current.casebook.id })
        }
      } else {
        const nextScreen = type === 'end' || response.state.status === 'settled' ? 'settlement' : 'shop'
        if (nextScreen === 'settlement') trackCasebook('settlement_view')
        setScreen(nextScreen)
        checkpoint(value => ({ ...value, pending: undefined, screen: nextScreen, sceneId: response.state.currentScene.id, chapter: response.state.chapter }))
      }
      if (type !== 'end') void prefetchRun(current.id)
    } catch (error) {
      console.warn('Unable to commit a game choice', error)
      try {
        const actual = await client.fireRun.get.query({ runId: current.id })
        useResponse(actual)
        if (attempt && applyConfirmedDecision(actual, attempt)) return
        if (actual.state.currentScene.id !== current.currentScene.id) {
          checkpoint(value => ({ ...value, pending: undefined, screen: 'shop', sceneId: actual.state.currentScene.id, chapter: actual.state.chapter }))
          setScreen('shop')
          setNotice('另一个窗口已更新这局。这里已显示最新的一案。')
          return
        }
      } catch {
        // Preserve the same action ID so another attempt cannot duplicate an order.
      }
      setNotice('这次连接没有成功。可重试刚才的动作。')
    } finally {
      operationBusy.current = false
      setBusy(false)
    }
  }

  function handleVoice() {
    stopGenerativeSpeech()
    if (listening) { recognitionRef.current?.stop(); setListening(false); return }
    if (!recognitionRef.current) {
      const recognition = createSpeechRecognition()
      if (!recognition) { setNotice('当前浏览器不支持语音识别，可以直接打字或点击下单。'); return }
      recognition.lang = 'zh-CN'
      recognition.interimResults = false
      recognition.continuous = false
      recognition.onerror = () => { setListening(false); setNotice('这次没有听清，可以再试一次，或者直接打字。') }
      recognition.onend = () => setListening(false)
      recognitionRef.current = recognition
    }
    recognitionRef.current.onresult = (event) => {
      const text = event.results[0][0].transcript
      void handleIntent(intentFromText(text), 'voice', text)
    }
    try { recognitionRef.current.start(); setListening(true) } catch { setNotice('麦克风暂时无法启动，请检查浏览器授权。') }
  }

  function nextCase() {
    setScreen('shop')
    setDecidedScene(null)
    checkpoint(value => ({ ...value, screen: 'shop', chapter: runRef.current?.chapter, confirmedScene: undefined, evidenceSceneId: undefined }))
  }

  function openJournal(discovery?: CaseDiscovery) {
    setComparison(discovery)
    setJournalOpen(true)
  }

  function practice() {
    const topics = new Set(sortedDiscoveries(profileRef.current).map(item => item.topic))
    const next = curatedCases.find(item => !topics.has(item.topic))
    void start(next ? { replay: next.id } : { book: 'daily' })
  }

  const imageStyle = visual?.src ? { '--event-image': `url("${visual.src}")` } as CSSProperties : undefined
  const lastDiscovery = sortedDiscoveries(profile)[0]
  return <div className={`app-shell fire-app generative-app casebook-app screen-${screen}${state ? ' immersive' : ''}${visual?.src ? ' has-product-image' : ''}`} style={imageStyle}>
    <header className="topbar">
      <div className="topbar-brand"><span className="fire-mini-eye"><Eye size={18} /></span><strong>火眼金睛</strong></div>
      <div className="topbar-actions">
        <button className="casebook-egg-button" aria-label="图鉴与装扮" onClick={() => openJournal()}><Egg size={18} /><span>{eggBalance(profile)}</span><BookOpen size={15} /></button>
        <button className="icon-button" aria-label={muted ? '开启声音' : '静音'} onClick={() => { const next = audioRef.current?.toggleMute() ?? false; setMuted(next); setGenerativeSpeechMuted(next); if (!next) audioRef.current?.startMusic() }}>{muted ? <VolumeX size={19} /> : <Volume2 size={19} />}</button>
        {(screen === 'shop' || screen === 'feedback') && <button className="icon-button" aria-label="暂停游戏" onClick={() => { screenBeforePause.current = screen; setScreen('paused') }}><Pause size={19} /></button>}
      </div>
    </header>
    {!state ? <CasebookLobby profile={profile} busy={busy} onStart={start} onResume={restore} onJournal={() => openJournal()} onPractice={practice} notice={notice} /> :
      <main className="game-layout">
        <section className={`scene-pane${visual?.src ? ' has-product-image' : ' neutral-product-scene'}`} aria-label={visual?.alt ?? '模拟交易展示'}>
          <div className="fire-scene-caption"><Eye size={15} /><span>{screen === 'settlement' ? '调查结算' : `第 ${displayedScene?.chapter ?? state.chapter} 案`}</span><strong>模拟交易</strong></div>
        </section>
        <section className="control-pane">
          {screen === 'shop' && <GenerativeShop
            scene={state.currentScene} selected={selected} onSelect={setSelected} onIntent={handleIntent}
            busy={busy} listening={listening} onVoice={handleVoice} onOpenConversation={() => setConversationOpen(true)}
            generationMode={state.currentScene.generationMode} conversation={state.conversation} suggestions={state.suggestions}
            generation={state.generation} onEvidence={showEvidence}
            evidenceSeen={profile.checkpoint?.evidenceSceneId === state.currentScene.id} showcaseLabel={showcaseLabel}
            progress={state.casebook && casebookActive ? { current: state.casebook.completedCases + 1, total: state.casebook.totalCases } : undefined}
            wallet={casebookActive ? { cash: state.cash, reserve: profile.checkpoint?.reserve ?? 0, outstanding: state.futureCharges.reduce((sum, charge) => sum + charge.amount, 0) } : undefined}
            onReserveChange={reserve => checkpoint(value => ({ ...value, reserve }))}
          />}
          {screen === 'feedback' && <GenerativeFeedback state={state} onContinue={nextCase} showcaseLabel={showcaseLabel}
            onSettle={casebookDone ? () => void handleIntent('end', 'click') : undefined}
            judgments={profile.checkpoint?.judgments}
            onShowcase={() => openJournal()} />}
          {screen === 'settlement' && summary && <>
            <GenerativeSettlement state={state} summary={summary} onResume={() => void handleIntent('resume', 'click')} onRestart={returnHome}
              onExit={returnHome} showcaseLabel={showcaseLabel}
              onReplay={lastDiscovery ? () => void start({ replay: lastDiscovery.caseId }) : undefined}
              onCompare={lastDiscovery ? () => openJournal(lastDiscovery) : undefined}
              tomorrow={lastDiscovery ? {
                productName: lastDiscovery.productName,
                pinned: profile.pinnedCase?.caseId === lastDiscovery.caseId,
                onPin: () => {
                  updateProfile(value => ({ ...value, pinnedCase: { caseId: lastDiscovery.caseId, pinnedOn: gameDate() } }))
                  trackCasebook('case_pinned', { topic: lastDiscovery.topic })
                },
              } : undefined} />
            {previewOffered && <div className="casebook-offer"><button className="button ghost" onClick={() => { updateProfile(value => ({ ...value, previewDate: today })); trackCasebook('ad_opt_in', { simulated: true }); setPreviewOpen(true) }}><Play size={16} />预览小鸡装扮</button></div>}
          </>}
        </section>
      </main>}
    {conversationOpen && state && <RoleConversationModal scene={state.currentScene} turn={state.conversation.at(-1)?.chapter === state.chapter ? state.conversation.at(-1) : undefined} suggestions={state.suggestions} busy={chatBusy || busy} onClose={() => setConversationOpen(false)} onIntent={handleIntent} />}
    {notice && state && <div className="toast" role="status"><span>{notice}</span><button aria-label="关闭提示" onClick={() => setNotice(null)}><X size={16} /></button></div>}
    {screen === 'paused' && <GenerativePause onResume={() => setScreen(screenBeforePause.current)} onExit={returnHome} />}
    {journalOpen && <CasebookJournal profile={profile} focus={comparison} onFocus={setComparison} onClose={() => setJournalOpen(false)} onReplay={caseId => void start({ replay: caseId })}
      onEquip={id => { const old = profileRef.current.equipped; const next = updateProfile(value => equipAccessory(value, id)); if (next.equipped !== old) trackCasebook('cosmetic_equipped', { item: id }) }} />}
    {previewOpen && <DecorationPreview onComplete={() => trackCasebook('ad_completed', { simulated: true })} onClose={finished => {
      if (!finished) trackCasebook('ad_cancelled', { simulated: true })
      setPreviewOpen(false)
    }} />}
  </div>
}
