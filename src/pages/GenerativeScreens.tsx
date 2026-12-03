import { useEffect, useId, useRef, useState } from 'react'
import { ArrowLeft, ChevronRight, ClipboardList, Eye, History, Mic, Pause, Play, ReceiptText, RotateCcw, Send, ShieldCheck, ShoppingBag, Sparkles, Square, Tag, X } from 'lucide-react'
import type { ConversationTurn, FinalSummary, GenerationMode, IntentType, InteractionChannel, ProductProfile, RoleReply, RunState, SceneSpec, UpsellSpec } from '@contracts/generative'
import { getPersona } from '@contracts/personas'
import { quoteScene } from '@contracts/pricing'
import { useSpeakLines } from '@/generative/use-offline-speech'
import { intentForQuickReply } from '@/generative/intent'
import { ProductReviewCloud } from './ProductReviewCloud'
import './case-decisions.css'

export function money(value: number): string {
  return value.toLocaleString('zh-CN', { minimumFractionDigits: value % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })
}

export function yearsText(value: number): string {
  if (value === 0) return '0 个月'
  const totalMonths = Math.round(value * 12)
  if (totalMonths === 0) return '不到 1 个月'
  const years = Math.floor(totalMonths / 12)
  const months = totalMonths % 12
  if (years === 0) return `${months} 个月`
  return months ? `${years} 年 ${months} 个月` : `${years} 年`
}

function TypewriterText({ text }: { text: string }) {
  const [count, setCount] = useState(0)
  useEffect(() => {
    setCount(0)
    let current = 0
    const timer = window.setInterval(() => {
      current += 1
      setCount(current)
      if (current >= text.length) window.clearInterval(timer)
    }, 32)
    return () => window.clearInterval(timer)
  }, [text])
  return <><span className="sr-only">{text}</span><span aria-hidden="true">{text.slice(0, count)}{count < text.length && <i className="type-cursor" />}</span></>
}

function QuickReplies({ suggestions, onIntent, busy, label = '快捷提问', questionsOnly = false }: { suggestions: string[]; onIntent: (type: IntentType, channel: InteractionChannel, text?: string) => void; busy: boolean; label?: string; questionsOnly?: boolean }) {
  const options = suggestions.map((text) => ({ text, intent: intentForQuickReply(text) })).filter(({ intent }) => !questionsOnly || intent === 'chat')
  if (!options.length) return null
  return <div className="generative-quick-replies"><span>{label}</span><div>{options.map(({ text, intent }) => <button key={text} disabled={busy} onClick={() => onIntent(intent, 'text', text)}>{text}</button>)}</div></div>
}

function RoleDirectorPanel({ scene, latest, generation }: { scene: SceneSpec; latest?: ConversationTurn; generation: RunState['generation'] }) {
  const lines = [...scene.cast, ...(latest?.replies?.map((reply) => ({ roleId: reply.roleId, line: reply.text, emotion: reply.emotion })) ?? (latest ? [{ roleId: latest.roleId, line: latest.answer, emotion: 'happy' as const }] : []))]
  return <details className="generative-director-panel">
    <summary><Eye size={16} />ORCA 角色幕后 · {generation.active === 'ai' ? 'AI 在线生成' : '本地生成'}</summary>
    <div className="generative-generation-meta"><span>场景源：{scene.generationMode === 'ai' ? 'AI 实时生成' : '本地降级'}</span><span>已生成 {generation.generatedCount} 章</span><span>Seed：{scene.seed}</span>{generation.notice && <small>{generation.notice}</small>}</div>
    <div className="generative-director-grid">{lines.map((line, index) => {
      const persona = getPersona(line.roleId)
      return <article key={`${line.roleId}-${index}`}><div className="generative-persona-heading"><strong>{persona.name}</strong><span>{persona.archetype}</span><em>{line.emotion ?? 'neutral'}</em></div><p>{persona.desire}</p><div className="generative-traits">{Object.entries(persona.traits).map(([trait, value]) => <span key={trait}><small>{trait}</small><i><b style={{ width: `${value * 100}%` }} /></i></span>)}</div></article>
    })}</div>
  </details>
}

