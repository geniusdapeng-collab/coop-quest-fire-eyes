import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowRight, BookOpen, Egg, Search, Sparkles, X } from 'lucide-react'
import { reflectionCase, offerQuote } from '@contracts/reflection-catalog'
import { albumThemes, caseClue, discoveredCases, FREE_CASES, returnCard, type PlayAction } from '@contracts/reflection-play'
import { moneyText, type ReflectionCase, type ReflectionView } from '@contracts/reflection'
import { trackReflection } from '@/generative/reflection-metrics'

export type ApplyPlay = (action: PlayAction) => Promise<boolean>
type Source = Extract<PlayAction, { type: 'compare' }>['source']

export function ChickGrowth({ state, earn, busy, act }: {
  state: ReflectionView; earn: boolean; busy: boolean; act: ApplyPlay
}) {
  const eggs = discoveredCases(state).length
  const equipped = !!state.play?.equipped
  return <section className={'rf-growth' + (earn ? ' rf-growth-earned' : '')} aria-label="小鸡与观察蛋">
    <span className="rf-growth-chick">
      <img src="/products/splash-chick.webp" alt="" width="48" height="48"/>
      {equipped && <span className="rf-chick-bow" aria-label="已佩戴蜜糖扣环">✦</span>}
    </span>
    <div role="status"><strong data-testid="egg-count">{eggs} 枚观察蛋</strong>
      <small>{equipped ? '小鸡戴上了蜜糖扣环' : eggs < 2 ? '蜜糖扣环 · ' + eggs + '/2' : '蜜糖扣环已解锁'}</small>
    </div>
    {eggs >= 2 && !equipped && <button type="button" disabled={busy} onClick={() => void act({ type: 'equip' })}>戴上扣环</button>}
  </section>
}

export function ClueCard({ scene, source, returning = false, busy, act, result, initialAnswer, startOpen = false, completed = false }: {
  scene: ReflectionCase; source: Source; returning?: boolean; busy: boolean; act: ApplyPlay
  result?: () => void; initialAnswer?: string; startOpen?: boolean; completed?: boolean
}) {
  const copy = caseClue(scene, returning)
  const saved = copy.options.find(item => item.id === initialAnswer)?.id
  const [flipped, setFlipped] = useState(startOpen || !!saved)
  const [answer, setAnswer] = useState(saved)
  const selected = copy.options.find(item => item.id === answer)
  const quote = offerQuote(scene.product)

  async function compare(id: string) {
    if (!await act({ type: 'compare', sceneId: scene.id, answer: id, source })) return
    setAnswer(id)
    result?.()
  }
  return <section className={'rf-clue' + (flipped ? ' rf-clue-open' : '')} data-testid="clue-card" data-scene={scene.id} aria-busy={busy}>
    {source !== 'preview' && <strong className="rf-clue-heading">{scene.product.name} · {moneyText(quote.total)}</strong>}
    {!flipped ? <button className="rf-primary rf-clue-flip" type="button" disabled={busy} onClick={() => {
      setFlipped(true)
      trackReflection('card_revealed', { scene: scene.id, source })
    }}><Search size={18}/>{copy.label}</button> : <>
      {!selected && <p>{copy.hint}</p>}
      {selected && <p className="rf-clue-result" data-testid="clue-result" role="status"><Sparkles size={17}/>{selected.reveal}</p>}
      {!selected && <div className="rf-clue-options">{copy.options.map(item => <button type="button" key={item.id} disabled={busy || completed}
        onClick={() => void compare(item.id)}>{item.label}</button>)}</div>}
      {selected && !completed && <details className="rf-inline-details">
        <summary>换一个看看</summary>
        <div className="rf-clue-options">{copy.options.filter(item => item.id !== answer).map(item => <button type="button" key={item.id}
          disabled={busy} onClick={() => void compare(item.id)}>{item.label}</button>)}</div>
      </details>}
      {busy && !selected && <p role="status">小鸡在记这条线索…</p>}
    </>}
  </section>
}

export function Preview({ scene, state, busy, act, onStory, earn }: {
  scene: ReflectionCase; state: ReflectionView; busy: boolean; act: ApplyPlay; onStory: () => void; earn: boolean
}) {
  const hasCase = discoveredCases(state).includes(scene.id)
  const step = state.play?.preview ?? 0
  const last = step === FREE_CASES.length - 1
  return <main className="rf-preview">
    <div className="rf-preview-card">
      <div className="rf-preview-art">
        {scene.image && <img className="rf-preview-photo" src={scene.image} alt="" fetchPriority="high"/>}
        <div><small>{scene.category} · 免费试玩</small><h1>{scene.title}</h1><p>{scene.product.name} · {moneyText(offerQuote(scene.product).total)}</p></div>
      </div>
      <ClueCard key={scene.id} scene={scene} source="preview" busy={busy} act={act} initialAnswer={state.play?.findings[scene.id]}/>
      {hasCase && <div className="rf-preview-actions">
        <ChickGrowth state={state} earn={earn} busy={busy} act={act}/>
        {last ? <>
          <p className="rf-preview-bridge">试玩完成。接下来可以用模拟金给刚才这张价签做一次选择。</p>
          <button type="button" className="rf-primary rf-next" disabled={busy} onClick={() => void act({ type: 'start-wallet' })}>领 15 万模拟金，继续逛<ArrowRight size={16}/></button>
        </> : <button type="button" className="rf-primary rf-next" disabled={busy} onClick={() => void act({ type: 'next-preview' })}>再翻一张<ArrowRight size={16}/></button>}
        <button className="rf-text-button" type="button" onClick={onStory} disabled={busy}>和小鸡聊聊</button>
      </div>}
    </div>
  </main>
}

