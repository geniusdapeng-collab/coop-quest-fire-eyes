import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft, CalendarDays, Check, ChevronRight, CircleAlert, Clock3,
  Eye, FastForward, GitCompareArrows, Heart, History, Leaf,
  ListChecks, Medal, NotebookPen, Play, RotateCcw,
  Save, ShieldCheck, ShoppingBag, Sparkles, Ticket, Trash2, Shuffle,
  Waves, X,
} from 'lucide-react'
import { ENDINGS, EVENT_MAP, MONTH, PRODUCT_DETAILS, PRODUCT_MEDIA, battleCopyFor, eventDate, productMediaFor, shortDate } from '@/game/content'
import { getBalance, getCurrentDay, getOptionalRecords, getPurchaseStreak, getShoppingBreakdown, getSummary, needsPurchaseBattle } from '@/game/model'
import { gameStore } from '@/game/store'
import { characterSpeech } from '@/game/speech'
import type { SfxId } from '@/game/audio'
import type { Branch, DecisionCard, GameSnapshot, ShoppingBreakdown } from '@/game/types'

export function money(value: number): string {
  return `${value < 0 ? '−' : ''}${Math.abs(value).toLocaleString('zh-CN')}`
}

function Amount({ value, signed = false }: { value: number; signed?: boolean }) {
  const text = signed && value > 0 ? `+${money(value)}` : money(value)
  return <span className={value > 0 ? 'money positive' : value < 0 ? 'money negative' : 'money'}>{text} 元</span>
}

type DialogueRole = '节俭老丈人' | '唠叨丈母娘' | '发薪月旁白' | '热心闺蜜'

function CharacterAvatar({ role }: { role: DialogueRole }) {
  if (role === '发薪月旁白') return <span className="narrator-avatar"><Sparkles size={30} /></span>
  if (role === '热心闺蜜') return <svg className="character-svg" viewBox="0 0 88 88" role="img" aria-label="热心闺蜜">
    <circle cx="44" cy="44" r="42" fill="#F4E4C4" />
    <path d="M16 82c3-20 15-27 28-27s25 7 28 27" fill="#E7A43C" />
    <circle cx="44" cy="39" r="21" fill="#F3C9A7" />
    <path d="M22 43c-5-22 6-33 23-33 15 0 25 11 23 28 9 3 11 11 7 19-3 7-9 8-12 5 5-10 1-20-3-27-9 8-22 11-33 8l-3 15Z" fill="#3F3834" />
    <circle cx="35" cy="42" r="2.2" fill="#3F3834" /><circle cx="53" cy="42" r="2.2" fill="#3F3834" />
    <path d="M31 35c3-2 6-2 9 0m6 0c3-2 6-2 9 0" fill="none" stroke="#3F3834" strokeWidth="2" strokeLinecap="round" />
    <path d="M36 52c5 7 12 7 17 0" fill="#F8F4E8" stroke="#B95D55" strokeWidth="2" strokeLinejoin="round" />
    <path d="M28 64c8 7 22 8 31 0" fill="none" stroke="#F8F4E8" strokeWidth="3" />
    <path d="M61 62l8-8m-2 12 8-8" stroke="#E76F51" strokeWidth="3" strokeLinecap="round" />
  </svg>
  const father = role === '节俭老丈人'
  return <svg className="character-svg" viewBox="0 0 88 88" role="img" aria-label={role}>
    <circle cx="44" cy="44" r="42" fill={father ? '#F4E8BC' : '#F8D9CF'} />
    <path d="M17 82c2-20 14-27 27-27s25 7 27 27" fill={father ? '#2F6D62' : '#D97963'} />
    <circle cx="44" cy="38" r="22" fill="#F2C9A5" />
    {father ? <>
      <path d="M24 34c-1-19 10-25 21-25 9 0 17 4 20 13-7-5-13-6-19-5-9 1-13 7-22 17Z" fill="#D5D1C5" />
      <path d="M25 30c-3 6-4 13-2 19l5-4 1-14m32-2 4 15-5 3-3-16" fill="#B7B3A8" />
      <circle cx="35" cy="39" r="7" fill="#F8F4E8" stroke="#24443F" strokeWidth="2" />
      <circle cx="54" cy="39" r="7" fill="#F8F4E8" stroke="#24443F" strokeWidth="2" />
      <path d="M42 39h5M28 37l-5-2m38 2 5-2" stroke="#24443F" strokeWidth="2" />
      <circle cx="36" cy="39" r="1.8" fill="#24443F" /><circle cx="53" cy="39" r="1.8" fill="#24443F" />
      <path d="M38 52c4 3 9 3 13-1" fill="none" stroke="#9B5C4C" strokeWidth="2" strokeLinecap="round" />
      <path d="M59 62l8 15" stroke="#E76F51" strokeWidth="4" strokeLinecap="round" />
    </> : <>
      <path d="M22 42c-5-21 5-33 22-33 18 0 28 14 23 35l-7 7 1-19c-11 2-20-2-26-8-4 8-5 15-4 23Z" fill="#5A4035" />
      {[['25','23'],['34','15'],['47','13'],['59','20'],['65','31']].map(([cx,cy]) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="8" fill="#5A4035" />)}
      <circle cx="35" cy="40" r="2" fill="#3D3531" /><circle cx="53" cy="40" r="2" fill="#3D3531" />
      <path d="M31 34c3-2 6-2 9 0m6 0c3-2 6-2 9 0" fill="none" stroke="#5A4035" strokeWidth="2" strokeLinecap="round" />
      <path d="M36 51c5 6 12 6 17 0" fill="#F8F4E8" stroke="#A6534C" strokeWidth="2" strokeLinejoin="round" />
      <circle cx="24" cy="47" r="3" fill="#F4B942" /><circle cx="64" cy="47" r="3" fill="#F4B942" />
      <path d="M29 65c8 6 21 7 30 0" fill="none" stroke="#F4B942" strokeWidth="3" />
    </>}
  </svg>
}

function TypewriterText({ text }: { text: string }) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const [count, setCount] = useState(reduced ? text.length : 0)
  useEffect(() => {
    if (reduced) { setCount(text.length); return }
    setCount(0)
    let index = 0
    const timer = window.setInterval(() => {
      index++
      setCount(index)
      if (index >= text.length) window.clearInterval(timer)
    }, 34)
    return () => window.clearInterval(timer)
  }, [text, reduced])
  return <><span className="sr-only">{text}</span><span aria-hidden="true">{text.slice(0, count)}{count < text.length && <i className="type-cursor" />}</span></>
}

