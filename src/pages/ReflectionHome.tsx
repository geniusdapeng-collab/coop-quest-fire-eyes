import { useEffect, useRef, useState, type FormEvent } from 'react'
import { BookOpen, CircleCheck, Compass, Egg, Eye, LockKeyhole, Menu, Send, Volume2, VolumeX, Wallet, X } from 'lucide-react'
import { trpc } from '@/providers/trpc'
import {
  accessForTab, draftFor, formatComparison, legacyRunId, recordSession, storeDraft, userTurnLabel,
  type Access, type PendingMessage,
} from '@/generative/reflection-session'
import {
  CHOICE_NAMES, POCKET_NAMES, POCKETS, moneyText, transferMoves,
  type Dialogue, type MessageOption, type ProposalCard, type ReflectionView, type Turn,
} from '@contracts/reflection'
import { offerQuote, reflectionCase, REFLECTION_CASES } from '@contracts/reflection-catalog'
import { discoveredCases, FREE_CASES, returnCard, visionSample, type PlayAction } from '@contracts/reflection-play'
import { trackReflection } from '@/generative/reflection-metrics'
import { ClueCard, Collection, EggNotice, PlayDialog, Preview, type ApplyPlay } from './ReflectionPlay'
import './reflection.css'

const nodes = {
  entry: '和小鸡聊一句', 'entry-check': '看看小鸡有没有听懂', funding: '领模拟金', budget: '分好三只钱袋',
  surface: '这件怎么选', depth: '看看真正想要什么', 'depth-check': '确认这一层',
  'vision-invite': '生活预演所', 'vision-name': '生活预演所', 'vision-routine': '生活预演所',
  'vision-resources': '生活预演所', 'vision-plan': '生活预演所', 'vision-preview': '生活预演所',
  'vision-budget': '生活预演所', 'vision-memory': '生活预演所',
  decision: '选一种做法', review: '这案完成', complete: '本局记录',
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
  if (!wallet) return null
  const available = wallet.unassigned + POCKETS.reduce((sum, pocket) => sum + wallet.available[pocket], 0)
  const locked = state.obligations.reduce((sum, charge) => sum + charge.locked, 0)
  const legacyGap = state.obligations.reduce((sum, charge) => sum + charge.amount - charge.locked, 0)
  return <details className="rf-wallet">
    <summary><Wallet size={17}/>钱袋 <strong data-testid="wallet-available">{moneyText(available)}</strong>
      {locked > 0 && <small>另锁 <strong data-testid="wallet-locked">{moneyText(locked)}</strong></small>}
    </summary>
    <div className="rf-pocket-grid">{POCKETS.map(pocket => <div key={pocket}><span>{POCKET_NAMES[pocket]}</span>
      <strong data-testid={'pocket-' + pocket}>{moneyText(wallet.available[pocket])}</strong>
    </div>)}</div>
    {wallet.unassigned > 0 && <p>待分配 {moneyText(wallet.unassigned)}</p>}
    {legacyGap > 0 && <p>旧局有 {moneyText(legacyGap)} 待处理承诺。新交易采用当前钱袋。</p>}
  </details>
}

const proposalTitles: Record<ProposalCard['kind'], string> = {
  grant: '领用这笔模拟金', budget: '核对分法', transfer: '核对转袋', choice: '核对这笔选择',
}

function Proposal({ proposal }: { proposal: ProposalCard }) {
  return <section className="rf-proposal" aria-label="待确认提案" data-testid="proposal" data-kind={proposal.kind}>
    <h2><LockKeyhole size={17} />{proposalTitles[proposal.kind]}</h2>
    {proposal.kind === 'grant' && <p>领用 <strong>{moneyText(proposal.amount)}</strong> 模拟资金</p>}
    {proposal.kind === 'budget' && <dl className="rf-quotes">{POCKETS.map(pocket => <div key={pocket}>
      <dt>{POCKET_NAMES[pocket]}</dt><dd>{moneyText(proposal.distribution[pocket])}</dd>
    </div>)}</dl>}
    {proposal.kind === 'transfer' && <>
      {proposal.purchase && <p>{proposal.purchase.quote.label}总价 <strong>{moneyText(proposal.purchase.quote.total)}</strong>，{POCKET_NAMES[proposal.to]}还差 <strong>{moneyText(transferMoves(proposal).reduce((sum, move) => sum + move.amount, 0))}</strong>。</p>}
      <ul className="rf-transfer-routes">{transferMoves(proposal).map(move => <li key={move.from}>{POCKET_NAMES[move.from]} → {POCKET_NAMES[proposal.to]} <strong>{moneyText(move.amount)}</strong></li>)}</ul>
      {proposal.purchase && <p>转好后再核对购买金额。</p>}
    </>}
    {proposal.kind === 'choice' && <>
      <p>{CHOICE_NAMES[proposal.choice]}{proposal.quote && ' · ' + proposal.quote.label}</p>
      {proposal.quote ? <>
        {proposal.quote.total > proposal.quote.now
          ? <Quotes now={proposal.quote.now} future={proposal.quote.total - proposal.quote.now} total={proposal.quote.total} />
          : <p><strong>本次 {moneyText(proposal.quote.now)}</strong> · 无后续扣款</p>}
        {proposal.quote.total > 0 && <small>{proposal.pocket && POCKET_NAMES[proposal.pocket]}{proposal.quote.future.length > 0 && ' · 确认后锁定尾款'}</small>}
        {proposal.quote.future.map(charge => <p key={charge.label}>{charge.label} · 确认后 {charge.afterChapters} 章 · {moneyText(charge.amount)}</p>)}
      </> : <small>本次 ¥0{proposal.choice === 'delay' && ' · 下次打开对话时回看'}</small>}
    </>}
  </section>
}

