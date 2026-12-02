import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, BadgeCheck, ChevronRight, ClipboardList, Eye, History, Mic, Pause, Play, RotateCcw, Send, ShieldCheck, ShoppingBag, Sparkles, Square, X } from 'lucide-react'
import type { ConversationTurn, FinalSummary, GenerationMode, IntentType, InteractionChannel, ProductProfile, RoleReply, RunState, SceneSpec, UpsellSpec } from '@contracts/generative'
import { getPersona } from '@contracts/personas'
import { useSpeakLines } from '@/generative/use-offline-speech'
import { intentForQuickReply } from '@/generative/intent'
import { ProductReviewCloud } from './ProductReviewCloud'

export function money(value: number): string {
  return value.toLocaleString('zh-CN', { minimumFractionDigits: value % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })
}

export function yearsText(value: number): string {
  const years = Math.floor(value)
  const months = Math.round((value - years) * 12)
  if (years <= 0) return `${Math.max(1, months)} 个月`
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

function QuickReplies({ suggestions, onIntent, busy, label = 'AI 快捷回复' }: { suggestions: string[]; onIntent: (type: IntentType, channel: InteractionChannel, text?: string) => void; busy: boolean; label?: string }) {
  return <div className="generative-quick-replies"><span>{label}</span><div>{suggestions.map((suggestion) => <button key={suggestion} disabled={busy} onClick={() => onIntent(intentForQuickReply(suggestion), 'text', suggestion)}>{suggestion}</button>)}</div></div>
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
      <QuickReplies suggestions={suggestions} onIntent={onIntent} busy={busy} label="继续追问 · 随商品变化" />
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

function UpsellChip({ item, checked, onChange }: { item: UpsellSpec; checked: boolean; onChange: (checked: boolean) => void }) {
  return <label className={`generative-upsell ${checked ? 'checked' : ''}`}><input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} /><span><strong>{item.label}</strong><small>{checked ? '升级一起安排' : '点一下再加一层快乐'}</small></span></label>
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
}) {
  const [text, setText] = useState('')
  const latest = conversation.at(-1)
  const latestForScene = latest?.chapter === scene.chapter ? latest : undefined
  const replyPending = latestForScene?.answer === '正在组织语言…'
  const speechLines = replyPending
    ? []
    : latestForScene
      ? latestForScene.replies?.map((reply) => ({ roleId: reply.roleId, line: reply.text, emotion: reply.emotion })) ?? [{ roleId: latestForScene.roleId, line: latestForScene.answer }]
      : scene.cast
  useSpeakLines(latestForScene?.checkoutQuote ? [{ roleId: 'bill', line: latestForScene.checkoutQuote }, ...speechLines] : speechLines)
  const submit = () => {
    const value = text.trim()
    if (!value || busy) return
    onIntent('chat', 'text', value)
    setText('')
  }
  return <><div className="screen generative-shop-screen">
    <div className="fire-simulation-bar"><Eye size={15} /><span>第 {scene.chapter} 章 · 黄鼠狼模拟商城</span><strong>{generationMode === 'ai' ? 'AI 场景' : '本地场景'} · 不会真实扣款</strong></div>
    <div className="generative-scene-heading"><span>{scene.salesPitch}</span><h1>{scene.title}</h1><p>{scene.emotionalReward}。</p></div>
    <div className="generative-price-card">
      <span className="fire-live-tag">本章心动款</span>
      <h2>{scene.productName}</h2>
      <div className="generative-price"><small>¥</small><strong>{money(scene.basePrice)}</strong><span>{scene.shipping ? `另加 ${scene.shipping} 元运费` : scene.productProfile?.fulfillmentMethod === 'shipment' ? '包邮' : '无需运费'}</span></div>
      {scene.discount > 0 && <span className="generative-discount">下单再减 {scene.discount} 元</span>}
    </div>
    <ProductReviewCloud key={scene.id} scene={scene} />
    {scene.productProfile && <ProductProfileDetails key={scene.id} profile={scene.productProfile} />}
    <div className="generative-upsells">{scene.upsells.map((item) => <UpsellChip key={item.id} item={item} checked={selected.includes(item.id)} onChange={(checked) => onSelect(checked ? [...selected, item.id] : selected.filter((id) => id !== item.id))} />)}</div>
    <div className="generative-cast-list">{scene.cast.map((line, index) => <CastBubble key={`${line.roleId}-${index}`} roleId={line.roleId} line={line} />)}</div>
    {latestForScene && <div className="generative-conversation-dock" aria-live="polite"><span>{replyPending ? '两位角色正在组织语言' : latestForScene.notice ? '角色讨论 · 部分降级' : `AI 角色讨论 · ${latestForScene.replies?.length ?? 1} 位角色`}</span><p><TypewriterText text={latestForScene.answer} /></p><div className="generative-conversation-actions"><button className="button ghost" disabled={replyPending} onClick={onOpenConversation}>展开角色对话</button>{latestForScene.notice && !replyPending && <button className="button ghost" disabled={busy} onClick={() => onIntent('chat', 'text', latestForScene.question)}>重试整组回复</button>}</div></div>}
    <QuickReplies suggestions={suggestions} onIntent={onIntent} busy={busy} />
    <RoleDirectorPanel scene={scene} latest={latestForScene} generation={generation} />
    <div className="generative-secondary-actions"><button className="button ghost" disabled={busy} onClick={() => onIntent('skip', 'click')}><RotateCcw size={16} />换一批</button><button className="button ghost" disabled={busy} onClick={() => onIntent('end', 'click')}><History size={16} />今天先逛到这里</button></div>
    <div className="generative-command-bar">
      <input value={text} onChange={(event) => setText(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') submit() }} placeholder="问问这件商品，两位角色一起回答" aria-label="和商家说话" />
      <button className="icon-button" title="发送给两位角色" aria-label="发送文字" disabled={busy || !text.trim()} onClick={submit}><Send size={18} /></button>
      <button className={`icon-button generative-mic ${listening ? 'listening' : ''}`} title={listening ? '停止并识别' : '按住说话'} aria-label={listening ? '停止并识别' : '语音输入'} onClick={onVoice}>{listening ? <Square size={17} /> : <Mic size={19} />}</button>
    </div>
    <span className="generative-command-hint">{listening ? '正在听你说“买”…' : '发送文字会弹出双角色讨论，不会自动下单。'}</span>
  </div>
  <footer className="generative-buy-zone" aria-label="商品下单">
    <button className="button primary generative-buy-button" disabled={busy} onClick={() => onIntent('buy', 'click')}><ShoppingBag size={20} aria-hidden="true" /><span>{busy ? '正在处理…' : scene.ctaLabel}</span><ChevronRight size={20} aria-hidden="true" /></button>
  </footer></>
}

export function GenerativeFeedback({ state, onContinue }: { state: RunState; onContinue: () => void }) {
  const feedback = state.feedback
  useSpeakLines(feedback ? [{ roleId: feedback.roleId, line: feedback.body, emotion: feedback.kind === 'reveal' ? 'sharp' : feedback.kind === 'purchase' ? 'excited' : 'soft' }] : [])
  if (!feedback) return null
  const persona = getPersona(feedback.roleId)
  return <div className="screen fire-feedback-screen purchase">
    <div className="fire-feedback-burst" aria-hidden="true">{Array.from({ length: 10 }, (_, index) => <span key={index} />)}</div>
    <span className="fire-feedback-icon"><ShoppingBag size={30} /></span>
    <span className="eyebrow">{feedback.kind === 'chat' ? '角色回应' : feedback.kind === 'skip' ? '下一关已经准备好' : '快乐先到账 · 订单后生成'}</span>
    <h1>{feedback.title}</h1>
    <div className="generative-feedback-role"><span>{persona.name.slice(0, 1)}</span><strong>{persona.name}</strong><p><TypewriterText text={feedback.body} /></p></div>
    {feedback.badge && <div className="fire-immune-card"><BadgeCheck size={24} /><span>爽感继续</span><strong>{feedback.badge}</strong></div>}
    <div className="generative-feedback-stats"><span>本章</span><strong>第 {state.chapter - 1} 章已完成</strong><span>当前快乐连击</span><strong>× {state.combo}</strong></div>
    <button className="button primary large full" onClick={onContinue}>继续买买买<ChevronRight size={19} /></button>
  </div>
}

export function GenerativeSettlement({ state, summary, onResume, onRestart }: { state: RunState; summary: FinalSummary; onResume: () => void; onRestart: () => void }) {
  return <div className="screen generative-settlement-screen">
    <span className="eyebrow">终局 Surprise · 每一笔都有出处</span>
    <div className="generative-surprise"><span>这次一共承诺了</span><strong>¥{money(summary.totalCommitment)}</strong><p>按你设定的月薪，相当于</p><h1>{yearsText(summary.grossYears)}<small>的全部工资</small></h1></div>
    <div className="generative-surprise-detail"><span>不含未建模利息，只按游戏设定粗算。若按每月 35% 可支配收入，约为 <strong>{yearsText(summary.disposableYears)}</strong>。</span></div>
    <div className="generative-ledger-grid"><div><span>已支付</span><strong>{money(summary.paid)} 元</strong></div><div><span>未来承诺</span><strong>{money(summary.outstanding)} 元</strong></div><div><span>信用使用</span><strong>{money(summary.creditUsed)} 元</strong></div><div><span>快乐连击</span><strong>× {summary.bestCombo}</strong></div></div>
    <div className="generative-surprise-quote">“你买的不是这一屋子东西，是以后那些发薪日。别慌，都是模拟的。现在要不要回去看看第一笔是怎么开始的？”</div>
    <details className="generative-history" open><summary><History size={17} />逐笔追回这段消费旅程</summary><div>{state.history.slice(-14).map((item, index) => <p key={`${item.chapter}-${index}`}><span>第 {item.chapter} 章 · {item.title}</span><strong>{item.amount < 0 ? money(Math.abs(item.amount)) : money(item.amount)} 元</strong></p>)}</div></details>
    <div className="generative-settlement-actions"><button className="button primary large full" onClick={onResume}><Play size={18} />继续逛，账单继续累积</button><button className="button secondary full" onClick={onRestart}><RotateCcw size={18} />重新开一个副本</button></div>
  </div>
}

export function GenerativePause({ onResume, onExit }: { onResume: () => void; onExit: () => void }) {
  return <div className="fire-pause-backdrop"><div className="fire-pause-card"><Pause size={28} /><h2>快乐先暂停一下</h2><p>副本和订单都保存在服务端，回来时接着逛。</p><button className="button primary full" onClick={onResume}>继续这一局</button><button className="button secondary full" onClick={onExit}>保存并回到首页</button><button className="button ghost full" onClick={onResume}><X size={16} /></button></div></div>
}
