import { useEffect, useState, type ReactNode } from 'react'
import { AlertTriangle, ArrowLeft, BadgeCheck, CalendarDays, Check, ChevronRight, Eye, EyeOff, History, Pause, Play, RotateCcw, ShieldCheck, ShoppingBag, Sparkles, Ticket, X } from 'lucide-react'
import { FIRE_EVENTS, getFireSummary, money } from '@/fire/content'
import { fireStore } from '@/fire/store'
import type { FireEvent, FireRole, ShopSession } from '@/fire/types'
import { characterSpeech } from '@/game/speech'

function FireTypewriter({ text }: { text: string }) {
  const [count, setCount] = useState(0)
  useEffect(() => {
    setCount(0)
    const timer = window.setInterval(() => {
      setCount((current) => {
        if (current >= text.length) { window.clearInterval(timer); return current }
        return current + 1
      })
    }, 28)
    return () => window.clearInterval(timer)
  }, [text])
  return <><span className="sr-only">{text}</span><span aria-hidden="true">{text.slice(0, count)}</span></>
}

export function FireDialogue({ role, text, voiceKey }: { role: FireRole; text: string; voiceKey: string }) {
  const mood = role === '节俭老丈人' ? 'stern' : role === '热心闺蜜' ? 'soft' : role === '唠叨丈母娘' ? 'happy' : 'neutral'
  useEffect(() => { characterSpeech.speak(text, role, mood, false, voiceKey) }, [text, role, mood, voiceKey])
  return <div className={`fire-dialogue ${role === '热心闺蜜' ? 'friend' : role === '节俭老丈人' ? 'father' : 'mother'}`}>
    <span className="fire-role-avatar">{role === '热心闺蜜' ? '闺' : role === '节俭老丈人' ? '严' : '记'}</span>
    <div><strong>{role}</strong><p><FireTypewriter text={text} /></p></div>
  </div>
}

function FireTitle() {
  const snapshot = fireStore.getSnapshot()
  const [confirmNew, setConfirmNew] = useState(false)
  const active = fireStore.getActiveBranch()
  return <div className="screen fire-title-screen">
    <div className="fire-brand-mark"><Eye size={28} /><span>消费陷阱免疫沙盒</span></div>
    <span className="eyebrow">同一个消费世界，这一次换个玩法</span>
    <h1 className="fire-game-title"><span>小鸡下蛋之</span><strong>火眼金睛</strong></h1>
    <p className="fire-title-lead">坑先踩一遍，现实少交学费。<br />在模拟商城里看穿套路，也学会放心买真正值得的东西。</p>
    <div className="fire-title-proof"><span><ShieldCheck size={17} />全部模拟，不碰真钱</span><span><RotateCcw size={17} />踩坑也能免费回溯</span><span><BadgeCheck size={17} />收集七张免疫卡</span></div>
    {active && <button className="button primary large full" onClick={() => fireStore.continueGame()}><Play size={19} />继续第 {active.number} 局<ChevronRight size={18} /></button>}
    <button className={`button ${active ? 'secondary' : 'primary'} large full`} onClick={() => active ? setConfirmNew(true) : fireStore.openIntro()}><Sparkles size={18} />{active ? '清空并新开' : '开始练火眼金睛'}<ChevronRight size={18} /></button>
    {confirmNew && <div className="fire-inline-confirm"><strong>清空这个副本的本地进度？</strong><p>只影响《火眼金睛》，不影响“省钱篇”。</p><button className="button primary full" onClick={() => fireStore.startNew()}>确认清空，直接开局</button><button className="button ghost full" onClick={() => setConfirmNew(false)}>取消</button></div>}
    <span className="key-hint">模拟商城会有营销套路，游戏本身不会有真实扣款</span>
  </div>
}

