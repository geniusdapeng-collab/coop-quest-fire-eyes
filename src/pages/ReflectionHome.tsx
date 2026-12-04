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
import { offerQuote } from '@contracts/reflection-catalog'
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
    <div><dt>以后付</dt><dd>{moneyText(future)}</dd></div>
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

function SceneCard({ state, celebration, stopCelebration }: {
  state: ReflectionView; celebration: boolean; stopCelebration: () => void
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
      <details><summary>图鉴与回访 · {state.visited.length} 枚观察蛋</summary>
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
      setDraft(draftFor(next.id))
    } catch {
      setNotice('暂时没能打开小鸡的对话。可以重试。')
    } finally {
      loading.current = false
      setInitializing(false)
    }
  }

  useEffect(() => {
    if (!started.current) { started.current = true; void openSession(access) }
    return () => { if (timer.current) clearTimeout(timer.current) }
  // A tab opens its conversation only once. Later sessions are explicit.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!follow) return
    if (thread.current) thread.current.scrollTop = thread.current.scrollHeight
  }, [state?.revision, waiting, follow])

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

  async function send(next?: MessageOption, retry = false) {
    if (!state || waiting || loading.current) return
    if (next?.id === 'history') openArchive()
    const text = next ? '' : draft.trim()
    if (!retry && !text && !next) return
    const request = retry ? pending.current : {
      expectedRevision: state.revision, messageId: crypto.randomUUID(),
      text: text || undefined, optionId: next?.id, proposalId: state.proposal?.id,
    }
    if (!request) return
    pending.current = request
    setWaiting(true)
    setFollow(true)
    setNotice('')
    try {
      const result = await client.reflection.send.mutate({ ...access, ...request })
      pending.current = undefined
      if (request.text) changeDraft('')
      sync(result, access, true)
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

  return <div className="rf-app">
    <header className="rf-top">
      <div className="rf-brand"><span><Eye size={20}/></span><strong>火眼金睛</strong></div>
      <div className="rf-top-actions">
        <button type="button" aria-label={muted ? '开启声音' : '静音'} onClick={() => {
          if (muted) { setMuted(false); playTone('hello', true) }
          else setMuted(true)
        }}>{muted ? <VolumeX size={18}/> : <Volume2 size={18}/>}</button>
        <button type="button" onClick={openArchive} disabled={!state}><BookOpen size={18}/>记录</button>
      </div>
    </header>
    {!state ? <main className="rf-loading">
      <img src="/products/splash-chick.webp" alt="抱着钱袋的小鸡" width="120" height="120"/>
      <h1>火眼金睛</h1>
      {initializing ? <p role="status">小鸡正在准备第一句话…</p> : <><p role="alert">{notice}</p>
        <button className="rf-primary" type="button" onClick={() => void openSession(access)}>重试</button></>}
    </main> : <main className="rf-layout">
      <SceneCard state={state} celebration={celebration} stopCelebration={() => setCelebration(false)} />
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
          {notice && <p className="rf-notice" role="status">{notice}{pending.current && <button type="button" onClick={() => void send(undefined, true)} disabled={waiting}>重试原消息</button>}</p>}
          <div className="rf-quick" aria-label="快捷回复">{state.reply.options.map(option => <button type="button"
            disabled={waiting} key={option.id} className={option.id === 'confirm' ? 'rf-primary' : ''} onClick={() => void send(option)}>{option.label}</button>)}</div>
          <form onSubmit={submit}>
            <label htmlFor="reflection-input" className="rf-sr-only">说说你真正想要什么</label>
            <input id="reflection-input" aria-label="说说你想要什么" autoComplete="off" value={draft} maxLength={500}
              placeholder="说说你的想法，也可以说「跳过」" onChange={event => changeDraft(event.target.value)} />
            <button type="submit" aria-label="发送消息" className="rf-primary" disabled={waiting || !draft.trim()}><Send size={18}/></button>
          </form>

        </div>
      </section>
    </main>}
    {historyOpen && state && <RecordDrawer state={state} history={[...older, ...state.recent]} close={() => setHistoryOpen(false)} loadOlder={() => void loadOlder()} more={!!more}/>}
  </div>
}