const TRAIT_LABELS: Record<string, string> = {
  openness: '开放',
  conscientiousness: '尽责',
  extraversion: '外向',
  agreeableness: '宜人',
  neuroticism: '敏感',
}

function RoleReplyCard({ reply }: { reply: RoleReply }) {
  const persona = getPersona(reply.roleId)
  const traits = Object.entries(persona.traits).sort((a, b) => b[1] - a[1]).slice(0, 2)
  return <article className={`role-reply-card role-${reply.roleId}`}>
    <span className="role-reply-avatar" aria-hidden="true">{persona.name.slice(0, 1)}</span>
    <div className="role-reply-content">
      <div className="role-reply-heading"><strong>{persona.name}</strong><span>{persona.archetype}</span><em>{reply.notice ? '本地接话' : 'AI 实时'}</em></div>
      <div className="role-reply-traits" aria-label="ORCA 人格特质">{traits.map(([trait, value]) => <span key={trait}>{TRAIT_LABELS[trait]} {Math.round(value * 100)}%</span>)}</div>
      <p><TypewriterText text={reply.text} /></p>
    </div>
  </article>
}

export function RoleConversationModal({ scene, turn, suggestions, busy, onClose, onIntent }: {
  scene: SceneSpec
  turn?: ConversationTurn
  suggestions: string[]
  busy: boolean
  onClose: () => void
  onIntent: (type: IntentType, channel: InteractionChannel, text?: string) => void
}) {
  const [text, setText] = useState('')
  const dialogRef = useRef<HTMLElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const pending = turn?.answer === '正在组织语言…'
  const replies = pending || !turn ? [] : turn.replies ?? [{ roleId: turn.roleId, text: turn.answer, emotion: 'neutral' as const, notice: turn.notice }]

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        onCloseRef.current()
        return
      }
      if (event.key !== 'Tab') return
      const focusable = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), input, summary, [tabindex]:not([tabindex="-1"])') ?? [])
      const first = focusable[0]
      const last = focusable.at(-1)
      if (!first || !last) return
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.removeEventListener('keydown', onKeyDown, true)
      document.body.style.overflow = previousOverflow
      previousFocus?.focus()
    }
  }, [])

  const submit = () => {
    const value = text.trim()
    if (!value || busy) return
    onIntent('chat', 'text', value)
    setText('')
  }

  return <div className="role-conversation-backdrop" onClick={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <section ref={dialogRef} className="role-conversation-modal" role="dialog" aria-modal="true" aria-labelledby="role-conversation-title" aria-describedby="role-conversation-question">
      <header className="role-conversation-header">
        <div><span><Eye size={16} />ORCA 角色对话</span><h2 id="role-conversation-title">两位角色，一起接住你的问题</h2><p>{scene.productName} · 不同人格，不同立场</p></div>
        <button ref={closeRef} className="icon-button" aria-label="关闭角色对话" onClick={onClose}><X size={19} /></button>
      </header>
      <div className="role-conversation-question" id="role-conversation-question"><span>你刚刚说</span><p>{turn?.question ?? '正在把你的问题带给角色…'}</p></div>
      {turn?.checkoutQuote && <div className="generative-conversation-dock" role="status" aria-label="订单试算"><span>订单试算 · 模拟金额</span><p>{turn.checkoutQuote}</p></div>}
      <div className="role-conversation-replies" aria-live="polite">
        {pending ? <p className="role-reply-pending"><i className="role-thinking-dot" aria-hidden="true" />正在组织两位角色的回复…</p> : replies.map((reply) => <RoleReplyCard key={reply.roleId} reply={reply} />)}
      </div>
      {turn?.notice && !pending && <button className="button ghost role-conversation-retry" disabled={busy} onClick={() => onIntent('chat', 'text', turn.question)}>重试整组 AI 回复</button>}
      <QuickReplies suggestions={suggestions} onIntent={onIntent} busy={busy} questionsOnly={Boolean(scene.caseInfo)} label="继续追问" />
      <div className="role-conversation-composer">
        <input value={text} onChange={(event) => setText(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); submit() } }} placeholder="继续问，或点名“老丈人”“闺蜜”" aria-label="继续和角色说话" />
        <button className="icon-button" aria-label="在角色对话中发送" title="发送给两位角色" disabled={busy || !text.trim()} onClick={submit}><Send size={18} /></button>
      </div>
      <span className="role-conversation-hint">文字只发起讨论，不会自动下单；购买请明确点击“就买”或商品按钮。</span>
    </section>
  </div>
}