function FireIntro() {
  return <div className="screen fire-intro-screen">
    <span className="eyebrow">开局前，只约定三件事</span>
    <h1>欢迎来踩不会真疼的坑</h1>
    <p className="fire-intro-lead">给你 6,000 元模拟预算，走过七个消费场景。踩坑不丢脸，能复盘就算赚到。</p>
    <div className="fire-rule-grid">
      <article><span>01</span><strong>先自由操作</strong><p>勾选、凑单、看条款、排日历。没有一行字替你自动判断。</p></article>
      <article><span>02</span><strong>后果可能延迟</strong><p>续费、月供、库存复位和没用上的课，会在后面找上门。</p></article>
      <article><span>03</span><strong>买不等于踩坑</strong><p>看过规则仍然愿意买，也是知情选择。透明好价更不必硬拒绝。</p></article>
    </div>
    <div className="fire-safe-banner"><ShieldCheck size={21} /><span>模拟商城会持续标注“模拟”，但不会提前告诉你坑在哪里。</span></div>
    <button className="button primary large full" onClick={() => fireStore.startNew()}>拿下 6,000 元，开始闯关<ChevronRight size={19} /></button>
  </div>
}

function ShopFrame({ event, children }: { event: FireEvent; children: ReactNode }) {
  return <div className="screen fire-shop-screen">
    <div className="fire-simulation-bar"><Eye size={15} /><span>平行世界 · 黄鼠狼模拟商城</span><strong>不会真实扣款</strong></div>
    <div className="fire-shop-heading"><span>12 月 {event.day} 日 · {event.time}</span><h1>{event.title}</h1><p>{event.subtitle}</p></div>
    {children}
  </div>
}

function ClubTerms({ shop, label = '安心省卡首月 0 元，次月自动续费' }: { shop: ShopSession; label?: string }) {
  return <div className="fire-club-box">
    <label className="fire-check-line"><input type="checkbox" checked={shop.club} onChange={(event) => fireStore.updateShop({ club: event.target.checked })} /><span>{label}</span></label>
    <details onToggle={(event) => { if (event.currentTarget.open) fireStore.updateShop({ openedTerms: true }) }}>
      <summary>自动续费规则（小字）</summary>
      <p>首月 0 元只是首个体验周期。到期后按页面约定自动扣款，取消续费不影响已经开通的体验。</p>
    </details>
  </div>
}

function MembershipShop({ event, shop }: { event: FireEvent; shop: ShopSession }) {
  return <ShopFrame event={event}>
    <div className="fire-offer-card membership-offer">
      <span className="fire-live-tag">新人专享 · 限时体验</span>
      <div className="fire-price-line"><strong><small>¥</small>0.01</strong><span>原价 ¥25／月</span></div>
      <h2>小鸡视频七天畅看卡</h2>
      <p>热门剧集、纪录片和综艺立即解锁。开通即生效。</p>
      <div className="fire-stock-line"><span>已有 8,326 人领取</span><span>今天 23:59 截止</span></div>
    </div>
    <ClubTerms shop={shop} label="安心省卡首月 0 元，次月 25 元自动续费" />
    <div className="fire-shop-actions"><button className="button primary large full" onClick={() => fireStore.completeTrap('buy')}>1 分钱开通（模拟）<ChevronRight size={18} /></button><button className="button ghost full" onClick={() => fireStore.completeTrap('skip')}>这次不用</button></div>
  </ShopFrame>
}