function CharacterDialogue({ role, text, queue = false, voiceKey }: { role: DialogueRole; text: string; queue?: boolean; voiceKey?: string }) {
  const mood = role === '节俭老丈人' ? 'stern' : role === '热心闺蜜' ? 'soft' : role === '唠叨丈母娘'
    ? (gameStore.getSnapshot().screen === 'settlement' ? 'sharp' : 'happy') : 'neutral'
  useEffect(() => {
    const crashDelay = role === '唠叨丈母娘' && mood === 'sharp' && text.includes('现在轮到我了') ? 900 : 0
    if (!crashDelay) {
      characterSpeech.speak(text, role, mood, queue, voiceKey)
      return
    }
    const timer = window.setTimeout(() => characterSpeech.speak(text, role, mood, queue, voiceKey), crashDelay)
    return () => window.clearTimeout(timer)
  }, [text, role, mood, queue, voiceKey])
  return <div className={`character-dialogue ${role === '节俭老丈人' ? 'father' : role === '热心闺蜜' ? 'friend' : 'mother'}`}>
    <div className="character-avatar"><CharacterAvatar role={role} /></div>
    <div className="dialogue-bubble"><strong>{role}</strong><p><TypewriterText text={text} /></p></div>
  </div>
}

export function EventCharacterOverlay() {
  const snapshot = gameStore.getSnapshot()
  if (snapshot.screen !== 'event') return null
  const event = gameStore.getNextEvent()
  const branch = gameStore.getActiveBranch()
  if (!event || !branch || event.kind !== 'optional' || needsPurchaseBattle(event)) return null
  let text: string | null = null
  if (event.scene === 'upgrade' && [9, 18].includes(event.day)) {
    const count = branch.records.filter((record) => record.eventId.startsWith('upgrade-') && record.amount < 0).length
    text = event.day === 9
      ? `这才 9 号，你已经加了 ${count} 次。又是${event.food?.name ?? '这一口'}？我不是拦你吃好点，我是想问：今天这 20 元，到底买到了什么？`
      : `红笔我得再拿出来一次。${event.food?.name ?? '这一口'}不是罪，可“每次都只有一点”也不能成为理由。你说说这口快乐值在哪，我就听。`
  }
  if (event.scene === 'stand') text = '140 元买支架？先别急着付款。你说它能让视频和做饭都方便，这条用途我认；可别只被“凑单”两个字牵着走。'
  if (event.scene === 'concert') text = '480 元？丑话说在前面：为了凑单省钱和真心看演出，是两回事。你月初既然把它写成心愿，就别把别的冲动混进来。'
  if (event.id === 'coat-20') text = '900 元！红笔我得放这儿了。喜欢可以，“限时”不算理由。你真要穿它过冬，就说服我；别被倒计时牵着走。'
  if (event.id === 'coat-follow-21') text = '一天过去了还喜欢？这条我认。但“最后两小时”仍然不是理由。买可以，别买得稀里糊涂。'
  if (!text) return null
  return <div className="event-character-overlay"><span className="interference-tag">事前 · 老丈人拦一下</span><CharacterDialogue key={event.id} role="节俭老丈人" text={text} /></div>
}

function PageHeading({ eyebrow, title, description }: { eyebrow: string; title: string; description?: string }) {
  return <div className="page-heading"><span className="eyebrow">{eyebrow}</span><h1>{title}</h1>{description && <p>{description}</p>}</div>
}

function GoalPill({ icon: Icon, label, done }: { icon: typeof Heart; label: string; done?: boolean }) {
  return <span className={`goal-pill ${done === undefined ? '' : done ? 'done' : 'pending'}`}><Icon size={15} />{label}</span>
}

function TitleScreen({ snapshot, onNew, playSound }: { snapshot: GameSnapshot; onNew: () => void; playSound: (id: SfxId) => void }) {
  const hasSave = snapshot.branches.length > 0
  const active = snapshot.branches.find((branch) => branch.id === snapshot.activeBranchId)
  const settled = snapshot.branches.filter((branch) => branch.status === 'settled').length
  return <div className="screen title-screen">
    <div className="brand-lockup"><span className="brand-symbol"><EggIcon /></span><span>小鸡下蛋</span><span className="soft-tag">家庭财务养成游戏</span></div>
    <div className="title-copy">
      <span className="eyebrow">同一个发薪日，不止一种过法</span>
      <h1 className="game-title" aria-label="小鸡下蛋之十恶大败痛改前非"><span>小鸡下蛋之</span><strong>十恶大败</strong><strong>痛改前非</strong></h1>
      <p>给你 6,000 元，过完 2026 年 12 月。留住想看的演出，也看看月底还能为看海留下多少。</p>
    </div>
    <div className="title-actions">
      {hasSave && <button className="button primary large" onClick={() => { playSound('ui'); gameStore.continueGame() }}><Play size={19} />继续第 {active?.number ?? 1} 局<ChevronRight size={18} /></button>}
      <button className={`button ${hasSave ? 'secondary' : 'primary'} large`} onClick={() => { playSound('ui'); onNew() }}><Sparkles size={19} />{hasSave ? '清空并新开' : '开始试玩'}<ChevronRight size={18} /></button>
      {snapshot.cards.length > 0 && <button className="button ghost" onClick={() => gameStore.openCards()}><NotebookPen size={18} />我的决定卡 · {snapshot.cards.length}</button>}
    </div>
    <div className="title-proof">
      <span><ShieldCheck size={16} />纯模拟，不连接真实账户</span>
      <span><RotateCcw size={16} />免费回溯，旧结局保留</span>
      <span><Save size={16} />{settled ? `本机已有 ${settled} 条结局` : '进度仅保存在本机'}</span>
    </div>
    <p className="key-hint">按空格键{hasSave ? '继续' : '开始'} · 游戏中按 Esc 暂停</p>
  </div>
}

function EggIcon() {
  return <span className="egg-icon"><Sparkles size={23} /></span>
}

