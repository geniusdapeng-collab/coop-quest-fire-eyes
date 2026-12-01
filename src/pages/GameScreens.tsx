import { useState } from 'react'
import {
  ArrowLeft, Calculator, CalendarDays, Check, ChevronRight, CircleAlert, Clock3,
  Eye, FastForward, GitCompareArrows, Heart, History, Home as HomeIcon, Leaf,
  ListChecks, MessageCircleHeart, NotebookPen, PiggyBank, Play, RotateCcw,
  Save, ShieldCheck, ShoppingBag, Sparkles, Ticket, Trash2, Utensils, WalletCards,
  Waves, X,
} from 'lucide-react'
import { ENDINGS, EVENT_MAP, MONTH, eventDate, shortDate } from '@/game/content'
import { getBalance, getCurrentDay, getNextFixed, getOptionalRecords, getRemainingFixed, getSummary } from '@/game/model'
import { gameStore } from '@/game/store'
import type { SfxId } from '@/game/audio'
import type { Branch, DecisionCard, GameSnapshot } from '@/game/types'

export function money(value: number): string {
  return `${value < 0 ? '−' : ''}${Math.abs(value).toLocaleString('zh-CN')}`
}

function Amount({ value, signed = false }: { value: number; signed?: boolean }) {
  const text = signed && value > 0 ? `+${money(value)}` : money(value)
  return <span className={value > 0 ? 'money positive' : value < 0 ? 'money negative' : 'money'}>{text} 元</span>
}