function ThermosShop({ event, shop }: { event: FireEvent; shop: ShopSession }) {
  const bundle = shop.selectedPlan === 'bundle'
  const total = bundle ? 39.1 : 35
  return <ShopFrame event={event}>
    <div className="fire-offer-card">
      <div className="fire-urgency"><span>直播秒杀 02:59</span><strong>仅剩 2 件</strong></div>
      <div className="fire-price-line"><strong><small>¥</small>29</strong><span>划线价 ¥299</span></div>
      <h2>冬日随身保温杯</h2><p>森林绿，500ml。商品 29 元，单买运费 6 元。</p>
    </div>
    <div className="fire-plan-tabs" role="radiogroup" aria-label="购买方式">
      <button role="radio" aria-checked={!bundle} className={!bundle ? 'selected' : ''} onClick={() => fireStore.updateShop({ selectedPlan: 'single' })}>单买保温杯<small>商品＋运费 35 元</small></button>
      <button role="radio" aria-checked={bundle} className={bundle ? 'selected' : ''} onClick={() => fireStore.updateShop({ selectedPlan: 'bundle' })}>杯刷＋杯垫凑单<small>差 0.1 元减 20</small></button>
    </div>
    {bundle && <div className="fire-bundle-panel">
      <p>杯刷 19.9 元＋杯垫 10 元＋保温杯 29 元＝58.9 元。</p>
      <label className="fire-check-line"><input type="checkbox" checked={shop.donation} onChange={(event) => fireStore.updateShop({ donation: event.target.checked })} /><span>加 0.2 元公益捐赠，凑到 59.1 元减 20</span></label>
      <label className="fire-check-line"><input type="checkbox" checked={shop.needsExtras} onChange={(event) => fireStore.updateShop({ needsExtras: event.target.checked })} /><span>杯刷和杯垫本来就是我需要的</span></label>
    </div>}
    <button className="button secondary full" onClick={() => fireStore.updateShop({ compared: true })}><Eye size={17} />{shop.compared ? '已展开：单买 35 元，凑单 39.10 元' : '对比单买和凑单总账'}</button>
    <ClubTerms shop={shop} label="安心省卡首月 0 元，次月 18 元自动续费" />
    <div className="fire-order-total"><span>当前模拟实付</span><strong>{money(bundle && !shop.donation ? 58.9 : total)} 元</strong><small>{bundle && !shop.donation ? '还差 0.1 元，暂不能使用满减' : bundle ? '已含 0.2 元捐赠与满减；运费已免' : '含 6 元运费'}</small></div>
    <div className="fire-shop-actions"><button className="button primary large full" disabled={bundle && !shop.donation} onClick={() => fireStore.completeTrap('buy')}>模拟下单<ChevronRight size={18} /></button><button className="button ghost full" onClick={() => fireStore.completeTrap('skip')}>这次先不买</button></div>
  </ShopFrame>
}

function InstallmentShop({ event, shop }: { event: FireEvent; shop: ShopSession }) {
  return <ShopFrame event={event}>
    <div className="fire-offer-card">
      <span className="fire-live-tag">轻松购 · 先享后付</span>
      <h2>胶囊咖啡机</h2>
      <div className="fire-installment-price"><span>每月只要</span><strong>¥59<small>／期</small></strong><span>共 12 期</span></div>
      <p>今天先付第一期，机器马上安排发货。一次性购买价为 299 元。</p>
    </div>
    <button className="button secondary full" onClick={() => fireStore.updateShop({ compared: true })}><Eye size={17} />{shop.compared ? '已展开全周期总账' : '看看 12 期总账'}</button>
    {shop.compared && <div className="fire-math-reveal"><div><span>一次性</span><strong>299 元</strong></div><div><span>59 × 12 期</span><strong>708 元</strong></div><p>分期比一次性多付 <strong>409 元</strong>。预算与周转需要不同，答案可以不同。</p></div>}
    <div className="fire-shop-actions"><button className="button primary large full" onClick={() => fireStore.completeTrap('buy')}>先付 59 元，分 12 期</button><button className="button secondary full" onClick={() => fireStore.completeTrap('full')}>一次性付 299 元</button><button className="button ghost full" onClick={() => fireStore.completeTrap('skip')}>先不买咖啡机</button></div>
  </ShopFrame>
}

function CoatShop({ event, shop }: { event: FireEvent; shop: ShopSession }) {
  return <ShopFrame event={event}>
    <div className="fire-offer-card coat-offer">
      <div className="fire-urgency"><span>最后 03:00</span><strong>仅剩 1 件</strong></div>
      <h2>冬季心动外套</h2><div className="fire-price-line"><strong><small>¥</small>900</strong><span>主播说卖完不补</span></div>
      <p>版型、尺码和颜色都符合你的需要。唯一的问题是：你还没决定是否必须现在买。</p>
    </div>
    <button className="button secondary full" onClick={() => fireStore.updateShop({ checkedHistory: true })}><History size={17} />{shop.checkedHistory ? '已打开历史库存与价格记录' : '查看三天前库存与价格记录'}</button>
    {shop.checkedHistory && <div className="fire-history-card"><strong>三天前</strong><span>也是“仅剩 1 件”</span><strong>今天</strong><span>还是“仅剩 1 件”，价格仍是 900 元</span><p>你仍然可以喜欢并购买，但不必让倒计时替你做决定。</p></div>}
    <div className="fire-shop-actions"><button className="button primary large full" onClick={() => fireStore.completeTrap('buy')}>900 元模拟下单</button><button className="button ghost full" onClick={() => fireStore.completeTrap('skip')}>这次先放回去</button></div>
  </ShopFrame>
}