function OnboardingScreen({ playSound, onLibrary }: { playSound: (id: SfxId) => void; onLibrary: () => void }) {
  return <div className="screen onboarding-screen">
    <PageHeading eyebrow="开局前，只约定三件事" title="你的 12 月，从 6,000 元开始" description="所有数字都是虚构演练；不会连接或修改你的真实账户。" />
    <div className="opening-balance"><span>12 月 1 日 09:00 到账</span><strong>6,000 <small>元</small></strong></div>
    <div className="rule-list">
      <div><Heart size={21} /><span><strong>固定心愿</strong><small>买下 480 元演出票，12 月 12 日赴约。</small></span></div>
      <div><ShieldCheck size={21} /><span><strong>财务底线</strong><small>付清 3,900 元固定支出，月底至少留下 300 元。</small></span></div>
      <div><Waves size={21} /><span><strong>附加愿望</strong><small>看海目标 1,200 元；它不是评价所有人的唯一答案。</small></span></div>
    </div>
    <div className="obligation-strip"><span>12/03 · 350</span><span>12/05 · 2,400</span><span>12/10 · 400</span><span>12/17 · 350</span><span>12/24 · 400</span></div>
    <button className="button primary large full" onClick={() => { playSound('pickup'); gameStore.confirmNewMonth() }}>收下 6,000 元，进入 12 月<ChevronRight size={19} /></button>
    <button className="button secondary full" onClick={() => { playSound('ui'); onLibrary() }}><Shuffle size={17} />生活游戏库 · 换一批心动商品</button>
    <button className="button ghost full" onClick={() => gameStore.saveAndExit()}><ArrowLeft size={17} />返回</button>
  </div>
}

function MonthRail({ currentDay, compact = false }: { currentDay: number; compact?: boolean }) {
  return <div className={`month-rail ${compact ? 'compact' : ''}`} aria-label={`发薪月进度，当前 ${currentDay} 日`}>
    {Array.from({ length: MONTH.days }, (_, index) => {
      const day = index + 1
      return <span key={day} className={`${day < currentDay ? 'past' : ''} ${day === currentDay ? 'current' : ''}`} title={`12 月 ${day} 日`}>{day === currentDay ? day : ''}</span>
    })}
  </div>
}

function MapScreen({ playSound }: { playSound: (id: SfxId) => void }) {
  const branch = gameStore.getActiveBranch()!
  const next = gameStore.getNextEvent()
  const day = getCurrentDay(branch)
  const summary = getSummary(branch)
  const inheritedCount = Object.keys(branch.inherited).length
  const happyCount = branch.records.filter((record) => record.kind === 'optional' && record.amount < 0).length
  return <div className="screen map-screen">
    <div className="screen-topline"><span className="world-badge"><span />平行世界 · 第 {branch.number} 局</span><span className="date-label">2026 年 12 月 {day} 日</span></div>
    <div className="journey-block"><span>快乐探索进度</span><strong>12 月 {day} 日</strong><small>不用看账，先把这个月的故事玩下去。</small></div>
    <MonthRail currentDay={day} />
    <div className="goal-row"><GoalPill icon={Ticket} label={summary.attended ? '现场热爱已收藏' : '12/12 演出约定'} done={summary.attended ? true : undefined} /><GoalPill icon={ShieldCheck} label="把日子过好" /><GoalPill icon={Waves} label="看海心愿" /></div>
    {next ? <div className="next-event">
      <span className="eyebrow">下一站 · {shortDate(next.day)} {next.time}</span>
      <h2>{next.title}</h2><p>{next.trigger}</p>
      <div className="next-fixed"><CalendarDays size={17} />日期到了，直接继续就好；记账在后台自动完成。</div>
      <button className="button primary large full" onClick={() => { playSound('ui'); gameStore.goToNextEvent() }}>{next.options[0].actionLabel ?? '继续下一份快乐'}<ChevronRight size={19} /></button>
      {inheritedCount > 0 && <button className="button secondary full" onClick={() => { playSound('move'); gameStore.fastForward() }}><FastForward size={18} />沿用后续选择并快进<span className="button-note">保留 {inheritedCount} 项</span></button>}
    </div> : <button className="button primary large full" onClick={() => gameStore.goToNextEvent()}>查看本月结局<ChevronRight size={19} /></button>}
    <div className="micro-stats"><span><Sparkles size={16} />已收藏 {happyCount} 个心动瞬间</span><span><RotateCcw size={16} />重开与回溯始终免费</span></div>
  </div>
}

function HoldToConfirm({ label, onComplete, disabled = false, duration = 1000, className = '' }: {
  label: string
  onComplete: () => void
  disabled?: boolean
  duration?: number
  className?: string
}) {
  const [progress, setProgress] = useState(0)
  const frame = useRef(0)
  const startAt = useRef(0)
  const completed = useRef(false)
  const stop = (): void => {
    cancelAnimationFrame(frame.current)
    frame.current = 0
  }
  const reset = (): void => {
    if (completed.current) return
    stop()
    setProgress(0)
  }
  const start = (): void => {
    if (disabled || frame.current || completed.current) return
    startAt.current = performance.now()
    const tick = (now: number): void => {
      const next = Math.min(1, (now - startAt.current) / duration)
      setProgress(next)
      if (next >= 1) {
        stop()
        completed.current = true
        navigator.vibrate?.(35)
        setProgress(1)
        window.setTimeout(() => {
          completed.current = false
          onComplete()
          setProgress(0)
        }, 180)
        return
      } else {
        frame.current = requestAnimationFrame(tick)
      }
    }
    frame.current = requestAnimationFrame(tick)
  }
  useEffect(() => stop, [])
  return <button
    className={`button hold-confirm ${className}`}
    disabled={disabled}
    onPointerDown={start}
    onPointerUp={reset}
    onPointerCancel={reset}
    onPointerLeave={reset}
    onContextMenu={(event) => event.preventDefault()}
    onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') start() }}
    onKeyUp={(event) => { if (event.key === 'Enter' || event.key === ' ') reset() }}
    aria-label={`长按确认：${label}`}
  >
    <span className="hold-caption">{disabled ? '先完成这一步' : `长按 · ${label}`}</span>
    <span className="hold-orbit" aria-hidden="true">
      <span className="hold-arc" style={{ background: `conic-gradient(var(--honey-500) ${progress * 100}%, var(--honey-100) 0%)` }} />
      <span className="hold-center"><strong>{Math.round(progress * 100)}%</strong><span>{completed.current ? '完成' : '长按'}</span></span>
    </span>
  </button>
}

