import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowRight, BookOpen, CalendarDays, ChevronRight, CircleCheck, Egg, Eye, Feather, Gift, RotateCcw, Share2, Sparkles, X } from 'lucide-react'
import { CASE_TOPIC_LABELS, CASE_TOPICS, type CasebookId } from '@contracts/casebook'
import { ACCESSORIES, daySince, eggBalance, gameDate, sortedDiscoveries, type CaseChoice, type CasebookProfile, type CaseDiscovery } from '@/generative/casebook-progress'
import './casebook.css'

export interface StartCasebook {
  book?: CasebookId
  replay?: string
  infinite?: boolean
  salary?: number
  date?: string
}

type AccessoryId = typeof ACCESSORIES[number]['id']

interface LobbyProps {
  profile: CasebookProfile
  busy: boolean
  onStart: (options: StartCasebook) => void
  onResume: () => void
  onJournal: () => void
  onPractice: () => void
  notice: string | null
}

export function Showcase({ profile, compact = false }: { profile: CasebookProfile; compact?: boolean }) {
  const count = Object.keys(profile.discoveries).length
  const balance = eggBalance(profile)
  const accessory = ACCESSORIES.find(item => item.id === profile.equipped)
  return <div className={`casebook-showcase${compact ? ' compact' : ''}`}>
    {!compact && <div className={`casebook-chick-token${accessory ? ' fitted' : ''}`} data-accessory={accessory?.id}>
      <img src="/products/splash-chick.webp" width="84" height="84" loading="lazy" alt="护钱袋小鸡" />
      {accessory && <span aria-hidden="true"><Sparkles size={15} /></span>}
    </div>}
    <div>
      <span className="casebook-kicker"><Egg size={16} />{balance} 枚观察蛋</span>
      <strong>{accessory ? `小鸡已戴上${accessory.name}` : `蜜糖扣环 · ${Math.min(2, balance)}/2`}</strong>
      {!compact && <small>{count ? `图鉴已收下 ${count} 条发现` : '翻开线索并做选择，给小鸡收下第一枚观察蛋。'}</small>}
    </div>
  </div>
}

