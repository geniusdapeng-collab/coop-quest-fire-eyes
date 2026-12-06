import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowDown, BookOpen, CircleCheck, Compass, Egg, Eye, LockKeyhole, Send, Sparkles, Volume2, VolumeX, Wallet, X } from 'lucide-react'
import { trpc } from '@/providers/trpc'
import {
  accessForTab, draftFor, formatComparison, legacyRunId, recordSession, storeDraft, userTurnLabel,
  type Access, type PendingMessage,
} from '@/generative/reflection-session'
import {
  CHOICE_NAMES, POCKET_NAMES, POCKETS, moneyText,
  type Dialogue, type MessageOption, type ProposalCard, type ReflectionView, type Turn,
} from '@contracts/reflection'
import { offerQuote, reflectionCase } from '@contracts/reflection-catalog'
import { discoveredCases, FREE_CASES, returnCard, visionSample, type PlayAction } from '@contracts/reflection-play'
import { trackReflection } from '@/generative/reflection-metrics'
import { ChickGrowth, ClueCard, Collection, EggNotice, Preview, type ApplyPlay } from './ReflectionPlay'
import './reflection.css'

const nodes = {
  entry: '入场仪式', 'entry-check': '入场仪式', funding: '认领模拟资金', budget: '分配三只钱袋',
  surface: '看看这张价签', depth: '看看真正想要什么', 'depth-check': '确认这一层',
  'vision-invite': '生活预演所', 'vision-name': '生活预演所', 'vision-routine': '生活预演所',
  'vision-resources': '生活预演所', 'vision-plan': '生活预演所', 'vision-preview': '生活预演所',
  'vision-budget': '生活预演所', 'vision-memory': '生活预演所',
  decision: '做自己的决定', review: '回看这笔选择', complete: '本局记录',
} as const

function DialogueBubble({ reply }: { reply: Dialogue }) {
  return <article className="rf-bubble rf-role" data-testid="role-message" data-source={reply.source} data-role={reply.role} data-node={reply.node}>
    <div className="rf-speaker"><span>{reply.role === '小鸡' ? <Egg size={18} /> : <Compass size={18} />}</span>
      <strong>{reply.role}</strong>{reply.source === 'model' && <small title={reply.model?.model}>AI 回应</small>}
    </div>
    {reply.text && <p>{reply.text}</p>}{reply.question && <p className="rf-question">{reply.question}</p>}
  </article>
}

function Quotes({ now, future, total }: { now: number; future: number; total: number }) {
  return <dl className="rf-quotes">
    <div><dt>现在付</dt><dd>{moneyText(now)}</dd></div>
    <div><dt>后续锁定</dt><dd>{moneyText(future)}</dd></div>
    <div><dt>总承诺</dt><dd>{moneyText(total)}</dd></div>
  </dl>
}

function WalletSummary({ state }: { state: ReflectionView }) {
  const wallet = state.wallet
  if (!wallet) return <div className="rf-unfunded"><LockKeyhole size={16} />入场对话进行中</div>
  const available = wallet.unassigned + POCKETS.reduce((sum, pocket) => sum + wallet.available[pocket], 0)
  const locked = state.obligations.reduce((sum, charge) => sum + charge.locked, 0)
  const legacyGap = state.obligations.reduce((sum, charge) => sum + charge.amount - charge.locked, 0)
  return <section className="rf-wallet" aria-label="模拟钱袋">
    <div className="rf-wallet-heading"><Wallet size={17}/><span>模拟可用</span><strong data-testid="wallet-available">{moneyText(available)}</strong>
      {locked > 0 && <small>已锁定 <strong data-testid="wallet-locked">{moneyText(locked)}</strong></small>}
    </div>
    <div className="rf-pocket-grid">{POCKETS.map(pocket => <div key={pocket}><span>{POCKET_NAMES[pocket]}</span>
      <strong data-testid={'pocket-' + pocket}>{moneyText(wallet.available[pocket])}</strong>
      {state.obligations.some(item => item.pocket === pocket && item.locked > 0) && <small>含单列待付款</small>}
    </div>)}</div>
    {wallet.unassigned > 0 && <p>待分配 {moneyText(wallet.unassigned)}</p>}
    {legacyGap > 0 && <p>旧局有 {moneyText(legacyGap)} 待处理承诺。新交易采用当前钱袋。</p>}
  </section>
}