function CurrentScene({ state, busy, act }: { state: ReflectionView; busy: boolean; act: ApplyPlay }) {
  const scene = state.scene
  const vision = state.vision
  const showVision = state.stage.startsWith('vision-') && state.stage !== 'vision-invite'
  if (showVision) return <section className="rf-panel rf-vision" aria-label="生活预演所">
    <h2>{vision?.title ?? '生活预演所'}</h2>
    {vision?.acts ? <p><strong>先试 · ¥0</strong>　{vision.acts.evening}</p> : vision?.routine && <p>{vision.routine}</p>}
    {vision?.resources && <details><summary>要用到什么</summary><dl className="rf-vision-resources">
      <div><dt>已有条件</dt><dd>{vision.resources.existing}</dd></div>
      <div><dt>付费能补足</dt><dd>{vision.resources.paid}</dd></div>
      <div><dt>也可以先放着</dt><dd>{vision.resources.optional}</dd></div>
    </dl></details>}
    {vision?.acts && <details><summary>看完整三幕</summary><div className="rf-acts">{([
      ['morning', '早晨'], ['day', '白天'], ['evening', '夜晚'],
    ] as const).map(([key, name]) => <article key={key}><strong>{name}</strong><p>{vision.acts![key]}</p></article>)}</div></details>}
    {vision?.steps && <details><summary>七天小实验 · ¥0</summary>
      <ol>{vision.steps.map((item, index) => <li key={index}>{item}</li>)}</ol></details>}
  </section>
  if (!scene) return null
  const quote = offerQuote(scene.product)
  return <>
    <section className="rf-hero rf-product">
      {scene.image && <img src={scene.image} alt="" className="rf-hero-photo"/>}
      <div className="rf-hero-shade"/>
      <div className="rf-hero-copy" data-testid="scene" data-scene={scene.id}>
        {state.chapter === 1 && state.openingSceneIndex === state.sceneIndex && <small>接着刚才的价签</small>}
        <h2>{scene.product.name}</h2><p>{moneyText(quote.total)} <small>模拟总价</small></p>
      </div>
    </section>
    {state.stage === 'vision-invite' && <section className="rf-panel rf-vision-sample">
      <strong>先试一幕 · ¥0</strong><p>{visionSample(scene).day}</p>
    </section>}
    {state.stage === 'surface' && !state.paused && <details className="rf-inline-details rf-investigate" onToggle={event => {
      if (event.currentTarget.open) trackReflection('card_revealed', { scene: scene.id, source: 'case' })
    }}>
      <summary>先翻线索</summary>
      <ClueCard key={scene.id} scene={scene} source="case" busy={busy} act={act} startOpen initialAnswer={state.play?.findings[scene.id]}/>
    </details>}
  </>
}

const mainOptionIds: Partial<Record<ReflectionView['stage'], string[]>> = {
  surface: ['buy', 'alternatives', 'pass'],
  decision: ['buy', 'alternatives', 'pass'],
  review: ['skip', 'next'],
  'vision-invite': ['vision-quick', 'decide'],
}