export function GenerativeStart({ onStart, busy }: { onStart: (salary: number) => void; busy: boolean }) {
  const [salary, setSalary] = useState(6000)
  return <div className="screen fire-intro-screen">
    <div className="fire-brand-mark"><Eye size={28} /><span>生成式消费过山车</span></div>
    <span className="eyebrow">小鸡下蛋之火眼金睛</span>
    <h1 className="fire-game-title"><span>先痛快买</span><strong>再慢慢算</strong></h1>
    <p className="fire-title-lead">每个副本都不一样。喜欢的就买，快乐连击不要停；等你愿意结束时，再一起算总账。</p>
    <div className="fire-title-proof"><span><Sparkles size={17} />无限生成场景与角色</span><span><Mic size={17} />点击、打字、语音都能下单</span><span><ShieldCheck size={17} />全部模拟，不接真实账户</span></div>
    <label className="generative-salary"><span>设定你的模拟月薪</span><div><input type="number" min={1000} max={1000000} step={1000} value={salary} onChange={(event) => setSalary(Number(event.target.value))} /><strong>元</strong></div><small>只用于最后的工资年数换算，不读取真实收入。</small></label>
    <button className="button primary large full" disabled={busy || salary < 1000 || salary > 1000000} onClick={() => onStart(salary)}>{busy ? '正在布置商城…' : '开始无限买买买'}<ChevronRight size={19} /></button>
  </div>
}

function CastBubble({ roleId, line }: { roleId: string; line: import('@contracts/generative').CastLine }) {
  const persona = getPersona(roleId)
  return <div className={`generative-cast ${roleId === 'friend' || roleId === 'chicken' ? 'friend' : ''}`}><span>{persona.name.slice(0, 1)}</span><div><strong>{persona.name}<em className="generative-emotion">{line.emotion ?? 'neutral'}</em></strong><p><TypewriterText text={line.line} /></p></div></div>
}

function UpsellChip({ item, checked, disabled, onChange }: { item: UpsellSpec; checked: boolean; disabled: boolean; onChange: (checked: boolean) => void }) {
  return <label className={`generative-upsell case-upsell ${checked ? 'checked' : ''}`}>
    <input type="checkbox" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
    <span><strong>{item.label}</strong><small>{checked ? '已选，计入本次付款' : '可选，未加入订单'}</small></span>
    <strong className="case-upsell-amount">+ ¥{money(item.price)}</strong>
  </label>
}

function PriceFigures({ now, future, total }: { now: number; future: number; total: number }) {
  return <dl className="case-price-figures" aria-label="模拟订单金额" aria-live="polite">
    <div><dt>现在付</dt><dd>¥{money(now)}</dd></div>
    <div><dt>以后付</dt><dd>¥{money(future)}</dd></div>
    <div><dt>合计</dt><dd>¥{money(total)}</dd></div>
  </dl>
}

function CaseClue({ caseInfo }: { caseInfo: NonNullable<SceneSpec['caseInfo']> }) {
  const [answer, setAnswer] = useState<string>()
  const correct = answer === caseInfo.clue.correctOptionId
  return <div className="case-clue">
    <fieldset>
      <legend>{caseInfo.clue.question}</legend>
      {caseInfo.clue.options.map((option) => <button
        className="button secondary"
        type="button"
        key={option.id}
        aria-pressed={answer === option.id}
        onClick={() => setAnswer(option.id)}
      >{option.label}</button>)}
    </fieldset>
    {answer && <p role="status">{correct ? '核对上了。可以按你的想法继续选。' : '再对照一下价签上的数字，再选一次。'}</p>}
  </div>
}