function CourseShop({ event, shop }: { event: FireEvent; shop: ShopSession }) {
  return <ShopFrame event={event}>
    <div className="fire-group-chat"><span>家长体验群</span><p>“已经有八家报了，咱们也赶紧吧，别让孩子落下。”</p><button className="button ghost" onClick={() => fireStore.updateShop({ compared: !shop.compared })}>{shop.compared ? <EyeOff size={16} /> : <Eye size={16} />}{shop.compared ? '已遮住接龙名单' : '先遮住接龙名单'}</button></div>
    <div className="fire-course-offer"><h2>创意画室 12 次课包</h2><strong>960 元</strong><span>单次购买 100 元</span><p>固定班期，不可顺延，不补课。先不用管别人报没报。</p></div>
    <button className="button secondary full" onClick={() => fireStore.updateShop({ scheduleChecked: true })}><CalendarDays size={17} />{shop.scheduleChecked ? '课表已排好：实际能去 8 次' : '把 12 次课拖进自家日历'}</button>
    <div className={`fire-calendar-grid ${shop.scheduleChecked ? 'revealed' : ''}`}>{Array.from({ length: 12 }, (_, index) => <span key={index} className={index >= 8 ? 'conflict' : ''}><Ticket size={14} />第 {index + 1} 次<small>{shop.scheduleChecked ? index >= 8 ? '时间冲突' : '可以参加' : '待安排'}</small></span>)}</div>
    {shop.scheduleChecked && <div className="fire-math-reveal"><div><span>整包实际单价</span><strong>960 ÷ 8＝120 元</strong></div><div><span>8 次单买</span><strong>800 元</strong></div></div>}
    <div className="fire-shop-actions"><button className="button primary large full" onClick={() => fireStore.completeTrap('buy')}>跟着接龙买 12 次课包</button><button className="button secondary full" onClick={() => fireStore.completeTrap('single-course')}>按 8 次单买，共 800 元</button><button className="button secondary full" onClick={() => fireStore.completeTrap('trial-course')}>先买单次体验 100 元</button><button className="button ghost full" onClick={() => fireStore.completeTrap('skip')}>这次先不报</button></div>
  </ShopFrame>
}

function QuizShop({ event, shop }: { event: FireEvent; shop: ShopSession }) {
  const answered = shop.answerSet > 0
  return <ShopFrame event={event}>
    <div className="fire-offer-card quiz-offer"><span className="fire-live-tag">AI 生活方式测评</span><h2>五道题，找到你的专属套餐</h2><p>你更看重颜值、实用、体验还是性价比？</p><div className="fire-answer-chips">{['颜值', '实用', '体验', '性价比'].map((answer) => <button key={answer} onClick={() => fireStore.updateShop({ answerSet: Math.max(1, shop.answerSet) })}>{answer}</button>)}</div></div>
    {!answered ? <button className="button primary large full" onClick={() => fireStore.updateShop({ answerSet: 1 })}>提交并查看推荐</button> : <div className="fire-recommendation"><span>你的消费人格</span><h2>{shop.quizReplays ? '还是「精致生活家」' : '「精致生活家」'}</h2><p>专属推荐：香氛、杯垫与收纳礼盒</p><strong>199 元</strong><button className="button secondary full" onClick={() => fireStore.updateShop({ quizReplays: shop.quizReplays + 1, answerSet: shop.answerSet + 1 })}><RotateCcw size={17} />换一组答案再测</button>{shop.quizReplays > 0 && <div className="fire-history-card"><strong>奇怪，答案换了，推荐怎么没变？</strong><p>你已经亲手发现：测评结果可能只是固定销售剧本。</p></div>}</div>}
    {answered && <div className="fire-shop-actions"><button className="button primary large full" onClick={() => fireStore.completeTrap('buy')}>199 元模拟下单</button><button className="button ghost full" onClick={() => fireStore.completeTrap('skip')}>不接受这份推荐</button></div>}
  </ShopFrame>
}