export function CasebookLobby({ profile, busy, onStart, onResume, onJournal, onPractice, notice }: LobbyProps) {
  const [salary, setSalary] = useState(6000)
  const discoveries = sortedDiscoveries(profile)
  const latest = discoveries[0]
  const pinned = profile.pinnedCase
  const saved = pinned && profile.discoveries[pinned.caseId]
  const today = gameDate()
  const day = profile.firstDiscoveryDate ? daySince(today, profile.firstDiscoveryDate) + 1 : 1
  const week = discoveries.filter(item => daySince(today, gameDate(item.reviewedAt)) < 7)
  const uniqueTopics = new Set(discoveries.map(item => item.topic)).size
  return <main className="casebook-lobby">
    <section className="casebook-cover" aria-labelledby="casebook-title">
      <img src="/products/splash-dragon.webp" className="casebook-cover-art" alt="" fetchPriority="high" />
      <div className="casebook-cover-copy">
        <span className="casebook-kicker"><Eye size={16} />小鸡下蛋</span>
        <h1 id="casebook-title">火眼金睛</h1>
        <p>翻开价签，看清一笔，再决定买不买。</p>
        {profile.checkpoint && <button type="button" className="button casebook-start" onClick={onResume} disabled={busy}>{profile.checkpoint.screen === 'settlement' ? '继续上次的结算' : `继续第 ${profile.checkpoint.chapter ?? 1} 案`}<ArrowRight size={19} /></button>}
        <button type="button" className={`button ${profile.checkpoint ? 'casebook-alt' : 'casebook-start'}`} onClick={() => onStart({ book: 'starter', salary })} disabled={busy}>
          {busy ? '正在准备…' : '翻开第一张价签'}<ChevronRight size={18} />
        </button>
        {notice && <p className="casebook-start-notice" role="status">{notice}</p>}
      </div>
    </section>
    <section className="casebook-lobby-deck" aria-label="小鸡的调查记录">
      <article className="casebook-home-card">
        <Showcase profile={profile} />
        <button className="button ghost" onClick={onJournal}><BookOpen size={17} />图鉴与装扮</button>
      </article>
      <article className="casebook-home-card casebook-missions">
        <div><CalendarDays size={20} /><h2>今天的小案</h2></div>
        {latest && <p>{day === 2 ? '昨天留下的决定可以换一种选法。' : day === 3 ? '试着查一种还没遇到的条款。' : day === 7 ? '第七天适合看看这周发现了什么。' : '上次记下的交易还在。'}</p>}
        <button className="button ghost" onClick={() => onStart({ book: 'daily', salary })} disabled={busy}>打开今日一案</button>
        {saved && pinned && <button className="button ghost casebook-replay-link" onClick={() => onStart({ replay: saved.caseId, salary })} disabled={busy}>
          {pinned.pinnedOn === today ? '已留到明天' : '继续上次留的那笔'} · {saved.productName}
        </button>}
        {latest && latest.caseId !== saved?.caseId && <button className="button ghost casebook-replay-link" onClick={() => onStart({ replay: latest.caseId, salary })} disabled={busy}>重做「{latest.productName}」</button>}
        {day === 3 && <button className="button ghost" onClick={onPractice} disabled={busy}>查一个新条款</button>}
      </article>
      <article className="casebook-home-card casebook-missions">
        <div><Gift size={20} /><h2>一周图鉴</h2></div>
        <p>{day >= 7 && discoveries.length ? `近 7 天核对了 ${week.length} 种交易。这周没遇到的条款还能补做。` : '每种发现都留在图鉴，攒齐 4 类就能玩组合案。'}</p>
        <progress max={4} value={Math.min(4, uniqueTopics)} aria-label="组合案解锁进度" />
        <span className="casebook-count">{Math.min(uniqueTopics, 4)} / 4 类</span>
        <button className="button ghost" onClick={uniqueTopics >= 4 ? () => onStart({ book: 'weekly', salary }) : onPractice} disabled={busy}>{uniqueTopics >= 4 ? '打开本周组合案' : '补做一案'}</button>
      </article>
    </section>
    <details className="casebook-more">
      <summary>无限商城与模拟工资</summary>
      <div><label>模拟月薪 <input type="number" value={salary} min={1000} max={1_000_000} step={1000} onChange={event => setSalary(event.target.valueAsNumber || 6000)} /></label>
        <button className="button ghost" disabled={busy || salary < 1000 || salary > 1_000_000} onClick={() => onStart({ infinite: true, salary })}>进入无限商城<ChevronRight size={17} /></button></div>
    </details>
  </main>
}

function CasebookDialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])
  return <dialog ref={dialog} className="casebook-dialog" aria-label={title} onCancel={event => { event.preventDefault(); onClose() }}>
    <header><h2>{title}</h2><button className="icon-button" aria-label="关闭" onClick={onClose}><X size={20} /></button></header>
    {children}
  </dialog>
}

function ChoiceCard({ label, choice }: { label: string; choice: CaseChoice }) {
  return <div className="casebook-choice"><span>{label}</span><strong>{choice.action === 'buy' ? '买下' : '放回'}</strong>
    {!!choice.upsellLabels?.length && <small>{choice.upsellLabels.join('、')}</small>}<dl>
    <dt>这次</dt><dd>¥{choice.now}</dd><dt>以后</dt><dd>¥{choice.future}</dd><dt>合计</dt><dd>¥{choice.total}</dd>
  </dl></div>
}

interface JournalProps {
  profile: CasebookProfile
  focus?: CaseDiscovery
  onFocus: (item?: CaseDiscovery) => void
  onEquip: (id: AccessoryId) => void
  onClose: () => void
  onReplay: (caseId: string) => void
}