function EventScreen({ playSound }: { playSound: (id: SfxId) => void }) {
  const branch = gameStore.getActiveBranch()!
  const event = gameStore.getNextEvent()!
  const balance = getBalance(branch)
  const [selectedId, setSelectedId] = useState(event.options[0].id)
  const selectedOption = event.options.find((option) => option.id === selectedId) ?? event.options[0]
  const selectedPurchase = event.kind === 'optional' && selectedOption.amount < 0
  const confirmDisabled = event.kind === 'optional' && balance + selectedOption.amount < 0
  const actionLabel = selectedOption.actionLabel ?? '继续这次选择'
  const confirm = (): void => {
    if (confirmDisabled) return
    if (selectedPurchase && needsPurchaseBattle(event)) {
      playSound('hit')
      gameStore.openBattle(event.id)
      return
    }
    if (selectedPurchase) navigator.vibrate?.(35)
    playSound(selectedPurchase ? 'win' : 'ui')
    gameStore.choose(event.id, selectedOption.id)
  }
  return <div className="screen event-screen">
    <div className="screen-topline"><span className="world-badge"><span />{shortDate(event.day)} · {event.time}</span><span>{event.kind === 'fixed' ? '必要支出' : '可选消费'}</span></div>
    <PageHeading eyebrow={event.kind === 'fixed' ? '先把日子过好' : event.scene === 'coat' ? '黄鼠狼来了' : '这个月的一个小决定'} title={event.title} description={event.trigger} />
    {event.food && <div className="desire-tags">{event.food.tags.map((tag) => <span key={tag}><Sparkles size={13} />{tag}</span>)}</div>}
    <div className="option-list" role="radiogroup" aria-label={`${event.title}选项`}>
      {event.options.map((option) => {
        const disabled = event.kind === 'optional' && balance + option.amount < 0
        const purchase = event.kind === 'optional' && option.amount < 0
        const single = event.options.length === 1
        const selected = option.id === selectedId
        const media = purchase ? productMediaFor(event) : undefined
        return <div className="option-shell" key={option.id}>
          <button role="radio" aria-checked={selected} className={`option-card ${single ? 'single' : purchase ? 'purchase' : 'choice'} ${selected ? 'selected' : ''} ${purchase && media ? 'with-media' : ''}`} disabled={disabled} onClick={() => { setSelectedId(option.id); playSound('ui') }}>
            <span className="selection-dot" aria-hidden="true">{selected && <Check size={15} />}</span>
            <span className="option-copy"><strong>{single ? '本期必要安排' : option.label}</strong><small>{option.description}</small>{purchase && <span className="purchase-prompt"><Sparkles size={14} />开心拿下，立即继续</span>}</span>
            {purchase && media && <span className="option-thumb" aria-hidden="true"><img src={media.src} alt="" loading="lazy" decoding="async" /></span>}
          </button>
          {purchase && media && <button type="button" className="product-detail" onClick={() => gameStore.openProductDetail(event.id)} aria-label={`${media.alt}：查看模拟推广详情`} title="进入模拟商品详情；不代表真实购买或商业合作"><span>推广</span>查看详情<Eye size={13} /></button>}
        </div>
      })}
    </div>
    {event.detail && <details className="event-details"><summary><Eye size={16} />查看这笔账的具体口径</summary><p>{event.detail}</p></details>}
    {Object.keys(branch.inherited).length > 0 && <button className="button secondary full fastforward-inline" title="当前未确认的修改不会保存" onClick={() => { playSound('move'); gameStore.fastForward() }}><FastForward size={18} />沿用后续选择并快进</button>}
    {selectedPurchase
      ? <HoldToConfirm label={actionLabel} disabled={confirmDisabled} duration={850} onComplete={confirm} className="event-confirm" />
      : <button className="button primary large full event-confirm" disabled={confirmDisabled} onClick={confirm}>{actionLabel}<ChevronRight size={20} /></button>}
    <p className="key-hint">上面选择，下面确认 · 选择后仍可回溯</p>
  </div>
}

function FeedbackScreen({ playSound }: { playSound: (id: SfxId) => void }) {
  const feedback = gameStore.getSnapshot().feedback!
  const event = gameStore.getEventById(feedback.eventId)
  const next = gameStore.getNextEvent()
  const purchase = event.kind === 'optional' && feedback.amount < 0
  if (purchase) {
    const chosenOption = event.options.find((option) => option.id === feedback.optionId)
    const streak = getPurchaseStreak(gameStore.getActiveBranch()!)
    const motherText = `${feedback.text}${streak > 1 ? ` 买啦买啦，快乐先收好；这已经是连续第 ${streak} 次心动，我可都记着呢。` : ' 这一笔我也记下来了，等你有空，我再慢慢跟你念叨。'}`
    const title = event.scene === 'concert' ? <>购票成功，<br />演出心愿已锁定</>
      : event.scene === 'coat' ? <>购买成功，<br />喜欢的外套到手了</>
        : event.scene === 'upgrade' ? <>加点成功，<br />先享受这一口</> : <>购买成功，<br />这份喜欢到手了</>
    return <div className="screen feedback-screen purchase-success">
      <div className="celebration-burst" aria-hidden="true">{Array.from({ length: 12 }, (_, index) => <span key={index} />)}</div>
      <span className="success-medal"><Check size={34} /></span>
      <span className="eyebrow">快乐到账 · 太会选了</span>
      <h1>{title}</h1>
      <CharacterDialogue role="唠叨丈母娘" text={motherText} voiceKey={feedback.voiceKey} />
      <div className="joy-streak"><Sparkles size={20} /><strong>{streak > 1 ? `快乐连击 × ${streak}` : '快乐图鉴 + 1'}</strong><span>{streak > 1 ? '心动连续兑现，小鸡也越来越兴奋' : '第一份快乐已经收藏'}</span></div>
      <div className="success-receipt"><span><ShoppingBag size={20} />{chosenOption?.reward ?? '本月快乐心愿'}</span><strong>快乐已到账</strong></div>
      <div className="success-note"><Sparkles size={17} />快乐已经兑现，不用看账。继续往前，看看这个月还会遇到什么。</div>
      <button className="button primary large full" autoFocus onClick={() => { playSound(feedback.crash ? 'hit' : 'win'); gameStore.continueAfterFeedback() }}>{next ? (next.options[0].actionLabel ?? '继续下一份快乐') : '看看快乐把我带到哪'}<ChevronRight size={19} /></button>
      <span className="footnote">心动瞬间已收藏 · 旅程会自动保存</span>
    </div>
  }
  const fixed = event.kind === 'fixed'
  return <div className="screen feedback-screen completion-screen">
    <span className="success-medal calm"><Check size={30} /></span>
    <span className="eyebrow">{fixed ? '必要支出已确认' : '这次选择已完成'}</span>
    <h1>{fixed ? '这一期，已经办妥' : '继续你的发薪月故事'}</h1>
    <CharacterDialogue role={feedback.role} text={feedback.text} voiceKey={feedback.voiceKey} />
    <div className="success-receipt"><span>{fixed ? <ShieldCheck size={20} /> : <Leaf size={20} />}{fixed ? '本期必要安排' : '本月这次选择'}</span><strong>{fixed ? '已办妥' : '已记录'}</strong></div>
    <div className="success-note"><Clock3 size={17} />{next ? <>下一件事：<strong>{shortDate(next.day)} {next.time} · {next.title}</strong></> : <>这个月的所有事件已处理，可以查看结局。</>}</div>
    <button className="button primary large full" autoFocus onClick={() => { playSound(next ? 'move' : 'win'); gameStore.continueAfterFeedback() }}>{next ? (next.options[0].actionLabel ?? '继续下一份快乐') : '看看这个月的结局'}<ChevronRight size={19} /></button>
    <span className="footnote">事件：{eventDate(event)} · 旅程已自动保存，回溯始终可用</span>
  </div>
}