function mainOptions(state: ReflectionView) {
  const options = state.reply.options
  if (state.paused) return options.filter(option => option.id === 'resume')
  if (state.proposal) return options.filter(option => option.id === 'confirm' ||
    (state.proposal?.kind === 'transfer' && state.proposal.purchase && option.id === 'alternatives'))
  const offers = options.filter(option => option.id.startsWith('offer:'))
  if (offers.length) return offers
  const preferred = mainOptionIds[state.stage]
  const selected = preferred ? options.filter(option => preferred.includes(option.id)) : []
  if (selected.length || !options.length) return selected
  if (state.stage.startsWith('vision-')) return options.filter((option, index) => index === 0 || option.id === 'back')
  return options.slice(0, state.stage === 'entry' || state.stage === 'depth' ? 3 : 2)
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
      <details><summary>完整对话</summary>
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
  const [menuOpen, setMenuOpen] = useState(false)
  const [composeOpen, setComposeOpen] = useState(false)
  const [dialogueOpen, setDialogueOpen] = useState(false)
  const [eggToast, setEggToast] = useState(false)
  const [older, setOlder] = useState<Turn[]>([])
  const [more, setMore] = useState<number>()
  const [muted, setMuted] = useState(true)
  const audio = useRef<AudioContext | undefined>(undefined)
  const started = useRef(false)
  const pending = useRef<PendingMessage | undefined>(undefined)
  const loading = useRef(false)
  const input = useRef<HTMLInputElement>(null)
  const eggTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const actionLock = useRef(false)
  const measured = useRef(false)

  function sync(next: ReflectionView, entered: Access, animate = false) {
    const adjusted = { ...entered, sessionId: next.id }
    if (entered.sessionId !== next.id) setAccess(adjusted)
    recordSession(adjusted)
    if (animate && next.wallet?.grantReceipt && state?.wallet?.grantReceipt !== next.wallet.grantReceipt) {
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
      if (eggTimer.current) clearTimeout(eggTimer.current)
    }
  // A tab opens its conversation only once. Later sessions are explicit.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (eggToast) trackReflection('egg_visible', { scene: state?.scene?.id ?? FREE_CASES[state?.play?.preview ?? 0] })
  }, [eggToast, state && discoveredCases(state).length])

  useEffect(() => {
    if (state) window.scrollTo({ top: 0 })
  }, [state?.stage, state?.scene?.id, state?.play?.preview])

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
    setNotice('')
    try {
      const result = await client.reflection.send.mutate({ ...access, ...request })
      pending.current = undefined
      if (request.text) changeDraft('')
      setComposeOpen(next?.id === 'edit' || next?.id === 'review-yes')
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

  const choices = state ? mainOptions(state) : []
  const optional = state?.reply.options.filter(option => !choices.some(choice => choice.id === option.id)) ?? []
  const ordinaryCase = state?.stage === 'surface' && !state.paused && state.reply.options.some(option => option.id === 'product')
  const wantsText = !!state && ['vision-name', 'vision-routine', 'vision-resources', 'vision-plan'].includes(state.stage)
  const showInput = composeOpen || wantsText || !!draft
  const canBookmark = !!last && state?.play?.bookmark?.sceneId !== last.sceneId
  const reviewReply = !!last && state?.recent.at(-1)?.receiptId !== last.receiptId
  const showReply = !!state && (state.paused || (!state.proposal && !ordinaryCase && (!last || showInput || reviewReply)))

  function showStory() {
    setMenuOpen(false)
    setDialogueOpen(true)
  }

  function showCollection() {
    setNotice('')
    setMenuOpen(false)
    setCollectionOpen(true)
  }

  function renderChoice(option: MessageOption, featured = false) {
    const offer = option.id.startsWith('offer:') ? state?.scene?.alternatives.find(item => 'offer:' + item.id === option.id) : undefined
    const label = offer ? moneyText(offerQuote(offer).total) + ' · ' + offer.name
      : option.id === 'alternatives' ? '换个办法'
      : state?.stage === 'review' && option.id === 'skip' ? '下一张价签' : option.label
    return <button type="button" disabled={waiting} key={option.id} className={featured ? 'rf-primary' : ''}
      onClick={() => void send(option)}>{label}</button>
  }

  return <div className="rf-app">
    <header className="rf-top">
      <div className="rf-brand"><span><Eye size={20}/></span><strong>火眼金睛</strong></div>
      <div className="rf-top-actions">
        {letterReady && <button type="button" onClick={showCollection}>信封待开</button>}
        <button type="button" onClick={() => setMenuOpen(true)} disabled={!state}><Menu size={18}/>菜单</button>
      </div>
    </header>
    {!state ? <main className="rf-loading">
      <img src="/products/splash-chick.webp" alt="抱着钱袋的小鸡" width="120" height="120"/>
      <h1>火眼金睛</h1>
      {initializing ? <p role="status">小鸡正在摆好第一张价签…</p> : <><p role="alert">{notice}</p>
        <button className="rf-primary" type="button" onClick={() => void openSession(access)}>重试</button></>}
    </main> : preview ? <>
      <Preview scene={preview} state={state} busy={waiting} act={interact} onStory={showStory} earn={eggToast}/>
      {notice && !collectionOpen && <p className="rf-play-notice" role="alert">{notice}</p>}
    </> : <main className="rf-layout">
      <section className="rf-conversation" aria-label="与角色继续对话" data-stage={state.stage}>
        <header><span className="rf-kicker">{state.paused ? '已暂停' : nodes[state.stage]}</span>
          {state.chapter > 0 && <small>{state.challenge ? state.challenge.kind === 'daily' ? '今日一案' : '本周组合案' : '第 ' + state.chapter + ' 案'}</small>}
        </header>
        <div className="rf-thread" aria-live="polite">
          <CurrentScene key={state.scene?.id ?? state.stage} state={state} busy={waiting} act={interact}/>
          {last && <div className="rf-outcome">
            <strong>{last.label} · {moneyText(last.amount)}</strong>
            {last.total > last.amount && <span>另锁 {moneyText(last.total - last.amount)}</span>}
            <span>{outcome ?? last.label}</span>
          </div>}
          {showReply && <DialogueBubble reply={state.reply}/>}
          {state.proposal?.kind === 'grant' && state.openingSceneIndex !== undefined &&
            <p className="rf-inline-note">小鸡把「{REFLECTION_CASES[state.openingSceneIndex]?.product.name}」留给你。领好模拟金就接着这张玩。</p>}
          {state.proposal && <Proposal proposal={state.proposal}/>}
          {state.receipts.at(-1)?.kind === 'grant' && state.stage === 'budget' && <p className="rf-inline-note"><CircleCheck size={16}/>15 万模拟金已到账。小鸡提醒你，按自己的节奏节俭地花。</p>}
          {waiting && <p className="rf-inline-note" role="status">小鸡正在回应…</p>}
        </div>
        <div className="rf-composer">
          {notice && !collectionOpen && <p className="rf-notice" role="status">{notice}{pending.current && <button type="button" onClick={() => void send(undefined, true)} disabled={waiting}>重试原消息</button>}</p>}
          <div className="rf-quick" aria-label="快捷回复">{choices.map((option, index) =>
            renderChoice(option, index === 0 && (!!state.proposal || choices.length === 1 || !['entry', 'surface', 'decision', 'depth'].includes(state.stage))))}
            {last && !state.paused && <button type="button" disabled={waiting || !canBookmark}
              onClick={() => void interact({ type: 'bookmark', sceneId: last.sceneId })}>
              {canBookmark ? '明天再看一面' : '已夹好信封'}</button>}
          </div>
          {showInput && <form onSubmit={submit}>
            <label htmlFor="reflection-input" className="rf-sr-only">说说你真正想要什么</label>
            <input ref={input} id="reflection-input" aria-label="说说你想要什么" autoComplete="off" value={draft} maxLength={500}
              placeholder="写一句你的想法" onChange={event => changeDraft(event.target.value)} />
            <button type="submit" aria-label="发送消息" className="rf-primary" disabled={waiting || !draft.trim()}><Send size={18}/></button>
          </form>}
          <div className="rf-secondary">
            {!wantsText && <button className="rf-text-button" type="button" aria-expanded={showInput} onClick={() => {
              if (showInput && !draft) setComposeOpen(false)
              else { setComposeOpen(true); requestAnimationFrame(() => input.current?.focus()) }
            }}>{showInput && !draft ? '收起输入' : '自己说'}</button>}
            {(optional.length > 0 || state.stage === 'entry') && <details key={state.stage + ':' + (state.proposal?.id ?? '')} className="rf-inline-details">
              <summary>更多选项</summary>
              <div className="rf-more-actions">
                {optional.map(option => renderChoice(option))}
                {state.stage === 'entry' && <button type="button" disabled={waiting} onClick={() => setDialogueOpen(false)}>回免费价签</button>}

              </div>
            </details>}
          </div>
          <WalletSummary state={state}/>
        </div>
      </section>
    </main>}
    {menuOpen && state && <PlayDialog title="菜单" closeLabel="关闭菜单" onClose={() => setMenuOpen(false)}>
      <div className="rf-menu-actions">
        {preview && <button type="button" onClick={showStory}>和小鸡聊聊</button>}
        <button type="button" onClick={showCollection}><Egg size={18}/>图鉴</button>
        <button type="button" onClick={() => { setMenuOpen(false); openArchive() }}><BookOpen size={18}/>记录</button>
        <button type="button" aria-label={muted ? '开启声音' : '静音'} onClick={() => {
          if (muted) { setMuted(false); playTone('hello', true) }
          else setMuted(true)
        }}>{muted ? <VolumeX size={18}/> : <Volume2 size={18}/>} {muted ? '开启声音' : '静音'}</button>
      </div>
    </PlayDialog>}
    {eggToast && state && !collectionOpen && !preview && <EggNotice amount={discoveredCases(state).length}/>}
    {collectionOpen && state && <Collection state={state} busy={waiting} earn={eggToast} act={interact}
      notice={notice} close={() => { setNotice(''); setCollectionOpen(false) }}/>}
    {historyOpen && state && <RecordDrawer state={state} history={[...older, ...state.recent]} close={() => setHistoryOpen(false)} loadOlder={() => void loadOlder()} more={!!more}/>}
  </div>
}