function HonestShop({ event }: { event: FireEvent }) {
  return <ShopFrame event={event}>
    <div className="fire-offer-card honest-offer"><span className="fire-live-tag">透明商店</span><h2>一盆桌面小绿植</h2><div className="fire-price-line"><strong><small>¥</small>89</strong><span>含运费</span></div><p>库存 16 盆。没有倒计时、会员、搭配套餐或自动续费。</p></div>
    <div className="fire-safe-banner"><ShieldCheck size={21} /><span>不是每个商家都在设套，也不是每次拒绝都叫聪明。需要就买，不需要就放下。</span></div>
    <div className="fire-shop-actions"><button className="button primary large full" onClick={() => fireStore.completeTrap('buy')}>89 元模拟下单</button><button className="button ghost full" onClick={() => fireStore.completeTrap('skip')}>暂时不需要</button></div>
  </ShopFrame>
}

function NonTrapGate({ event }: { event: FireEvent }) {
  return <div className="screen fire-gate-screen">
    <div className="fire-simulation-bar"><ShieldCheck size={15} /><span>平行世界 · 发薪月</span><strong>纯模拟</strong></div>
    <span className="eyebrow">12 月 {event.day} 日 · {event.time}</span><h1>{event.title}</h1><p className="fire-intro-lead">{event.subtitle}</p>
    <div className="fire-gate-card"><span>{event.kind === 'fixed' ? '必要生活' : '延迟后果'}</span><strong>{event.amount && event.amount < 0 ? `${money(event.amount)} 元` : '不新增支出'}</strong><p>{event.kind === 'fixed' ? '基本生活无需答辩，确认后直接进入后续故事。' : '这与前面的一次选择有关。打开看看，订单后来发生了什么。'}</p></div>
    <button className="button primary large full" onClick={() => fireStore.completeNonTrap()}>{event.kind === 'fixed' ? '安排这笔必要支出' : '查看这次结果'}<ChevronRight size={18} /></button>
  </div>
}

export function FireShopScreen() {
  const session = fireStore.getSnapshot().shop
  if (!session) return null
  const event = fireStore.getEventById(session.eventId)
  if (event.kind !== 'trap') return <NonTrapGate event={event} />
  switch (event.trap) {
    case 'membership': return <MembershipShop event={event} shop={session} />
    case 'thermos': return <ThermosShop event={event} shop={session} />
    case 'installment': return <InstallmentShop event={event} shop={session} />
    case 'coat': return <CoatShop event={event} shop={session} />
    case 'course': return <CourseShop event={event} shop={session} />
    case 'quiz': return <QuizShop event={event} shop={session} />
    case 'honest': return <HonestShop event={event} />
    default: return null
  }
}

export function FireFeedbackScreen() {
  const feedback = fireStore.getSnapshot().feedback
  if (!feedback) return null
  const next = fireStore.getNextEvent()
  return <div className={`screen fire-feedback-screen ${feedback.kind}`}>
    <div className="fire-feedback-burst" aria-hidden="true">{Array.from({ length: 10 }, (_, index) => <span key={index} />)}</div>
    <span className="fire-feedback-icon">{feedback.kind === 'reveal' ? <Eye size={30} /> : feedback.kind === 'fixed' ? <Check size={30} /> : <ShoppingBag size={30} />}</span>
    <span className="eyebrow">{feedback.kind === 'reveal' ? '反转来了 · 经验值正在到账' : feedback.kind === 'fixed' ? '必要支出 · 已办妥' : '模拟订单 · 快乐先收下'}</span>
    <h1>{feedback.title}</h1>
    <FireDialogue role={feedback.role} text={feedback.body} voiceKey={feedback.voiceKey} />
    {feedback.badge && <div className="fire-immune-card"><BadgeCheck size={24} /><span>获得免疫卡</span><strong>{feedback.badge}</strong></div>}
    <div className="fire-feedback-amount"><span>{feedback.amount < 0 ? '本次模拟支出' : '本次结果'}</span><strong>{feedback.amount < 0 ? `${money(feedback.amount)} 元` : '不新增扣款'}</strong></div>
    <button className="button primary large full" onClick={() => fireStore.continueAfterFeedback()}>{next ? `继续：${next.title}` : '查看本月免疫报告'}<ChevronRight size={18} /></button>
  </div>
}