export function CasebookJournal({ profile, focus, onFocus, onEquip, onClose, onReplay }: JournalProps) {
  const discoveries = sortedDiscoveries(profile)
  const [shareStatus, setShareStatus] = useState<string | null>(null)

  async function share(discovery: CaseDiscovery) {
    const text = `《火眼金睛》调查卡｜${discovery.productName}\n我查到了：${discovery.identified}\n这是一局虚构的消费模拟。`
    setShareStatus(null)
    try {
      if (navigator.share) await navigator.share({ title: '火眼金睛调查卡', text })
      else if (navigator.clipboard) await navigator.clipboard.writeText(text)
      else { setShareStatus(text); return }
      setShareStatus('调查卡已准备好。')
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      setShareStatus(text)
    }
  }

  return <CasebookDialog title={focus ? '这一笔的两种选法' : '小鸡的图鉴'} onClose={onClose}>
    {focus ? <>
      <button className="button ghost" onClick={() => onFocus(undefined)}>返回图鉴</button>
      <h3>{focus.productName}</h3><p className="casebook-evidence-note">{focus.identified}</p>
      <div className="casebook-choice-grid"><ChoiceCard label="第一次" choice={focus.first} /><ChoiceCard label="最近一次" choice={focus.latest} /></div>
      <p>两次合计差额 ¥{Math.abs(focus.first.total - focus.latest.total)}</p>
      <div className="casebook-dialog-actions">
        <button className="button primary" onClick={() => onReplay(focus.caseId)}><RotateCcw size={17} />重做这一笔</button>
        <button className="button ghost" onClick={() => void share(focus)}><Share2 size={16} />分享条款卡</button>
      </div>
      {shareStatus && <p role="status" className="casebook-evidence-note">{shareStatus}</p>}
    </> : <>
      <Showcase profile={profile} />
      <div className="casebook-accessories" aria-label="钱包装饰">
        {ACCESSORIES.map(item => <button className="button ghost" key={item.id}
          disabled={profile.equipped === item.id || (!profile.accessories.includes(item.id) && eggBalance(profile) < item.cost)}
          onClick={() => onEquip(item.id)}>
          <Feather size={16} />{item.name}{profile.equipped === item.id ? ' · 已佩戴' : profile.accessories.includes(item.id) ? ' · 佩戴' : ` · ${item.cost} 枚蛋`}
        </button>)}
      </div>
      <div className="casebook-topics">
        {CASE_TOPICS.map(topic => {
          const item = discoveries.find(entry => entry.topic === topic)
          return <button className="button ghost" key={topic} disabled={!item} onClick={() => onFocus(item)}>
            {item ? <CircleCheck size={16} /> : <BookOpen size={16} />}{CASE_TOPIC_LABELS[topic]}
          </button>
        })}
      </div>
      {discoveries.length > 0 ? <ul className="casebook-card-list">{discoveries.map(item => <li key={item.caseId}>
        <button className="button ghost" onClick={() => onFocus(item)}>{item.productName}<ChevronRight size={16} /></button>
      </li>)}</ul> : <p>翻开第一张价签，再做一次选择，你的第一条发现就会记在这里。</p>}
    </>}
  </CasebookDialog>
}

export function DecorationPreview({ onClose, onComplete }: { onClose: (finished: boolean) => void; onComplete: () => void }) {
  const [done, setDone] = useState(false)
  const callback = useRef(onComplete)
  callback.current = onComplete
  useEffect(() => {
    const timer = window.setTimeout(() => { setDone(true); callback.current() }, 8000)
    return () => window.clearTimeout(timer)
  }, [])
  return <CasebookDialog title="薄荷星扣 · 模拟短片" onClose={() => onClose(done)}>
    <div className="casebook-decoration-preview" data-finished={done}>
      <div className="casebook-chick-token fitted" data-accessory="mint">
        <img src="/products/splash-chick.webp" width="104" height="104" loading="lazy" alt="小鸡和薄荷星扣装扮示意" />
        <span aria-hidden="true"><Sparkles size={21} /></span>
      </div>
      <p role="status">{done ? '展示完毕。图鉴里可以用观察蛋兑换。' : '8 秒装扮预览，随时可以关闭。'}</p>
    </div>
    <button className="button primary full" onClick={() => onClose(done)}>{done ? '返回结算' : '关闭预览'}</button>
  </CasebookDialog>
}