function ProductProfileDetails({ profile }: { profile: ProductProfile }) {
  return <details className="generative-product-profile">
    <summary><ClipboardList size={17} aria-hidden="true" />商品服务档案<ChevronRight size={16} aria-hidden="true" /></summary>
    <dl>
      <dt>提供方</dt><dd>{profile.seller}</dd>
      <dt>包含内容</dt><dd>{profile.included.join('、')}</dd>
      <dt>规格</dt><dd>{profile.specifications.map(({ label, value }, index) => <span key={`${label}-${index}`}>{label} · {value}</span>)}</dd>
      <dt>交付方式</dt><dd>{profile.fulfillment}</dd>
      <dt>适合场景</dt><dd>{profile.suitableFor}</dd>
      <dt>使用限制</dt><dd>{profile.restrictions}</dd>
      <dt>售后规则</dt><dd>{profile.afterSales}</dd>
    </dl>
  </details>
}

export function GenerativeShop({
  scene,
  selected,
  onSelect,
  onIntent,
  busy,
  listening,
  onVoice,
  onOpenConversation,
  generationMode,
  conversation,
  suggestions,
  generation,
  progress,
  showcaseLabel,
  evidenceSeen,
  onEvidence,
  wallet,
  onReserveChange,
}: {
  scene: SceneSpec
  selected: string[]
  onSelect: (ids: string[]) => void
  onIntent: (type: IntentType, channel: InteractionChannel, text?: string) => void
  busy: boolean
  listening: boolean
  onVoice: () => void
  onOpenConversation: () => void
  generationMode: GenerationMode
  conversation: ConversationTurn[]
  suggestions: string[]
  generation: RunState['generation']
  progress?: { current: number; total: number; label?: string }
  showcaseLabel?: string
  evidenceSeen?: boolean
  onEvidence?: (scene: SceneSpec) => void
  wallet?: { cash: number; reserve: number; outstanding: number }
  onReserveChange?: (amount: number) => void
}) {
  const [text, setText] = useState('')
  const [openEvidenceId, setOpenEvidenceId] = useState<string>()
  const evidenceId = useId()
  const evidenceRef = useRef<HTMLElement>(null)
  const evidenceButton = useRef<HTMLButtonElement>(null)
  const lastEvidenceId = useRef<string>(undefined)
  const evidenceOpen = openEvidenceId === scene.id
  const quote = quoteScene(scene, selected)
  const caseInfo = scene.caseInfo
  const remaining = wallet ? Math.max(0, wallet.cash - wallet.outstanding - quote.totalCommitment) : 0
  const reserveGap = wallet ? Math.max(0, wallet.reserve - remaining) : 0
  const latest = conversation.at(-1)
  const latestForScene = latest?.chapter === scene.chapter ? latest : undefined
  const replyPending = latestForScene?.answer === '正在组织语言…'
  const speechLines = replyPending
    ? []
    : latestForScene
      ? latestForScene.replies?.map((reply) => ({ roleId: reply.roleId, line: reply.text, emotion: reply.emotion })) ?? [{ roleId: latestForScene.roleId, line: latestForScene.answer }]
      : caseInfo ? [] : scene.cast
  useSpeakLines(latestForScene?.checkoutQuote ? [{ roleId: 'bill', line: latestForScene.checkoutQuote }, ...speechLines] : speechLines)

  useEffect(() => {
    if (!evidenceOpen) return
    evidenceRef.current?.focus({ preventScroll: true })
    evidenceRef.current?.scrollIntoView({ block: 'nearest' })
  }, [evidenceOpen])

  function toggleEvidence() {
    setOpenEvidenceId(evidenceOpen ? undefined : scene.id)
    if (evidenceOpen || evidenceSeen || lastEvidenceId.current === scene.id) return
    lastEvidenceId.current = scene.id
    onEvidence?.(scene)
  }

  function closeEvidence() {
    setOpenEvidenceId(undefined)
    evidenceButton.current?.focus()
  }

  function submit() {
    const value = text.trim()
    if (!value || busy) return
    onIntent('chat', 'text', value)
    setText('')
  }

  return <>
    <div className="screen generative-shop-screen case-shop-screen" data-generation-mode={generationMode}>
      <div className="fire-simulation-bar case-session-heading">
        <span>{progress ? (progress.label ?? `第 ${progress.current} / ${progress.total} 关`) : `无限逛 · 第 ${scene.chapter} 章`}</span>
        {showcaseLabel && <span>{showcaseLabel}</span>}
        <small>不会真实扣款</small>
      </div>
      <div className="generative-price-card case-price-card">
        {caseInfo && <span className="case-scenario-name">{caseInfo.title}</span>}
        <h1>{scene.productName}</h1>
        <p>{caseInfo?.objective ?? scene.salesPitch}</p>
        <PriceFigures now={quote.payable} future={quote.futureTotal} total={quote.totalCommitment} />
        {quote.futureCharges.length > 0 && <p className="case-order-terms">确认即同意 {quote.futureCharges.length} 笔后续付款。</p>}
      </div>
      {scene.upsells.length > 0 && <section className="case-extras" aria-label="可选加购">
        <h2>可选加购</h2>
        {caseInfo?.topic === 'upsell' && <p className="case-add-on-options">只买基础版 <strong>¥{money(quote.basePayable)}</strong> · 加上全部可选项 <strong>¥{money(quoteScene(scene, scene.upsells.map(item => item.id)).payable)}</strong></p>}
        <div className="generative-upsells">{scene.upsells.map((item) => <UpsellChip key={item.id} item={item} checked={selected.includes(item.id)} disabled={busy} onChange={(checked) => onSelect(checked ? [...selected, item.id] : selected.filter((id) => id !== item.id))} />)}</div>
      </section>}
      {wallet && <details className="case-wallet">
        <summary>模拟钱袋 ¥{money(wallet.cash)}{wallet.reserve > 0 ? ` · 愿望预留 ¥${money(wallet.reserve)}` : ''}</summary>
        <div>
          <label htmlFor={`${evidenceId}-reserve`}>想留给愿望的金额</label>
          <select id={`${evidenceId}-reserve`} value={wallet.reserve} onChange={event => onReserveChange?.(Number(event.target.value))}>
            <option value={0}>暂不预留</option><option value={20}>¥20</option><option value={40}>¥40</option><option value={60}>¥60</option>
          </select>
          <p>扣除已有承诺和本单，预计还剩 ¥{money(remaining)}。</p>
          {wallet.outstanding > 0 && <p>之前订单还有 ¥{money(wallet.outstanding)} 待付。</p>}
        </div>
      </details>}
      {reserveGap > 0 && <p className="case-wallet-shortfall" role="status">若按当前方案下单，离愿望还差 ¥{money(reserveGap)}。你可以改选加购或放回。</p>}
      <section className="case-evidence" id={evidenceId} ref={evidenceRef} hidden={!evidenceOpen} tabIndex={-1} aria-label="价签与订单条款">
        {evidenceOpen && <>
          <header><h2><Tag size={18} aria-hidden="true" />价签明细</h2><button type="button" className="icon-button" aria-label="收起价签" onClick={closeEvidence}><X size={19} aria-hidden="true" /></button></header>
          <dl className="case-line-items">
            <div><dt>商品标价</dt><dd>¥{money(scene.basePrice)}</dd></div>
            {scene.shipping > 0 && <div><dt>运费</dt><dd>+ ¥{money(scene.shipping)}</dd></div>}
            {scene.discount > 0 && <div><dt>优惠</dt><dd>− ¥{money(scene.discount)}</dd></div>}
            {quote.selectedUpsells.map((item) => <div key={item.id}><dt>{item.label}</dt><dd>+ ¥{money(item.price)}</dd></div>)}
          </dl>
          {quote.futureCharges.length > 0 && <div className="case-charge-schedule">
            <h3>后续付款日期</h3>
            <ul>{quote.futureCharges.map((charge) => <li key={charge.id}><span>第 {charge.dueChapter} 章 · {charge.label}</span><strong>¥{money(charge.amount)}</strong></li>)}</ul>
          </div>}
          {caseInfo && <div className="case-specific-evidence"><strong>{caseInfo.evidence.label}</strong><p>{caseInfo.evidence.text}</p></div>}
          {caseInfo && <CaseClue key={caseInfo.caseId} caseInfo={caseInfo} />}
        </>}
      </section>
      <ProductReviewCloud key={`reviews-${scene.id}`} scene={scene} />
      {scene.productProfile && <ProductProfileDetails key={`profile-${scene.id}`} profile={scene.productProfile} />}
      {latestForScene && <div className="generative-conversation-dock" aria-live="polite">
        <span>{replyPending ? '两位角色正在组织语言' : latestForScene.notice ? '角色讨论 · 本地接话' : '角色讨论'}</span>
        <p>{latestForScene.answer}</p>
        <div className="generative-conversation-actions"><button className="button ghost" disabled={replyPending} onClick={onOpenConversation}>展开角色对话</button></div>
      </div>}
      <details className="case-role-panel" open={caseInfo ? undefined : true}>
        <summary><Eye size={17} aria-hidden="true" />问问两位角色<ChevronRight size={16} aria-hidden="true" /></summary>
        {scene.cast.length > 0 && <div className="generative-cast-list">{scene.cast.map((line, index) => <CastBubble key={`${line.roleId}-${index}`} roleId={line.roleId} line={line} />)}</div>}
        <QuickReplies suggestions={suggestions} onIntent={onIntent} busy={busy} questionsOnly />
        <div className="generative-command-bar">
          <input value={text} onChange={(event) => setText(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') submit() }} placeholder="问问商品或订单条款" aria-label="和商家说话" />
          <button className="icon-button" title="发送给两位角色" aria-label="发送文字" disabled={busy || !text.trim()} onClick={submit}><Send size={18} aria-hidden="true" /></button>
          <button className={`icon-button generative-mic ${listening ? 'listening' : ''}`} title={listening ? '停止并识别' : '点按说话'} aria-label={listening ? '停止并识别' : '语音输入'} onClick={onVoice}>{listening ? <Square size={17} aria-hidden="true" /> : <Mic size={19} aria-hidden="true" />}</button>
        </div>
        <span className="generative-command-hint">{listening ? '正在听你说话…' : '文字提问会打开角色讨论。'}</span>
        <RoleDirectorPanel scene={scene} latest={latestForScene} generation={generation} />
      </details>
      <div className="generative-secondary-actions"><button type="button" className="button ghost" disabled={busy} onClick={() => onIntent('end', 'click')}><History size={16} aria-hidden="true" />查看本局账单</button></div>
    </div>
    <footer className="generative-buy-zone case-decision-dock" aria-label="本关决定">
      <button type="button" className="button secondary" ref={evidenceButton} aria-expanded={evidenceOpen} aria-controls={evidenceId} onClick={toggleEvidence}><Tag size={16} aria-hidden="true" />翻价签</button>
      <button type="button" className="button secondary" disabled={busy} onClick={() => onIntent('skip', 'click')}><ArrowLeft size={16} aria-hidden="true" />放回</button>
      <button type="button" className="button primary generative-buy-button" disabled={busy} onClick={() => onIntent('buy', 'click')}>
        <ShoppingBag size={17} aria-hidden="true" />
        <span>{busy ? '处理中…' : '确认下单'}{!busy && quote.selectedUpsells.length > 0 && <small className="case-buy-extras">含 {quote.selectedUpsells.map(item => item.label).join('、')}</small>}</span>
        {!busy && <strong>¥{money(quote.payable)}</strong>}
      </button>
    </footer>
  </>
}

export function GenerativeFeedback({ state, onContinue, onSettle, showcaseLabel, judgments, onShowcase }: {
  state: RunState
  onContinue: () => void
  onSettle?: () => void
  showcaseLabel?: string
  judgments?: number
  onShowcase?: () => void
}) {
  const feedback = state.feedback
  const decision = feedback?.decision
  const purchased = feedback?.kind === 'purchase'
  useSpeakLines(feedback ? [{ roleId: feedback.roleId, line: feedback.body, emotion: purchased ? 'excited' : 'soft' }] : [])
  if (!feedback) return null

  const persona = getPersona(feedback.roleId)
  const currentOrder = purchased && !decision ? state.orders.at(-1) : undefined
  const productName = decision?.productName ?? currentOrder?.productName
  const amount = decision?.amount ?? currentOrder?.amount ?? 0
  const dueCharges = decision?.dueCharges ?? []
  const newCharges = decision?.orderId ? state.futureCharges.filter((charge) => charge.orderId === decision.orderId) : []
  const newChargesTotal = newCharges.reduce((sum, charge) => sum + charge.amount, 0)
  return <div className={`screen fire-feedback-screen case-feedback-screen ${purchased ? 'purchase' : 'put-back'}`}>
    {purchased && <div className="fire-feedback-burst" aria-hidden="true">{Array.from({ length: 10 }, (_, index) => <span key={index} />)}</div>}
    <span className="fire-feedback-icon">{purchased ? <ShoppingBag size={28} aria-hidden="true" /> : <ArrowLeft size={28} aria-hidden="true" />}</span>
    <span className="eyebrow">{purchased ? '本单已确认' : '商品已放回'}</span>
    <h1>{feedback.title}</h1>
    <section className="case-receipt" aria-label="本关回执">
      <div>
        <span>{productName ?? '本关商品'}</span>
        {purchased ? <strong>本单实付 ¥{money(amount)}</strong> : <strong>本单未下单</strong>}
      </div>
      {newCharges.length > 0 && <p>这笔订单还有 {newCharges.length} 笔待付，共 ¥{money(newChargesTotal)}。</p>}
      {dueCharges.length > 0 && <div className="case-receipt-dues">
        <h2>之前订单的到期扣款</h2>
        <ul>{dueCharges.map((charge, index) => <li key={charge.id ?? index}><span>第 {charge.chapter} 章 · {charge.title} · {charge.action}</span><strong>¥{money(Math.abs(charge.amount))}</strong></li>)}</ul>
      </div>}
      {showcaseLabel && <small>{showcaseLabel}</small>}
    </section>
    <p className="case-feedback-line"><strong>{persona.name}</strong> {feedback.body}</p>
    {!!judgments && <button type="button" className="button ghost case-judgment-showcase" onClick={onShowcase}>
      <Sparkles size={17} aria-hidden="true" />{Math.min(judgments, 3)}/3 次核对 · {showcaseLabel ?? '打开图鉴'}
    </button>}
    <div className="case-page-actions">
      {onSettle && <button type="button" className="button primary large full" onClick={onSettle}><ReceiptText size={18} aria-hidden="true" />查看小结</button>}
      <button type="button" className={`button ${onSettle ? 'secondary' : 'primary'} large full`} onClick={onContinue}>
        {onSettle ? '继续自由逛' : state.casebook && state.casebook.completedCases < state.casebook.totalCases ? '下一张价签' : '继续逛'}<ChevronRight size={19} aria-hidden="true" />
      </button>
    </div>
  </div>
}

export function GenerativeSettlement({ state, summary, onResume, onRestart, onReplay, onExit, onCompare, showcaseLabel, tomorrow }: {
  state: RunState
  summary: FinalSummary
  onResume: () => void
  onRestart: () => void
  onReplay?: () => void
  onExit?: () => void
  onCompare?: () => void
  showcaseLabel?: string
  tomorrow?: { productName: string; pinned: boolean; onPin: () => void }
}) {
  const hadOrders = summary.orderCount > 0
  const upcomingCharges = state.futureCharges.slice().sort((a, b) => a.dueChapter - b.dueChapter)
  return <div className="screen generative-settlement-screen case-settlement-screen">
    <span className="eyebrow">模拟账单 · 已选的每一笔</span>
    <div className="generative-surprise">
      <h1>本局一共承诺了</h1>
      <strong>¥{money(summary.totalCommitment)}</strong>
      <p>{summary.totalCommitment === 0
        ? hadOrders ? `本局无支出。已记录 ${summary.orderCount} 笔 0 元模拟订单。` : '本局无支出。没有订单或后续付款。'
        : `${summary.orderCount} 笔模拟订单，金额按商品条款逐笔计入。`}</p>
    </div>
    <div className="generative-ledger-grid">
      <div><span>已经支付</span><strong>¥{money(summary.paid)}</strong></div>
      <div><span>以后到期</span><strong>¥{money(summary.outstanding)}</strong></div>
      {summary.creditUsed > 0 && <div><span>使用模拟信用</span><strong>¥{money(summary.creditUsed)}</strong></div>}
      {showcaseLabel && <div><span>本局进度</span><strong>{showcaseLabel}</strong></div>}
    </div>
    {summary.totalCommitment > 0 && <details className="generative-history case-history">
      <summary>换算成模拟工资</summary>
      <p>按设定月薪相当于 {yearsText(summary.grossYears)} 的工资。若只计每月 35% 的可支配收入，约为 {yearsText(summary.disposableYears)}。这里的估算使用游戏数据。</p>
    </details>}
    {upcomingCharges.length > 0 && <details className="generative-history case-history" open>
      <summary><ReceiptText size={17} aria-hidden="true" />以后到期的付款（{upcomingCharges.length} 笔）</summary>
      <ul aria-label="未来付款日程">{upcomingCharges.map((charge, index) => <li key={`${charge.id}-${charge.dueChapter}-${index}`}><span>第 {charge.dueChapter} 章 · {charge.label}</span><strong>¥{money(charge.amount)}</strong></li>)}</ul>
    </details>}
    <details className="generative-history case-history" open>
      <summary><History size={17} aria-hidden="true" />逐笔账本</summary>
      <ul aria-label="本局已发生的动作">{state.history.map((item, index) => <li key={item.id ?? index}>
        <span>第 {item.chapter} 章 · {item.title}<small>{item.action}</small></span>
        <strong>{item.amount < 0 ? '−' : item.amount > 0 ? '+' : ''}¥{money(Math.abs(item.amount))}</strong>
      </li>)}</ul>
    </details>
    <div className="generative-settlement-actions case-page-actions">
      {onReplay && <button type="button" className="button primary large full" onClick={onReplay}><RotateCcw size={18} aria-hidden="true" />只改这一笔</button>}
      {onCompare && <button type="button" className="button secondary full" onClick={onCompare}>对照两次决定</button>}
      {tomorrow && <button type="button" className="button ghost full" disabled={tomorrow.pinned} onClick={tomorrow.onPin}>
        {tomorrow.pinned ? '已留到明天' : '留到明天再看'} · {tomorrow.productName}
      </button>}
      <button type="button" className={`button ${onReplay ? 'secondary' : 'primary'} full`} onClick={onResume}><Play size={18} aria-hidden="true" />继续逛，账单继续累积</button>
      <button type="button" className="button ghost full" onClick={onExit ?? onRestart}><ArrowLeft size={18} aria-hidden="true" />{onExit ? '回到首页' : '重新开一个副本'}</button>
    </div>
  </div>
}

export function GenerativePause({ onResume, onExit }: { onResume: () => void; onExit: () => void }) {
  return <div className="fire-pause-backdrop"><div className="fire-pause-card"><Pause size={28} /><h2>快乐先暂停一下</h2><p>副本和订单都保存在服务端，回来时接着逛。</p><button className="button primary full" onClick={onResume}>继续这一局</button><button className="button secondary full" onClick={onExit}>保存并回到首页</button><button className="button ghost full" onClick={onResume}><X size={16} /></button></div></div>
}