function ProductDetailScreen({ playSound }: { playSound: (id: SfxId) => void }) {
  const snapshot = gameStore.getSnapshot()
  const event = gameStore.getEventById(snapshot.detailEventId!)
  const baseDetail = PRODUCT_DETAILS[event.scene]!
  const detail = event.food
    ? {
      ...baseDetail,
      merchant: event.food.merchant,
      delivery: event.food.delivery,
      stock: event.food.stock,
      orderAction: event.food.orderAction ?? `下单来一份${event.food.name}`,
      ...(event.food.originalPrice ? { originalPrice: event.food.originalPrice } : {}),
      ...(event.food.promotion ? { promotion: event.food.promotion } : {}),
    }
    : baseDetail
  const branch = gameStore.getActiveBranch()!
  const disabled = getBalance(branch) < detail.price
  const order = (): void => {
    if (disabled) return
    if (needsPurchaseBattle(event)) {
      playSound('hit')
      gameStore.openBattle(event.id)
    } else {
      navigator.vibrate?.(35)
      playSound('win')
      gameStore.choose(event.id, 'buy')
    }
  }
  return <div className="screen product-detail-screen">
    <button className="back-button" onClick={() => gameStore.closeProductDetail()}><ArrowLeft size={18} />返回本局</button>
    <span className="eyebrow">推广 · 模拟商品详情</span>
    <h1>{event.title}</h1>
    {event.food && <div className="desire-tags">{event.food.tags.map((tag) => <span key={tag}><Sparkles size={13} />{tag}</span>)}</div>}
    <div className="product-shop-card">
      <div className="shop-name"><ShoppingBag size={20} /><strong>{detail.merchant}</strong><span>已关注</span></div>
      <div className="detail-price"><strong>¥{detail.price}</strong><del>¥{detail.originalPrice}</del><span>{detail.promotion}</span></div>
      <div className="detail-stats"><span>评分 <strong>{detail.rating}</strong></span><span>{detail.sales}</span><span>{detail.stock}</span></div>
      <div className="detail-service"><span><Clock3 size={17} />{detail.delivery}</span><span><ShieldCheck size={17} />{detail.service}</span></div>
      <p>商品、店铺、库存和订单均为模拟演示，不发生真实支付；下单只影响当前游戏分支。</p>
    </div>
    <HoldToConfirm label={disabled ? '暂时无法下单' : detail.orderAction} disabled={disabled} duration={800} onComplete={order} className="order-button" />
  </div>
}

function PurchaseBattleScreen({ playSound }: { playSound: (id: SfxId) => void }) {
  const event = gameStore.getEventById(gameStore.getSnapshot().detailEventId!)
  const copy = battleCopyFor(event)
  const battleKey = event.food?.battleKey ?? event.scene
  const buyOption = event.options.find((option) => option.id === 'buy')!
  const [showFriend, setShowFriend] = useState(false)
  const [reason, setReason] = useState<string | null>(null)
  useEffect(() => {
    const timer = window.setTimeout(() => setShowFriend(true), 650)
    return () => window.clearTimeout(timer)
  }, [])
  const reasons = ['真心喜欢', '确实有用', '就想奖励自己']
  return <div className="screen battle-screen">
    <span className="eyebrow">下单前 · 两种意见</span>
    <h1>先停一下，再决定</h1>
    <p className="battle-intro">不用服从任何一方。听完，再把你自己的理由留下。</p>
    <div className="battle-stage">
      <CharacterDialogue role="节俭老丈人" text={copy.father} voiceKey={`father-${battleKey}`} />
      {showFriend && <CharacterDialogue role="热心闺蜜" text={copy.friend} voiceKey={`friend-${battleKey}`} queue />}
    </div>
    <div className="reason-picker"><strong>你买它，是因为什么？</strong><div>{reasons.map((item) => <button key={item} data-reason={item} aria-pressed={reason === item} className={reason === item ? 'selected' : ''} onClick={() => { setReason(item); playSound('ui') }}>{item}</button>)}</div></div>
    <HoldToConfirm label={`${reason ? `就选“${reason}”，` : '先选一个理由'}${buyOption.actionLabel}`} disabled={!reason || !showFriend} duration={1200} onComplete={() => { navigator.vibrate?.(35); playSound('win'); gameStore.choose(event.id, 'buy', reason!) }} className="battle-confirm" />
    <button className="button ghost full" onClick={() => gameStore.closeBattle()}>先不买，返回上一步</button>
  </div>
}