function RoleMark({ role }: { role: '节俭老丈人' | '唠叨丈母娘' | '发薪月旁白' }) {
  const Icon = role === '节俭老丈人' ? Calculator : role === '唠叨丈母娘' ? MessageCircleHeart : Sparkles
  return <span className={`role-mark ${role === '节俭老丈人' ? 'father' : role === '唠叨丈母娘' ? 'mother' : 'narrator'}`}><Icon size={20} /></span>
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
      <h1>把这个月，<br /><em>换个过法。</em></h1>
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

function OnboardingScreen({ playSound }: { playSound: (id: SfxId) => void }) {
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
  const balance = getBalance(branch)
  const remaining = getRemainingFixed(branch)
  const nextFixed = getNextFixed(branch)
  const summary = getSummary(branch)
  const inheritedCount = Object.keys(branch.inherited).length
  return <div className="screen map-screen">
    <div className="screen-topline"><span className="world-badge"><span />平行世界 · 第 {branch.number} 局</span><span className="date-label">2026 年 12 月 {day} 日</span></div>
    <div className="balance-block"><span>当前模拟余额</span><strong>{money(balance)}<small>元</small></strong><span className="balance-sub">剩余固定支出 {money(remaining)} 元</span></div>
    <MonthRail currentDay={day} />
    <div className="goal-row"><GoalPill icon={Ticket} label={summary.attended ? '演出已保留' : '12/12 演出'} done={summary.attended ? true : undefined} /><GoalPill icon={ShieldCheck} label="月底 300 元底线" /><GoalPill icon={Waves} label="看海 1,200 元" /></div>
    {next ? <div className="next-event">
      <span className="eyebrow">下一站 · {shortDate(next.day)} {next.time}</span>
      <h2>{next.title}</h2><p>{next.trigger}</p>
      <div className="next-fixed">{nextFixed ? <><CalendarDays size={17} />下一固定支出：{shortDate(nextFixed.day)} · {money(Math.abs(nextFixed.options[0].amount))} 元</> : <><Check size={17} />固定支出已全部覆盖</>}</div>
      <button className="button primary large full" onClick={() => { playSound('ui'); gameStore.goToNextEvent() }}>前往这个事件<ChevronRight size={19} /></button>
      {inheritedCount > 0 && <button className="button secondary full" onClick={() => { playSound('move'); gameStore.fastForward() }}><FastForward size={18} />沿用后续选择并快进<span className="button-note">保留 {inheritedCount} 项</span></button>}
    </div> : <button className="button primary large full" onClick={() => gameStore.goToNextEvent()}>查看本月结算<ChevronRight size={19} /></button>}
    <div className="micro-stats"><span><Utensils size={16} />已加点 {summary.upgrades} 次 · {summary.upgradeSpend} 元</span><span><ShoppingBag size={16} />已买商品 {summary.items} 件</span></div>
  </div>
}

function EventScreen({ playSound }: { playSound: (id: SfxId) => void }) {
  const branch = gameStore.getActiveBranch()!
  const event = gameStore.getNextEvent()!
  const balance = getBalance(branch)
  const remaining = getRemainingFixed(branch)
  return <div className="screen event-screen">
    <div className="screen-topline"><span className="world-badge"><span />{shortDate(event.day)} · {event.time}</span><span>{event.kind === 'fixed' ? '必要支出' : '可选消费'}</span></div>
    <PageHeading eyebrow={event.kind === 'fixed' ? '先把日子过好' : event.scene === 'coat' ? '黄鼠狼来了' : '这个月的一个小决定'} title={event.title} description={event.trigger} />
    <div className="event-ledger"><div><span>选择前余额</span><strong>{money(balance)} 元</strong></div><div><span>尚未支付的固定支出</span><strong>{money(remaining)} 元</strong></div></div>
    <div className="option-list" role="group" aria-label={`${event.title}选项`}>
      {event.options.map((option, index) => {
        const after = balance + option.amount
        const disabled = event.kind === 'optional' && after < 0
        const purchase = event.kind === 'optional' && option.amount < 0
        const single = event.options.length === 1
        const visibleLabel = single ? '确认支付并继续' : option.label
        return <button key={option.id} className={`option-card option-${index} ${purchase ? 'purchase' : 'choice'} ${single ? 'single' : ''}`} disabled={disabled} onClick={() => { playSound(purchase ? 'win' : 'ui'); gameStore.choose(event.id, option.id) }}>
          <span className="option-key">{index + 1}</span><span className="option-copy"><strong>{visibleLabel}</strong><small>{option.description}</small>{purchase && <span className="purchase-prompt"><Sparkles size={14} />开心拿下，立即继续</span>}</span><span className="option-amount"><Amount value={option.amount} signed />{disabled && <small>余额不足</small>}<ChevronRight size={18} /></span>
        </button>
      })}
    </div>
    {event.detail && <details className="event-details"><summary><Eye size={16} />查看这笔账的具体口径</summary><p>{event.detail}</p></details>}
    <p className="key-hint">按数字键 {event.options.map((_, index) => index + 1).join('／')} 选择 · 选择后仍可回溯</p>
  </div>
}

function FeedbackScreen({ playSound }: { playSound: (id: SfxId) => void }) {
  const feedback = gameStore.getSnapshot().feedback!
  const event = EVENT_MAP.get(feedback.eventId)!
  const next = gameStore.getNextEvent()
  const purchase = event.kind === 'optional' && feedback.amount < 0
  if (purchase) {
    const title = event.scene === 'concert' ? <>购票成功，<br />演出心愿已锁定</>
      : event.scene === 'coat' ? <>购买成功，<br />喜欢的外套到手了</>
        : event.scene === 'upgrade' ? <>加点成功，<br />先享受这一口</> : <>购买成功，<br />这份喜欢到手了</>
    return <div className="screen feedback-screen purchase-success">
      <div className="celebration-burst" aria-hidden="true">{Array.from({ length: 12 }, (_, index) => <span key={index} />)}</div>
      <span className="success-medal"><Check size={34} /></span>
      <span className="eyebrow">购买成功 · 恭喜你</span>
      <h1>{title}</h1>
      <p className="success-lead">{feedback.role}为你鼓掌：{feedback.text}</p>
      <div className="success-receipt"><span><ShoppingBag size={20} />{event.shortTitle}</span><strong>{money(Math.abs(feedback.amount))} 元</strong></div>
      <div className="success-note"><Sparkles size={17} />快乐已经兑现，先不用回到账页。继续往前，看看这个月还会遇到什么。</div>
      <button className="button primary large full" autoFocus onClick={() => { playSound('win'); gameStore.continueAfterFeedback() }}>{next ? '继续下一件事' : '查看这个月的结局'}<ChevronRight size={19} /></button>
      <span className="footnote">购买结果已写入模拟账本 · 发薪月可从顶部主动查看</span>
    </div>
  }
  const fixed = event.kind === 'fixed'
  return <div className="screen feedback-screen completion-screen">
    <span className="success-medal calm"><Check size={30} /></span>
    <span className="eyebrow">{fixed ? '必要支出已确认' : '这次选择已完成'}</span>
    <h1>{fixed ? '这一期，已经办妥' : '继续你的发薪月故事'}</h1>
    <p className="success-lead">{feedback.role}：{feedback.text}</p>
    <div className="success-receipt"><span>{fixed ? <ShieldCheck size={20} /> : <Leaf size={20} />}{event.shortTitle}</span><strong>{money(Math.abs(feedback.amount))} 元</strong></div>
    <div className="success-note"><Clock3 size={17} />{next ? <>下一件事：<strong>{shortDate(next.day)} {next.time} · {next.title}</strong></> : <>这个月的所有事件已处理，可以查看结局。</>}</div>
    <button className="button primary large full" autoFocus onClick={() => { playSound(next ? 'move' : 'win'); gameStore.continueAfterFeedback() }}>{next ? '继续下一件事' : '查看月末结局'}<ChevronRight size={19} /></button>
    <span className="footnote">事件：{eventDate(event)} · 当前余额不在此页展示，可在顶部主动查看发薪月</span>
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
    <div className="ending-title"><span className="ending-icon">{deficit ? <CircleAlert size={28} /> : branch.ending === 'double' ? <Sparkles size={28} /> : <Leaf size={28} />}</span><div><h1>{ending.label}</h1><p>{ending.description}</p></div></div>
    {deficit ? <div className="deficit-box"><span>{shortDate(branch.settledDay!)} · {branch.deficitEventTitle}</span><strong>还差 {money(branch.deficitAmount)} 元</strong><small>当前模拟余额 {money(getBalance(branch))} 元，没有把余额扣成负数。</small></div> : <div className="final-balance"><span>12 月 31 日 · 最终模拟余额</span><strong>{money(summary.balance)}<small>元</small></strong><span>第 {branch.number} 局 · 已完整保存</span></div>}
    <div className="outcome-list">
      <OutcomeRow label="固定支出全部覆盖" done={!deficit} detail={deficit ? `停在 12 月 ${branch.settledDay} 日` : '房租与四期基础生活共 3,900 元'} />
      <OutcomeRow label="参加 12 月 12 日演出" done={summary.attended} detail={summary.attended ? '480 元 · 固定心愿已完成' : '心愿缺席，仍可从 12 月 10 日回溯'} />
      <OutcomeRow label="留下 300 元财务底线" done={!deficit && summary.floorReady} detail={deficit ? '本局提前结算' : `当前 ${money(summary.balance)} 元`} />
      <OutcomeRow label="看海留下 1,200 元" done={!deficit && summary.seaReady} detail={deficit ? '本局提前结算' : summary.seaReady ? '愿望已达成' : `还差 ${money(MONTH.seaGoal - summary.balance)} 元`} />
      <OutcomeRow label="把喜欢的外套带回来" done={summary.coat} neutral detail={summary.coat ? '900 元 · 这是你的选择，不是扣分项' : '本局没有购买外套'} />
    </div>
    <div className="settlement-actions">
      <button className="button primary large full" onClick={() => { playSound('ui'); gameStore.openRewind() }}><RotateCcw size={19} />回到一个决定前</button>
      <div className="button-grid"><button className="button secondary" onClick={() => gameStore.openReplay()}><History size={18} />逐笔回放</button><button className="button secondary" onClick={() => { playSound('move'); gameStore.restartMonth() }}><Play size={18} />从月初重开</button></div>
      {canCompare ? <button className="button secondary full" onClick={() => { playSound('ui'); gameStore.openCompare() }}><GitCompareArrows size={18} />与上一条路线对比</button> : <p className="unlock-hint"><GitCompareArrows size={16} />再完成一条分支，就能并排看两种过法。</p>}
      {!deficit && <button className="button ghost full" onClick={() => gameStore.openDecision()}><NotebookPen size={18} />保存一张本地决定卡</button>}
    </div>
  </div>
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
    <div className="role-quote crash-quote"><RoleMark role="节俭老丈人" /><div><strong>节俭老丈人</strong><blockquote>刚才买到喜欢的东西，不需要后悔。现在我们把这条时间线倒回去，看看哪一笔可以让快乐和生活都留下来。</blockquote></div></div>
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

export function GameScreen({ snapshot, onNew, playSound }: { snapshot: GameSnapshot; onNew: () => void; playSound: (id: SfxId) => void }) {
  switch (snapshot.screen) {
    case 'title': return <TitleScreen snapshot={snapshot} onNew={onNew} playSound={playSound} />
    case 'onboarding': return <OnboardingScreen playSound={playSound} />
    case 'map': return <MapScreen playSound={playSound} />
    case 'event': return <EventScreen playSound={playSound} />
    case 'feedback': return <FeedbackScreen playSound={playSound} />
    case 'settlement': return <SettlementScreen playSound={playSound} />
    case 'replay': return <ReplayScreen playSound={playSound} />
    case 'rewind': return <RewindScreen playSound={playSound} />
    case 'compare': return <CompareScreen />
    case 'decision': return <DecisionScreen playSound={playSound} />
    default: return null
  }
}