function Proposal({ proposal }: { proposal: ProposalCard }) {
  return <section className="rf-proposal" aria-label="待确认提案" data-testid="proposal" data-kind={proposal.kind}>
    <h2><LockKeyhole size={17} />待确认</h2>
    {proposal.kind === 'grant' && <p>领用 <strong>{moneyText(proposal.amount)}</strong> 模拟资金</p>}
    {proposal.kind === 'budget' && <dl className="rf-quotes">{POCKETS.map(pocket => <div key={pocket}>
      <dt>{POCKET_NAMES[pocket]}</dt><dd>{moneyText(proposal.distribution[pocket])}</dd>
    </div>)}</dl>}
    {proposal.kind === 'transfer' && <p>{POCKET_NAMES[proposal.from]} → {POCKET_NAMES[proposal.to]} <strong>{moneyText(proposal.amount)}</strong></p>}
    {proposal.kind === 'choice' && <>
      <p>{CHOICE_NAMES[proposal.choice]}{proposal.quote && ' · ' + proposal.quote.label}</p>
      {proposal.quote ? <>
        <Quotes now={proposal.quote.now} future={proposal.quote.total - proposal.quote.now} total={proposal.quote.total} />
        <small>{proposal.pocket && POCKET_NAMES[proposal.pocket]}{proposal.quote.future.length > 0 && ' · 确认后锁定尾款'}</small>
        {proposal.quote.future.map(charge => <p key={charge.label}>{charge.label} · 确认后 {charge.afterChapters} 章 · {moneyText(charge.amount)}</p>)}
      </> : <small>本次 ¥0{proposal.choice === 'delay' && ' · 下次打开对话时回看'}</small>}
    </>}
  </section>
}