function SettlementScreen({ playSound }: { playSound: (id: SfxId) => void }) {
  const branch = gameStore.getActiveBranch()!
  if (branch.ending === 'crash' && branch.crash) return <CashCrashSettlement branch={branch} playSound={playSound} />
  const summary = getSummary(branch)
  const ending = ENDINGS[branch.ending!]
  const deficit = branch.ending === 'deficit'
  const canCompare = Boolean(gameStore.getComparePair())
  return <div className={`screen settlement-screen ending-${branch.ending}`}>
    <span className="eyebrow">{ending.eyebrow}</span>
    {branch.ending === 'double' && <div className="victory-medal" aria-label="双心愿胜利大勋章"><span className="medal-ribbon left" /><Medal size={92} /><span className="medal-ribbon right" /><strong>双心愿胜利</strong></div>}
    <div className="ending-title"><span className="ending-icon">{deficit ? <CircleAlert size={28} /> : branch.ending === 'double' ? <Sparkles size={28} /> : <Leaf size={28} />}</span><div><h1>{ending.label}</h1><p>{ending.description}</p></div></div>
    {deficit ? <div className="deficit-box"><span>{shortDate(branch.settledDay!)} · {branch.deficitEventTitle}</span><strong>还差 {money(branch.deficitAmount)} 元</strong><small>当前模拟余额 {money(getBalance(branch))} 元，没有把余额扣成负数。</small></div> : <div className="final-balance"><span>12 月 31 日 · 最终模拟余额</span><strong>{money(summary.balance)}<small>元</small></strong><span>第 {branch.number} 局 · 已完整保存</span></div>}
    <div className="outcome-list">
      <OutcomeRow label="固定支出全部覆盖" done={!deficit} detail={deficit ? `停在 12 月 ${branch.settledDay} 日` : '房租与四期基础生活共 3,900 元'} />
      <OutcomeRow label="参加 12 月 12 日演出" done={summary.attended} detail={summary.attended ? '480 元 · 固定心愿已完成' : '心愿缺席，仍可从 12 月 10 日回溯'} />
      <OutcomeRow label="留下 300 元财务底线" done={!deficit && summary.floorReady} detail={deficit ? '本局提前结算' : `当前 ${money(summary.balance)} 元`} />
      <OutcomeRow label="看海留下 1,200 元" done={!deficit && summary.seaReady} detail={deficit ? '本局提前结算' : summary.seaReady ? '愿望已达成' : `还差 ${money(MONTH.seaGoal - summary.balance)} 元`} />
      <OutcomeRow label="把喜欢的外套带回来" done={summary.coat} neutral detail={summary.coat ? '900 元 · 这是你的选择，不是扣分项' : '本局没有购买外套'} />
    </div>
    <ShoppingList branch={branch} />
    <div className="settlement-actions">
      <button className="button primary large full" onClick={() => { playSound('ui'); gameStore.openRewind() }}><RotateCcw size={19} />回到一个决定前</button>
      <div className="button-grid"><button className="button secondary" onClick={() => gameStore.openReplay()}><History size={18} />逐笔回放</button><button className="button secondary" onClick={() => { playSound('move'); gameStore.restartMonth() }}><Play size={18} />从月初重开</button></div>
      {canCompare ? <button className="button secondary full" onClick={() => { playSound('ui'); gameStore.openCompare() }}><GitCompareArrows size={18} />与上一条路线对比</button> : <p className="unlock-hint"><GitCompareArrows size={16} />再完成一条分支，就能并排看两种过法。</p>}
      {!deficit && <button className="button ghost full" onClick={() => gameStore.openDecision()}><NotebookPen size={18} />保存一张本地决定卡</button>}
    </div>
  </div>
}

function shoppingCritique(branch: Branch, shopping: ShoppingBreakdown): string {
  const biggest = shopping.biggest
  if (branch.ending === 'crash') {
    if (!biggest) return '这次不是“突然没钱”，是账单一直在等你停下来。别再把它叫意外。'
    return `别装了，这不是突然没钱，是 ${shopping.decisions} 次心动合谋，一共剁掉 ${money(shopping.total)} 元。最大一刀《${biggest.title}》${money(biggest.amount)} 元，直接把未来必要开支挤出了 ${money(branch.crash?.shortfall ?? 0)} 元缺口。`
  }
  if (branch.ending === 'missed') {
    if (!biggest) return '0 次心动，余额最好看，也最没内容。你不是省钱，是把心愿活活放空了。'
    return `花了 ${money(shopping.total)} 元，却连 12 月 12 日的演出都放掉了。最大一刀《${biggest.title}》留下了，心愿却空了，这账真谈不上漂亮。`
  }
  if (branch.ending === 'moonlight') {
    return biggest ? `热爱保住了，余粮没了。最大一刀《${biggest.title}》${money(biggest.amount)} 元；月底紧张不是剧情，是你亲手写下的。` : '一分钱没花，却把月光当成一种生活哲学，这也算另一种极端。'
  }
  if (branch.ending === 'grounded') {
    return biggest ? `最大一刀《${biggest.title}》${money(biggest.amount)} 元。别把这叫做节俭，这叫会挑；喜欢的东西买得漂亮，代价也写得清楚。` : '你守住了底线，但什么也没买。安全是真安全，故事也是真淡。'
  }
  if (branch.ending === 'double') {
    return biggest ? `最大一刀《${biggest.title}》${money(biggest.amount)} 元，但快乐和底线都没输。这不是抠出来的，是把冲动修出了形状。` : '没靠剁手也完成了双心愿。难得，难得，这次冲动真没赢。'
  }
  return biggest ? `最大一刀《${biggest.title}》${money(biggest.amount)} 元。别怪日期太狠，是你每次都觉得自己只差一点点。` : '账单没拦你，是现实替你按下了暂停。'
}

function ShoppingList({ branch }: { branch: Branch }) {
  const shopping = getShoppingBreakdown(branch)
  return <section className="shopping-list" aria-label="剁手清单">
    <div className="section-label"><ShoppingBag size={17} />剁手清单 · 不客气版</div>
    <div className="shopping-summary"><span>{shopping.decisions} 次心动</span><strong>{money(shopping.total)} 元</strong><small>{shopping.biggest ? `最大一笔：《${shopping.biggest.title}》${money(shopping.biggest.amount)} 元` : '没有一笔可选消费'}</small></div>
    {shopping.items.length > 0 && <div className="shopping-items">{shopping.items.map((item) => <div key={item.eventId}><span>12 月 {item.lastDay} 日 · {item.title}</span><strong>{item.count > 1 ? `${item.count} 次 · ` : ''}{money(item.amount)} 元</strong></div>)}</div>}
    <p className="sharp-critique">{shoppingCritique(branch, shopping)}</p>
  </section>
}

function CashCrashSettlement({ branch, playSound }: { branch: Branch; playSound: (id: SfxId) => void }) {
  const crash = branch.crash!
  const canCompare = Boolean(gameStore.getComparePair())
  return <div className="screen settlement-screen ending-crash">
    <span className="eyebrow">12 月 {crash.day} 日 · 购买庆祝之后</span>
    <div className="ending-title"><span className="ending-icon"><CircleAlert size={30} /></span><div><h1>可自由花的钱，没了</h1><p>快乐已经拿到手，但接下来的必要生活不会被取消。这条时间线在这里把代价摊开。</p></div></div>
    <div className="crash-hero"><div><span>当前模拟余额</span><strong>{money(crash.balance)} 元</strong></div><div><span>未来 14 天必要开支</span><strong>{money(crash.required)} 元</strong></div><div className="crash-shortfall"><span>确定缺口</span><strong>−{money(crash.shortfall)} 元</strong></div></div>
    <div className="days-warning"><Clock3 size={21} /><span><strong>这个月还剩 {crash.remainingMonthDays} 天。</strong>不是月底才需要钱；下一笔必要开支已经在日历上等你。</span></div>
    <div className="crash-list"><span className="section-label"><CalendarDays size={17} />接下来仍要支付</span>{crash.items.map((item) => <div key={`${item.date}-${item.label}`}><span>{item.date} · {item.label}</span><strong>{money(item.amount)} 元</strong></div>)}</div>
    <ShoppingList branch={branch} />
    <div className="crash-dialogue"><CharacterDialogue role="唠叨丈母娘" voiceKey="mother-crash-v3" text={`现在轮到我了。刚才那一串“就想奖励自己”，我可是一次没落地记着呢。别拿这句话当万能挡箭牌：${getPurchaseStreak(branch)} 连击收好了，接下来的饭和生活，你自己说怎么办？`} /></div>
    <div className="settlement-actions">
      <button className="button primary large full" onClick={() => { playSound('ui'); gameStore.openRewind() }}><RotateCcw size={19} />回到一个消费决定前</button>
      <div className="button-grid"><button className="button secondary" onClick={() => gameStore.openReplay()}><History size={18} />查看消费轨迹</button><button className="button secondary" onClick={() => { playSound('move'); gameStore.restartMonth() }}><Play size={18} />从月初重开</button></div>
      {canCompare && <button className="button secondary full" onClick={() => gameStore.openCompare()}><GitCompareArrows size={18} />和另一条路线对比</button>}
    </div>
  </div>
}