export function PlayDialog({ title, children, onClose, closeLabel = '关闭图鉴' }: { title: string; children: ReactNode; onClose: () => void; closeLabel?: string }) {
  const node = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = node.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  return <dialog ref={node} className="rf-drawer rf-play-drawer" aria-label={title} onCancel={event => {
    event.preventDefault()
    onClose()
  }}>
    <header><h2>{title}</h2><button type="button" onClick={onClose} aria-label={closeLabel}><X size={20}/></button></header>
    {children}
  </dialog>
}

export function Collection({ state, busy, earn, act, close, notice }: {
  state: ReflectionView; busy: boolean; earn: boolean; act: ApplyPlay; close: () => void; notice: string
}) {
  const today = returnCard(state, state.playDay)
  const [active, setActive] = useState<{ sceneId: string; source: 'album' | 'daily'; letter?: boolean }>()
  const [completed, setCompleted] = useState(false)
  const [chosen, setChosen] = useState<string>()
  const [week, setWeek] = useState(false)
  const [compared, setCompared] = useState<string[]>([])
  const themes = albumThemes(state)
  const scene = active ? reflectionCase(active.sceneId) : undefined
  const bookmark = state.play?.bookmark
  const ready = themes.every(theme => !!theme.found)
  const title = today.kind === 'letter' ? '打开上次夹好的信封' : '翻开今日一案'

  function openCard(sceneId: string, source: 'daily' | 'album', letter = false) {
    setCompleted(false)
    setActive({ sceneId, source, letter })
    if (source === 'daily') trackReflection('revisit_card_opened', { scene: sceneId, source: letter ? 'letter' : 'daily' })
  }

  return <PlayDialog title="小鸡图鉴" onClose={close}>
    {notice && <p className="rf-notice" role="alert">{notice}</p>}
    <ChickGrowth state={state} busy={busy} earn={earn} act={act}/>
    <section className="rf-return-panel">
      <strong>{today.kind === 'letter' ? '小鸡带回了另一条线索' : '小鸡今天带来一张价签'}</strong>
      <p>{reflectionCase(today.sceneId)?.title}</p>
      {bookmark && bookmark.dueDay > state.playDay && <small>已夹好「{reflectionCase(bookmark.sceneId)?.product.name}」，明天打开，晚来仍在。</small>}
      <button type="button" className="rf-primary" disabled={busy || today.complete}
        onClick={() => openCard(today.sceneId, 'daily', today.kind === 'letter')}>{today.complete ? '今日已看' : title}</button>
    </section>
    {scene && active && <>{active.letter && <p className="rf-return-context">上次看了「{scene.product.name}」。今天换一种做法，比较留下的是不是同一件事。</p>}<ClueCard key={active.source + ':' + scene.id} scene={scene} source={active.source}
      returning={active.letter} busy={busy} act={act} completed={completed} result={() => setCompleted(true)}/>
      {completed && <p className="rf-collection-done" role="status">这一面已经收到图鉴。</p>}</>}
    <section className="rf-album">
      <h3><BookOpen size={18}/>第一周相册 <span>{themes.filter(theme => theme.found).length}/4</span></h3>
      <div className="rf-album-grid">{themes.map(theme => <article key={theme.id}>
        <strong>{theme.title}</strong>
        <small>{theme.found ? reflectionCase(theme.found)?.product.name : '还差一张价签'}</small>
        {!theme.found && <button type="button" disabled={busy} onClick={() => openCard(theme.cases[0], 'album')}>补这张</button>}
      </article>)}</div>
      {ready && !state.play?.albumComplete && !week && <button className="rf-primary" type="button" disabled={busy} onClick={() => setWeek(true)}>打开首周组合卡</button>}
      {week && !state.play?.albumComplete && <div className="rf-week">
        <p>选两张已发现的价签，看看各自留下了什么。</p>
        <div className="rf-clue-options">{themes.map(theme => theme.found && <button key={theme.id} type="button"
          aria-pressed={compared.includes(theme.found)} disabled={busy}
          onClick={() => setCompared(previous => previous.includes(theme.found!)
            ? previous.filter(id => id !== theme.found) : [...previous.slice(-1), theme.found!])}>{theme.title}</button>)}</div>
        {compared.map(id => <p key={id}><strong>{reflectionCase(id)?.product.name}</strong> {reflectionCase(id)?.comparison}</p>)}
        <button className="rf-primary" type="button" disabled={busy || compared.length !== 2} onClick={() => void act({ type: 'finish-album' })}>收下合照</button>
      </div>}
      {state.play?.albumComplete && <p className="rf-collection-done" data-testid="album-complete"><Sparkles size={17}/>小鸡的第一周相册已收齐</p>}
    </section>
    {discoveredCases(state).length > 0 && <section className="rf-return-panel">
      <label htmlFor="rf-bookmark">留一张明天想看的价签</label>
      <select id="rf-bookmark" value={chosen ?? ''} onChange={event => setChosen(event.target.value || undefined)}>
        <option value="">选择一张已发现的价签</option>
        {discoveredCases(state).map(id => <option key={id} value={id}>{reflectionCase(id)?.product.name}</option>)}
      </select>
      <button type="button" disabled={busy || !chosen || chosen === bookmark?.sceneId} onClick={() => { if (chosen) void act({ type: 'bookmark', sceneId: chosen }) }}>{bookmark && chosen !== bookmark.sceneId ? '更换明天的信封' : '夹进明天的信封'}</button>
    </section>}
  </PlayDialog>
}

export function EggNotice({ amount }: { amount: number }) {
  return <p className="rf-egg-notice" role="status"><Egg size={18}/>小鸡找到一枚观察蛋 · 已收 {amount} 枚</p>
}