function AnimatedBalance({ final, celebration }: { final: number; celebration: boolean }) {
  const [display, setDisplay] = useState(final)
  useEffect(() => {
    if (!celebration || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const start = performance.now()
    let frame = 0
    function step(time: number) {
      const progress = Math.min(1, (time - start) / 1000)
      setDisplay(Math.round(final * Math.max(0, progress)))
      if (progress < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [celebration, final])
  return <strong className="rf-grant-display"><span aria-hidden="true">{moneyText(celebration ? display : final)}</span>
    <span className="rf-sr-only">{moneyText(final)} 模拟资金已到账</span></strong>
}

function SceneCard({ state, celebration, stopCelebration, earn, busy, act }: {
  state: ReflectionView; celebration: boolean; stopCelebration: () => void; earn: boolean; busy: boolean; act: ApplyPlay
}) {
  const scene = state.scene
  const vision = state.vision
  const quote = scene ? offerQuote(scene.product) : undefined
  const locked = state.obligations.reduce((sum, item) => sum + item.locked, 0)
  const showVision = state.stage.startsWith('vision-') && state.stage !== 'vision-invite'
  return <aside className="rf-stage" aria-label="游戏信息">
    {showVision ? <section className="rf-vision-door">
      <Compass size={22}/><div><h1>生活预演所</h1><small>从「{scene?.product.name ?? '刚才的价签'}」走进来</small></div>
    </section> : !scene ? <section className="rf-hero rf-ceremony">
      <div className="rf-hero-shade" />
      <div className="rf-hero-copy">
        <span className="rf-kicker"><Sparkles size={16}/>小鸡下蛋</span>
        <h1>火眼金睛</h1>
        {state.stage === 'complete'
          ? <><p>这一局的选择都在账本里。</p><small>已支付 {moneyText(state.wallet?.paid ?? 0)} · 已占用 {moneyText(locked)}</small></>
          : state.wallet ? <><p>模拟钱袋已打开</p><AnimatedBalance final={state.wallet.credited} celebration={celebration}/></>
            : <p>小鸡替你守着一只钱袋。</p>}
      </div>
      <img className="rf-ceremony-chick" src="/products/splash-chick.webp" alt="抱着钱袋的小鸡" width="204" height="204" />
      {celebration && <div className="rf-grant-motion">
        <div aria-hidden="true">{Array.from({ length: 10 }, (_, index) => <i key={index} style={{ left: (index + 1) * 9 + '%', animationDelay: index * 35 + 'ms' }}>✦</i>)}</div>
        <button type="button" onClick={stopCelebration}>跳过动画</button>
      </div>}
    </section> : <section className={'rf-hero rf-product' + (scene.image ? ' has-photo' : '')}>
      {scene.image && <img src={scene.image} alt="" className="rf-hero-photo" />}
      <div className="rf-hero-shade"/>
      <div className="rf-hero-copy" data-testid="scene" data-scene={scene.id}>
        <span className="rf-kicker">{scene.category}</span>
        <h1>{scene.title}</h1>
        <p>{scene.product.name}</p>
      </div>
    </section>}
    {scene && state.stage === 'surface' && <ClueCard key={scene.id} scene={scene} source="case" busy={busy} act={act}/>}
    {scene && state.stage === 'vision-invite' && <section className="rf-panel rf-vision-sample">
      <small>先看一幕 · ¥0</small>
      <strong>{visionSample(scene).title}</strong><p>{visionSample(scene).day}</p>
    </section>}
    <ChickGrowth state={state} earn={earn} busy={busy} act={act}/>
    {!showVision && <WalletSummary state={state}/>}
    {scene && quote && !showVision && <section className="rf-panel rf-product-facts" aria-label="商品与动机">
      <h2>{scene.product.name}</h2><Quotes now={quote.now} future={quote.total - quote.now} total={quote.total}/>
      <p>{scene.product.detail}</p>
      <div className="rf-motives">
        <div><strong>此刻想要</strong><span>{state.motive?.status === 'confirmed' && (state.motive.horizon === 'now' || state.motive.tags.includes('即时欲望')) ? state.motive.summary : state.surface ?? '待你表达'}</span></div>
        <div><strong>以后想保留</strong><span>{state.motive?.status === 'confirmed' && (state.motive.horizon === 'long' || state.motive.tags.includes('长期意愿')) ? state.motive.summary : state.motive?.status === 'skipped' ? '这一层先留空' : '待你确认'}</span></div>
      </div>
      {state.motive?.tags.length ? <p className="rf-tags" aria-label={state.motive.status === 'proposed' ? '待确认线索' : '动机线索'}>
        {state.motive.tags.map(tag => <span key={tag}>{tag}</span>)}
      </p> : null}
      <details><summary>同一个目的，还有哪些选择</summary><ul>{scene.alternatives.map(item =>
        <li key={item.id}><strong>{item.name} · {moneyText(offerQuote(item).total)}</strong><small>{item.detail}</small></li>)}</ul>
      </details>
    </section>}
    {vision && showVision && <section className="rf-panel rf-vision" aria-label="生活预演所">
      <h2>生活预演所</h2><p><strong>{vision.title ?? '给想过的日子起个名字'}</strong></p>
      {vision.routine && <p>{vision.routine}</p>}
      {vision.resources && <dl className="rf-vision-resources">
        <div><dt>已有条件</dt><dd>{vision.resources.existing}</dd></div>
        <div><dt>付费能补足</dt><dd>{vision.resources.paid}</dd></div>
        <div><dt>也可以先放着</dt><dd>{vision.resources.optional}</dd></div>
      </dl>}
      {vision.acts && <div className="rf-acts">{([
        ['morning', '早晨'], ['day', '白天'], ['evening', '夜晚'],
      ] as const).map(([key, name]) => <article key={key}><strong>{name}</strong><p>{vision.acts![key]}</p></article>)}</div>}
      {vision.steps && <details open><summary>七天小实验 · ¥0</summary>
        <ol>{vision.steps.map((item, index) => <li key={index}>{item}</li>)}</ol></details>}
    </section>}
    {showVision && <WalletSummary state={state}/>}
    <p className="rf-simulation">这是虚构消费模拟 · 所有支出以游戏账本计入</p>
  </aside>
}

function RecordDrawer({ state, history, loadOlder, more, close }: {
  state: ReflectionView; history: Turn[]; loadOlder: () => void; more: boolean; close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = dialog.current
    node?.showModal()
    return () => node?.close()
  }, [])
  const comparisons = formatComparison(state.decisions)
  return <dialog ref={dialog} className="rf-drawer" aria-label="对话与模拟账本" onCancel={event => { event.preventDefault(); close() }}>
    <header><h2>对话与模拟账本</h2><button type="button" aria-label="关闭记录" onClick={close}><X size={20}/></button></header>
    <div className="rf-drawer-body">
      <details open><summary>模拟账本</summary>
        {state.receipts.length ? <ul>{[...state.receipts].reverse().map(item => <li key={item.id}>
          <span>{item.label}</span><strong>{item.amount > 0 ? '+' : item.amount < 0 ? '−' : ''}{moneyText(Math.abs(item.amount))}</strong>
        </li>)}</ul> : <p>目前还没有交易。</p>}
        {state.obligations.length > 0 && <ul aria-label="后续款">{state.obligations.map(item => <li key={item.id}>
          <span>{item.label} · 第 {item.dueChapter} 案</span><strong>{moneyText(item.locked)} 已锁定</strong>
        </li>)}</ul>}
      </details>
      <details><summary>图鉴与回访 · {discoveredCases(state).length} 枚观察蛋</summary>
        {state.decisions.length > 0 ? <ul>{[...state.decisions].reverse().map(item => <li key={item.receiptId}>
          <span>{item.label} · {CHOICE_NAMES[item.choice]}</span><strong>{moneyText(item.total)}</strong>
        </li>)}</ul> : <p>第一次决定之后会在这里出现。</p>}
        {comparisons.length > 0 && <ul aria-label="两次决定对照">{comparisons.map(({ record, first }) =>
          <li key={record.receiptId}><span>初次 {moneyText(first.total)} · 后来 {moneyText(record.total)}</span><strong>相差 {moneyText(Math.abs(first.total - record.total))}</strong></li>)}</ul>}
        <p>在对话里说「今日一案」即可打开每日题。发现四类交易后，可说「本周组合案」。</p>
        {state.memory && <p>已记愿景「{state.memory.title}」<small> · {state.memory.scope === 'profile' ? '可跨局回想' : '只留本局'}</small></p>}
      </details>
      <details open><summary>完整对话</summary>
        {state.openingReply && <p className="rf-opening-record"><strong>{state.openingReply.role}</strong> {state.openingReply.text} {state.openingReply.question}</p>}
        {more && <button type="button" className="rf-quiet" onClick={loadOlder}>载入更早对话</button>}
        {history.length ? <ol className="rf-record-turns">{history.map(turn => <li key={turn.id}>
          <p><strong>你</strong> {userTurnLabel(turn)}</p>
          <p><strong>{turn.reply.role}</strong> {turn.reply.text} {turn.reply.question}</p>
        </li>)}</ol> : <p>小鸡正在等第一句。</p>}
      </details>
    </div>
  </dialog>
}

export default function ReflectionHome() {
  const { client } = trpc.useUtils()
  const [access, setAccess] = useState(accessForTab)
  const [state, setState] = useState<ReflectionView>()
  const [draft, setDraft] = useState(() => draftFor(access.sessionId))
  const [notice, setNotice] = useState('')
  const [waiting, setWaiting] = useState(false)
  const [initializing, setInitializing] = useState(true)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [collectionOpen, setCollectionOpen] = useState(false)
  const [dialogueOpen, setDialogueOpen] = useState(false)
  const [eggToast, setEggToast] = useState(false)
  const [older, setOlder] = useState<Turn[]>([])
  const [more, setMore] = useState<number>()
  const [celebration, setCelebration] = useState(false)
  const [muted, setMuted] = useState(true)
  const [follow, setFollow] = useState(true)
  const audio = useRef<AudioContext | undefined>(undefined)
  const started = useRef(false)
  const pending = useRef<PendingMessage | undefined>(undefined)
  const loading = useRef(false)
  const anchor = useRef<HTMLDivElement>(null)
  const thread = useRef<HTMLDivElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const eggTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const actionLock = useRef(false)
  const measured = useRef(false)

  function sync(next: ReflectionView, entered: Access, animate = false) {
    const adjusted = { ...entered, sessionId: next.id }
    if (entered.sessionId !== next.id) setAccess(adjusted)
    recordSession(adjusted)
    if (animate && next.wallet?.grantReceipt && state?.wallet?.grantReceipt !== next.wallet.grantReceipt) {
      setCelebration(true)
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => setCelebration(false), 1500)
      playTone('coin')
    }
    if (animate && state) {
      const before = discoveredCases(state).length
      const after = discoveredCases(next).length
      if (after > before) {
        setEggToast(true)
        if (eggTimer.current) clearTimeout(eggTimer.current)
        eggTimer.current = setTimeout(() => setEggToast(false), 3200)
        if (before < 2 && after >= 2) trackReflection('accessory_unlocked')
        if (next.wallet?.grantReceipt === state.wallet?.grantReceipt) playTone('coin')
      }
      if (state.stage !== next.stage) trackReflection('stage_entered', { stage: next.stage, scene: next.scene?.id })
      if (next.wallet?.grantReceipt && next.wallet.grantReceipt !== state.wallet?.grantReceipt) trackReflection('grant_committed')
      if (state.decisions.length < next.decisions.length) trackReflection('decision_committed', { scene: next.scene?.id, outcome: next.decisions.at(-1)?.choice })
    }
    setState(next)
    setOlder([])
    setMore(Math.max(0, next.pastCount - next.recent.length) || undefined)
  }

  async function openSession(entered: Access, fresh = false) {
    if (loading.current) return
    loading.current = true
    setInitializing(true)
    setNotice('')
    try {
      const next = await client.reflection.open.mutate({ ...entered, legacyRunId: fresh ? undefined : legacyRunId(),
        previousSessionId: fresh ? access.sessionId : undefined })
      sync(next, entered)
      if (fresh) setDialogueOpen(false)
      if (!measured.current) {
        measured.current = true
        trackReflection('entry_ready', { stage: next.stage })
      }
      setDraft(draftFor(next.id))
    } catch {
      setNotice('暂时没能打开小鸡的对话。可以重试。')
    } finally {
      loading.current = false
      setInitializing(false)
    }
  }

  useEffect(() => {
    if (!started.current) {
      started.current = true
      trackReflection('session_start')
      void openSession(access)
    }
    return () => {
      if (timer.current) clearTimeout(timer.current)
      if (eggTimer.current) clearTimeout(eggTimer.current)
    }
  // A tab opens its conversation only once. Later sessions are explicit.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (eggToast) trackReflection('egg_visible', { scene: state?.scene?.id ?? FREE_CASES[state?.play?.preview ?? 0] })
  }, [eggToast, state && discoveredCases(state).length])

  useEffect(() => {
    if (!follow) return
    if (thread.current) thread.current.scrollTop = thread.current.scrollHeight
  }, [state?.revision, waiting, follow])

  useEffect(() => {
    function onVisibility() {
      if (document.hidden) { trackReflection('page_hidden'); return }
      trackReflection('page_resume')
      if (loading.current || actionLock.current || !state) return
      void client.reflection.get.mutate(access).then(next => {
        setState(current => current && current.id === next.id && current.revision === next.revision
          ? { ...current, playDay: next.playDay } : current)
      }).catch(() => {
        // Refreshing an already open day is optional; gameplay requests can retry.
      })
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [access, client, !!state])

  const changeDraft = (text: string) => {
    setDraft(text)
    storeDraft(access.sessionId, text)
  }

  function playTone(type: 'hello' | 'coin', enable = false) {
    if (muted && !enable) return
    try {
      const context = audio.current ?? new AudioContext()
      audio.current = context
      void context.resume().catch(() => undefined)
      const notes = type === 'coin' ? [659, 831, 1047] : [392, 494]
      const now = context.currentTime
      for (const [index, note] of notes.entries()) {
        const tone = context.createOscillator()
        const volume = context.createGain()
        const start = now + index * .14
        tone.type = 'sine'; tone.frequency.value = note
        volume.gain.setValueAtTime(.0001, start)
        volume.gain.exponentialRampToValueAtTime(.065, start + .02)
        volume.gain.exponentialRampToValueAtTime(.0001, start + .2)
        tone.connect(volume).connect(context.destination)
        tone.start(start); tone.stop(start + .21)
      }
    } catch { /* Audio support is optional; all milestones have visual labels. */ }
  }

  const openArchive = () => { setHistoryOpen(true) }

  async function interact(action: PlayAction) {
    if (!state || actionLock.current || loading.current) return false
    actionLock.current = true
    setWaiting(true)
    setNotice('')
    try {
      const next = await client.reflection.play.mutate({ ...access, action, expectedRevision: state.revision })
      sync(next, access, true)
      if (action.type === 'compare') {
        trackReflection('alternatives_compared', { scene: action.sceneId, source: action.source })
        if (action.source === 'daily') trackReflection('revisit_card_completed', { scene: action.sceneId })
      }
      if (action.type === 'equip') trackReflection('accessory_equipped')
      if (action.type === 'bookmark') trackReflection('revisit_bookmarked', { scene: action.sceneId })
      if (action.type === 'finish-album') trackReflection('album_completed')
      return true
    } catch {
      try {
        const current = await client.reflection.get.mutate(access)
        sync(current, access, true)
      } catch {
        // A retry starts from the last readable state and never posts a financial action.
      }
      setNotice('这张价签刚才没有更新。请核对后再点一次。')
      return false
    } finally {
      actionLock.current = false
      setWaiting(false)
    }
  }

  async function send(next?: MessageOption, retry = false) {
    if (!state || actionLock.current || loading.current) return
    if (next?.id === 'history') openArchive()
    const text = next ? '' : draft.trim()
    if (!retry && !text && !next) return
    const request = retry ? pending.current : {
      expectedRevision: state.revision, messageId: crypto.randomUUID(),
      text: text || undefined, optionId: next?.id, proposalId: state.proposal?.id,
    }
    if (!request) return
    pending.current = request
    actionLock.current = true
    const sentAt = performance.now()
    setWaiting(true)
    setFollow(true)
    setNotice('')
    try {
      const result = await client.reflection.send.mutate({ ...access, ...request })
      pending.current = undefined
      if (request.text) changeDraft('')
      sync(result, access, true)
      trackReflection('dialogue_resolved', { stage: result.stage, source: result.reply.source, waitMs: Math.round(performance.now() - sentAt) })
      if (!state.stage.startsWith('vision-') && result.stage === 'vision-invite') trackReflection('vision_opened', { scene: result.scene?.id })
      if (result.restartRequested) {
        await openSession({ browserKey: access.browserKey, sessionId: crypto.randomUUID() }, true)
      }
      if (request.text && /^(?:看账本|查看账本|历史|查看历史|看记录|看图鉴)$/.test(request.text)) openArchive()
    } catch {
      try {
        const actual = await client.reflection.get.mutate(access)
        if (actual.recent.some(turn => turn.id === request.messageId)) {
          pending.current = undefined
          if (request.text) changeDraft('')
          sync(actual, access, true)
        } else if (actual.revision !== request.expectedRevision) {
          pending.current = undefined
          sync(actual, access)
          setNotice('另一窗口更新了这份对话。请核对当前卡片后再确认。')
        } else {
          setNotice('这句还没确认成功。可以用原消息重试。')
        }
      } catch {
        setNotice('暂时未能回读。输入保留，可以重试。')
      }
    } finally {
      actionLock.current = false
      setWaiting(false)
    }
  }

  async function loadOlder() {
    if (!more) return
    try {
      const result = await client.reflection.history.mutate({ ...access, before: more })
      setOlder(current => [...result.turns, ...current])
      setMore(result.before)
    } catch { setNotice('更早的消息暂时未能读到。') }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void send()
  }

  const preview = state?.stage === 'entry' && !dialogueOpen ? reflectionCase(FREE_CASES[state.play?.preview ?? 0]) : undefined
  const letterReady = state && returnCard(state, state.playDay).kind === 'letter'
  const last = state?.stage === 'review' ? state.decisions.at(-1) : undefined
  const outcome = last && state?.scene
    ? last.choice === 'alternative' ? state.scene.alternatives.find(item => item.name === last.label)?.detail ?? last.label
      : last.choice === 'buy' ? state.scene.product.detail
      : last.choice === 'delay' ? '这张报价已留待下次比较。'
      : last.choice === 'invest' ? '给长期意愿留了一笔，本局总额没变。'
      : '商品放回了，模拟资金留在钱袋。'
    : undefined

  return <div className="rf-app">
    <header className="rf-top">
      <div className="rf-brand"><span><Eye size={20}/></span><strong>火眼金睛</strong></div>
      <div className="rf-top-actions">
        <button type="button" aria-label={muted ? '开启声音' : '静音'} onClick={() => {
          if (muted) { setMuted(false); playTone('hello', true) }
          else setMuted(true)
        }}>{muted ? <VolumeX size={18}/> : <Volume2 size={18}/>}</button>
        <button type="button" onClick={() => { setNotice(''); setCollectionOpen(true) }} disabled={!state}><Egg size={18}/>{letterReady ? '信封待开' : '图鉴'}</button>
        <button type="button" onClick={openArchive} disabled={!state} aria-label="记录"><BookOpen size={18}/><span className="rf-record-label">记录</span></button>
      </div>
    </header>
    {!state ? <main className="rf-loading">
      <img src="/products/splash-chick.webp" alt="抱着钱袋的小鸡" width="120" height="120"/>
      <h1>火眼金睛</h1>
      {initializing ? <p role="status">小鸡正在摆好第一张价签…</p> : <><p role="alert">{notice}</p>
        <button className="rf-primary" type="button" onClick={() => void openSession(access)}>重试</button></>}
    </main> : preview ? <>
      <Preview scene={preview} state={state} busy={waiting} act={interact} onStory={() => setDialogueOpen(true)} earn={eggToast}/>
      {notice && !collectionOpen && <p className="rf-play-notice" role="alert">{notice}</p>}
    </> : <main className="rf-layout">
      <SceneCard state={state} celebration={celebration} stopCelebration={() => setCelebration(false)} earn={eggToast} busy={waiting} act={interact} />
      <section className="rf-conversation" aria-label="与角色继续对话" data-stage={state.stage}>
        <header><span className="rf-kicker">{nodes[state.stage]}</span><small>{state.paused ? '已暂停' : state.challenge ? (state.challenge.kind === 'daily' ? '今日一案' : '本周组合案') : state.chapter > 0 ? '第 ' + state.chapter + ' 案' : '平行世界'}</small></header>
        <div className="rf-thread" role="log" aria-live="polite" ref={thread} onScroll={event => {
          const el = event.currentTarget
          setFollow(el.scrollHeight - el.scrollTop - el.clientHeight < 80)
        }}>
          {state.recent.slice(-4).map((turn, index, current) => <div key={turn.id} className="rf-turn">
            <p className="rf-bubble rf-user">{userTurnLabel(turn)}</p>
            {index !== current.length - 1 && <DialogueBubble reply={turn.reply}/>}
          </div>)}
          <DialogueBubble reply={state.reply}/>
          {state.proposal && <Proposal proposal={state.proposal}/>}
          {state.receipts.at(-1)?.kind === 'grant' && <p className="rf-inline-note"><CircleCheck size={16}/>模拟资金已到账</p>}
          {waiting && <p className="rf-inline-note" role="status">正在回应……</p>}
          <div ref={anchor}/>
        </div>
        {!follow && <button type="button" className="rf-latest" onClick={() => {
          setFollow(true); anchor.current?.scrollIntoView({ block: 'nearest' })
        }}><ArrowDown size={15}/>回到最新</button>}
        <div className="rf-composer">
          {last && <div className="rf-outcome">
            <span>本次支出 <strong>{moneyText(last.amount)}</strong></span>
            <span className="rf-outcome-summary">{outcome ?? last.label}</span>
            <button type="button" disabled={waiting || state.play?.bookmark?.sceneId === last.sceneId} onClick={() => void interact({ type: 'bookmark', sceneId: last.sceneId })}>
              {state.play?.bookmark?.sceneId === last.sceneId ? '已夹好信封' : '明天再看一面'}
            </button>
          </div>}
          {notice && !collectionOpen && <p className="rf-notice" role="status">{notice}{pending.current && <button type="button" onClick={() => void send(undefined, true)} disabled={waiting}>重试原消息</button>}</p>}
          <div className="rf-quick" aria-label="快捷回复">{state.reply.options.map(option => <button type="button"
            disabled={waiting} key={option.id} className={option.id === 'confirm' || option.id === 'direct' || option.id === 'vision-quick'
              || (state.stage === 'review' && ['skip', 'next'].includes(option.id)) ? 'rf-primary' : ''} onClick={() => void send(option)}>{state.stage === 'review' && option.id === 'skip' ? '下一张价签' : option.label}</button>)}</div>
          {state.stage === 'entry' && <button className="rf-quiet" type="button" disabled={waiting} onClick={() => setDialogueOpen(false)}>回免费价签</button>}
          <form onSubmit={submit}>
            <label htmlFor="reflection-input" className="rf-sr-only">说说你真正想要什么</label>
            <input id="reflection-input" aria-label="说说你想要什么" autoComplete="off" value={draft} maxLength={500}
              placeholder="说说你的想法，也可以说「跳过」" onChange={event => changeDraft(event.target.value)} />
            <button type="submit" aria-label="发送消息" className="rf-primary" disabled={waiting || !draft.trim()}><Send size={18}/></button>
          </form>

        </div>
      </section>
    </main>}
    {eggToast && state && !collectionOpen && !preview && <EggNotice amount={discoveredCases(state).length}/>}
    {collectionOpen && state && <Collection state={state} busy={waiting} earn={eggToast} act={interact}
      notice={notice} close={() => { setNotice(''); setCollectionOpen(false) }}/>}
    {historyOpen && state && <RecordDrawer state={state} history={[...older, ...state.recent]} close={() => setHistoryOpen(false)} loadOlder={() => void loadOlder()} more={!!more}/>}
  </div>
}