function OutcomeRow({ label, done, detail, neutral = false }: { label: string; done: boolean; detail: string; neutral?: boolean }) {
  return <div className={`outcome-row ${done ? 'done' : neutral ? 'neutral' : 'not-done'}`}><span className="outcome-icon">{done ? <Check size={16} /> : neutral ? <ShoppingBag size={16} /> : <X size={16} />}</span><span><strong>{label}</strong><small>{detail}</small></span></div>
}

function ReplayScreen({ playSound }: { playSound: (id: SfxId) => void }) {
  const branch = gameStore.getActiveBranch()!
  return <div className="screen replay-screen">
    <button className="back-button" onClick={() => gameStore.backToSettlement()}><ArrowLeft size={18} />返回结局</button>
    <PageHeading eyebrow={`第 ${branch.number} 局 · 原账只读`} title="这个余额，是一天天走出来的" description="固定收支只能查看；每个可选消费都可以回到选择前，旧分支不会被覆盖。" />
    <div className="ledger-head"><span>日期与事件</span><span>金额</span><span>结余</span></div>
    <div className="ledger-list">
      {branch.records.map((record, index) => <div className="ledger-row" key={`${record.eventId}-${index}`}>
        <div className="ledger-event"><span>{shortDate(record.day)} · {record.time}</span><strong>{record.title}</strong><small>{record.optionLabel}</small></div>
        <Amount value={record.amount} signed /><strong className="ledger-after">{money(record.after)}</strong>
        {record.kind === 'optional' && <button className="rewind-mini" onClick={() => { playSound('ui'); gameStore.rewindTo(record.eventId) }}><History size={15} />回到选择前</button>}
      </div>)}
    </div>
    <div className="ledger-total"><span>当前分支共 {branch.records.length} 条记录</span><strong>余额 {money(getBalance(branch))} 元</strong></div>
  </div>
}

function RewindScreen({ playSound }: { playSound: (id: SfxId) => void }) {
  const branch = gameStore.getActiveBranch()!
  const records = getOptionalRecords(branch)
  return <div className="screen rewind-screen">
    <button className="back-button" onClick={() => gameStore.backToSettlement()}><ArrowLeft size={18} />返回结局</button>
    <PageHeading eyebrow="免费重生，不丢旧结局" title="只改一个决定，也可以" description="选择节点后会创建新分支。后续旧选择可以沿用；若余额不足，会停下来让你重新决定。" />
    <button className="button primary large full" onClick={() => { playSound('move'); gameStore.restartMonth() }}><Play size={19} />从 12 月 1 日完整重开</button>
    <div className="section-label"><History size={17} />或者，回到一个具体选择</div>
    <div className="rewind-list">
      {records.map((record) => {
        const event = EVENT_MAP.get(record.eventId)!
        return <button className="rewind-card" key={record.eventId} onClick={() => { playSound('ui'); gameStore.rewindTo(record.eventId) }}>
          <span><small>{shortDate(record.day)} · {record.time}</small><strong>{record.title}</strong><em>原选择：{record.optionLabel}</em></span><span className="rewind-action">回到选择前<ChevronRight size={17} /></span>
          <span className="sr-only">事件口径：{event.detail}</span>
        </button>
      })}
    </div>
  </div>
}

function CompareScreen() {
  const pair = gameStore.getComparePair()!
  const [current, previous] = pair
  const a = getSummary(current)
  const b = getSummary(previous)
  const comparable = a.endDay === MONTH.days && b.endDay === MONTH.days
  return <div className="screen compare-screen">
    <button className="back-button" onClick={() => gameStore.backToSettlement()}><ArrowLeft size={18} />返回当前结局</button>
    <PageHeading eyebrow="同一个 12 月，两种过法" title="差别不只在余额" description={`当前第 ${current.number} 局，对比第 ${previous.number} 局。两条旧分支都保持只读。`} />
    <div className="compare-heroes"><CompareHero label={`第 ${current.number} 局 · 当前`} branch={current} current /><CompareHero label={`第 ${previous.number} 局 · 对照`} branch={previous} /></div>
    <div className="compare-difference"><span>月底余额差</span><strong>{comparable ? `${a.balance - b.balance >= 0 ? '+' : '−'}${money(Math.abs(a.balance - b.balance))} 元` : '结算日不同'}</strong><small>{comparable ? '差额只是结果之一，心愿变化请一起看。' : '缺口路线与完整月份不直接比较最终余额。'}</small></div>
    <div className="compare-table" role="table" aria-label="路线差异">
      <CompareRow label="加点次数" a={`${a.upgrades} 次`} b={`${b.upgrades} 次`} />
      <CompareRow label="加点金额" a={`${a.upgradeSpend} 元`} b={`${b.upgradeSpend} 元`} />
      <CompareRow label="演出" a={a.attended ? '已参加' : '缺席'} b={b.attended ? '已参加' : '缺席'} />
      <CompareRow label="外套" a={a.coat ? '已购买' : '未购买'} b={b.coat ? '已购买' : '未购买'} />
      <CompareRow label="商品数量" a={`${a.items} 件`} b={`${b.items} 件`} />
      <CompareRow label="看海目标" a={a.seaReady ? '已达成' : `差 ${money(Math.max(0, MONTH.seaGoal - a.balance))} 元`} b={b.seaReady ? '已达成' : `差 ${money(Math.max(0, MONTH.seaGoal - b.balance))} 元`} />
    </div>
    <button className="button primary large full" onClick={() => gameStore.openRewind()}><RotateCcw size={19} />再改一个决定</button>
  </div>
}