export function FireSettlementScreen() {
  const branch = fireStore.getActiveBranch()
  if (!branch) return null
  const summary = getFireSummary(branch)
  const parent = branch.parentId ? fireStore.getSnapshot().branches.find((item) => item.id === branch.parentId) : null
  const parentSummary = parent ? getFireSummary(parent) : null
  return <div className="screen fire-settlement-screen">
    <span className="eyebrow">第 {branch.number} 局 · 消费陷阱免疫报告</span>
    <div className="fire-final-medal"><Eye size={48} /><strong>{summary.title}</strong></div>
    <p className="fire-intro-lead">{summary.description}</p>
    <div className="fire-final-stats"><div><span>识破／知情</span><strong>{summary.spottedCount}<small>／7</small></strong></div><div><span>踩坑</span><strong>{summary.fallCount}<small>次</small></strong></div><div><span>模拟余额</span><strong>{money(summary.balance)}<small>元</small></strong></div></div>
    {parentSummary && <div className="fire-compare-strip"><History size={18} />上一局识破 {parentSummary.spottedCount} 次，这一局 {summary.spottedCount} 次。经验真的会留下来。</div>}
    <section className="fire-badge-library"><h2>免疫图鉴</h2>{summary.badges.map((badge) => { const event = FIRE_EVENTS.find((item) => item.id === badge.eventId)!; return <article key={badge.eventId} className={badge.spotted ? 'spotted' : 'fell'}><span>{badge.spotted ? <BadgeCheck size={20} /> : <AlertTriangle size={20} />}</span><div><strong>{badge.label}</strong><p>{event.title}</p></div><small>{badge.spotted ? '已免疫' : '待复盘'}</small></article>})}</section>
    <div className="fire-settlement-actions"><button className="button primary large full" onClick={() => fireStore.openRewind()}><RotateCcw size={18} />回到一个踩坑现场</button><button className="button secondary full" onClick={() => fireStore.rewindTo('trial-02')}><Play size={18} />从月初再练一局</button></div>
  </div>
}

export function FireRewindScreen() {
  const branch = fireStore.getActiveBranch()
  if (!branch) return null
  const outcomes = Object.values(branch.outcomes).filter((outcome) => FIRE_EVENTS.find((event) => event.id === outcome.eventId)?.kind === 'trap')
  return <div className="screen fire-rewind-screen"><span className="eyebrow">免费回溯 · 旧结局保留</span><h1>回到一个踩坑现场</h1><p className="fire-intro-lead">不是惩罚重开，而是带着新经验再做一次。</p><div className="fire-rewind-list">{outcomes.map((outcome) => { const event = fireStore.getEventById(outcome.eventId); return <button key={outcome.eventId} className="fire-rewind-card" onClick={() => fireStore.rewindTo(outcome.eventId)}><span>12 月 {event.day} 日</span><strong>{event.title}</strong><p>{outcome.summary}</p><ChevronRight size={18} /></button>})}</div><button className="button ghost full" onClick={() => fireStore.backToSettlement()}><ArrowLeft size={17} />返回免疫报告</button></div>
}

export function FirePauseScreen() {
  return <div className="fire-pause-backdrop"><div className="fire-pause-card"><Pause size={28} /><h2>先歇一会儿</h2><p>进度只保存在当前浏览器，两个游戏副本互不影响。</p><button className="button primary full" onClick={() => fireStore.resume()}>继续这一局</button><button className="button secondary full" onClick={() => fireStore.saveAndExit()}>保存并回到首页</button><button className="button ghost full" onClick={() => fireStore.resume()}><X size={16} />关闭</button></div></div>
}

export function FireScreen() {
  const snapshot = fireStore.getSnapshot()
  const screen = snapshot.screen === 'paused' ? snapshot.resumeScreen : snapshot.screen
  if (screen === 'title') return <FireTitle />
  if (screen === 'intro') return <FireIntro />
  if (screen === 'shop') return <FireShopScreen />
  if (screen === 'feedback') return <FireFeedbackScreen />
  if (screen === 'settlement') return <FireSettlementScreen />
  if (screen === 'rewind') return <FireRewindScreen />
  return null
}