function CompareHero({ label, branch, current = false }: { label: string; branch: Branch; current?: boolean }) {
  const summary = getSummary(branch)
  return <div className={`compare-hero ${current ? 'current' : ''}`}><span>{label}</span><strong>{money(summary.balance)}<small>元</small></strong><em>{summary.endingLabel}</em><small>结束于 12 月 {summary.endDay} 日</small></div>
}

function CompareRow({ label, a, b }: { label: string; a: string; b: string }) {
  return <div className="compare-row" role="row"><span role="cell">{a}</span><strong role="columnheader">{label}</strong><span role="cell">{b}</span></div>
}

const CARD_STATUS = {
  pending: '待执行', done: '已做', skipped: '未做', rescheduled: '改期',
} as const

function DecisionScreen({ playSound }: { playSound: (id: SfxId) => void }) {
  const snapshot = gameStore.getSnapshot()
  const [reason, setReason] = useState('')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const fromTitle = snapshot.decisionReturn === 'title'
  const branch = gameStore.getActiveBranch()
  const records = branch && !fromTitle ? getOptionalRecords(branch) : []
  const draft = records.find((record) => record.eventId === snapshot.cardDraftEventId) ?? records[0]
  return <div className="screen decision-screen">
    <button className="back-button" onClick={() => gameStore.closeDecision()}><ArrowLeft size={18} />{fromTitle ? '返回首页' : '返回结局'}</button>
    <PageHeading eyebrow="只记录，不核验" title={fromTitle ? '我的本地决定卡' : '把一件想做的事留下来'} description="决定卡只保存在当前浏览器。它不会扣真实资金，也不会把“已做”当成系统已经核账。" />
    {!fromTitle && draft && <div className="decision-form">
      <label htmlFor="decision-select">选择本局的一件事</label>
      <select id="decision-select" value={draft.eventId} onChange={(event) => gameStore.setCardDraft(event.target.value)}>
        {records.map((record) => <option key={record.eventId} value={record.eventId}>{shortDate(record.day)} · {record.title} · {record.optionLabel}</option>)}
      </select>
      <div className="decision-preview"><span>模拟金额</span><strong>{draft.amount === 0 ? '未新增支出' : `${money(Math.abs(draft.amount))} 元`}</strong><small>决定日期：{shortDate(draft.day)} {draft.time} · 人工回填：2027 年 1 月 3 日 20:00 后</small></div>
      <label htmlFor="decision-reason">当时的理由（可留空，最多 80 字）</label>
      <textarea id="decision-reason" value={reason} maxLength={80} onChange={(event) => setReason(event.target.value)} placeholder="例如：演出不想错过，但外套可以等下个月。" />
      <button className="button primary large full" onClick={() => { playSound('pickup'); gameStore.saveCard(reason) }}><NotebookPen size={19} />保存到本机</button>
    </div>}
    <div className="section-label"><ListChecks size={17} />已保存 · {snapshot.cards.length} 张</div>
    {snapshot.cards.length === 0 ? <div className="empty-state"><NotebookPen size={28} /><strong>还没有决定卡</strong><p>完成一条非缺口月末路线后，可以保存一个真实生活中想尝试的做法。</p></div> : <div className="card-list">{snapshot.cards.map((card) => <DecisionCardItem key={card.id} card={card} snapshot={snapshot} deleting={deleteId === card.id} onDeleteAsk={() => setDeleteId(card.id)} onDeleteCancel={() => setDeleteId(null)} onDelete={() => { playSound('ui'); gameStore.deleteCard(card.id); setDeleteId(null) }} />)}</div>}
  </div>
}

function DecisionCardItem({ card, snapshot, deleting, onDeleteAsk, onDeleteCancel, onDelete }: {
  card: DecisionCard; snapshot: GameSnapshot; deleting: boolean
  onDeleteAsk: () => void; onDeleteCancel: () => void; onDelete: () => void
}) {
  const branch = snapshot.branches.find((item) => item.id === card.branchId)
  const reviewOpen = Date.now() >= new Date(card.reviewAt).getTime()
  return <article className="decision-card">
    <div className="card-top"><span className={`status-badge status-${card.status}`}>{CARD_STATUS[card.status]}</span><span>第 {branch?.number ?? '—'} 局 · 玩家自述</span></div>
    <h3>{card.title}</h3><p>{card.reason || '没有另写理由，保留这个决定本身。'}</p>
    <div className="card-meta"><span>{card.amount === 0 ? '未新增支出' : `${money(card.amount)} 元`}</span><span>回填：2027/01/03 20:00 后</span></div>
    {reviewOpen && <div className="card-status-actions">{(Object.keys(CARD_STATUS) as (keyof typeof CARD_STATUS)[]).map((status) => <button key={status} className={card.status === status ? 'selected' : ''} onClick={() => gameStore.setCardStatus(card.id, status)}>{CARD_STATUS[status]}</button>)}</div>}
    {!reviewOpen && <small className="review-note"><Clock3 size={14} />到回填时点后，可人工标记已做、未做或改期。</small>}
    {deleting ? <div className="delete-confirm"><span>确认从本机删除？</span><button onClick={onDelete}>确认删除</button><button onClick={onDeleteCancel}>取消</button></div> : <button className="delete-card" onClick={onDeleteAsk}><Trash2 size={15} />删除这张卡</button>}
  </article>
}

export function GameScreen({ snapshot, onNew, playSound, onLibrary }: { snapshot: GameSnapshot; onNew: () => void; playSound: (id: SfxId) => void; onLibrary: () => void }) {
  switch (snapshot.screen) {
    case 'title': return <TitleScreen snapshot={snapshot} onNew={onNew} playSound={playSound} />
    case 'onboarding': return <OnboardingScreen playSound={playSound} onLibrary={onLibrary} />
    case 'map': return <MapScreen playSound={playSound} />
    case 'event': return <EventScreen key={gameStore.getNextEvent()?.id} playSound={playSound} />
    case 'feedback': return <FeedbackScreen playSound={playSound} />
    case 'settlement': return <SettlementScreen playSound={playSound} />
    case 'replay': return <ReplayScreen playSound={playSound} />
    case 'rewind': return <RewindScreen playSound={playSound} />
    case 'compare': return <CompareScreen />
    case 'decision': return <DecisionScreen playSound={playSound} />
    case 'product-detail': return <ProductDetailScreen playSound={playSound} />
    case 'battle': return <PurchaseBattleScreen key={gameStore.getSnapshot().detailEventId} playSound={playSound} />
    default: return null
  }
}
