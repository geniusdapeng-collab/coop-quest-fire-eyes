import { useEffect } from 'react'
import { Shuffle, Sparkles, X } from 'lucide-react'
import { LIFE_THEMES, getBudgetProfile, getMicroBatch, HIGH_TIER_LIBRARY } from '@/game/product-library'
import { FOOD_VARIANTS } from '@/game/content'

export function LibraryModal({ seed, onClose, onRotate }: { seed: number; onClose: () => void; onRotate: () => void }) {
  const batch = seed === 1 ? FOOD_VARIANTS : getMicroBatch(seed)
  const budget = getBudgetProfile(6000)
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return <div className="library-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <section className="library-modal" role="dialog" aria-modal="true" aria-labelledby="library-title">
      <header className="library-header">
        <div><span className="eyebrow">生活游戏库 · 第 {seed} 批</span><h1 id="library-title">衣食住行，快乐各有来处</h1><p>换一批内容，不换价格档。每个主题都有具象商品与活动，让你看到选择不是随机的一句话。</p></div>
        <button className="icon-button" aria-label="关闭生活库" onClick={onClose}><X size={20} /></button>
      </header>
      <div className="library-budget"><Sparkles size={18} /><span><strong>本月预算画像</strong>：{budget.label}；当前 6,000 元收入下，20 元、140 元、480 元和 900 元都可能出现。</span></div>
      <div className="library-tiers"><span>微心动 20 元</span><span>日常 140 元</span><span>心愿 480 元</span><span>高客单 900 元</span></div>
      <div className="library-groups">
        {Object.entries(LIFE_THEMES).map(([key, theme]) => {
          const items = batch.filter((item) => item.theme === key)
          if (!items.length) return null
          return <section key={key} className="library-group"><h2>{theme.label}<small>{theme.tagline}</small></h2><div className="library-items">{items.map((item) => <article key={`${item.key}-${item.name}`}><strong>{item.name}</strong><span>{item.tags[0]}</span><small>¥{item.price} · {item.merchant}</small></article>)}</div></section>
        })}
      </div>
      <section className="library-high-tier"><h2>高客单特别场<small>收入越高，越能放心匹配</small></h2><div className="library-items">{HIGH_TIER_LIBRARY.map((item) => <article key={item.name}><strong>{item.name}</strong><span>{item.tags[0]}</span><small>¥{item.price} · {LIFE_THEMES[item.theme].label} · {item.priceTier === 'premium' ? '高客单' : item.priceTier === 'wish' ? '心愿' : '日常'}</small></article>)}</div></section>
      <footer className="library-footer"><button className="button secondary" onClick={onClose}>先回到开局</button><button className="button primary" onClick={onRotate}><Shuffle size={18} />换一批心动商品</button></footer>
    </section>
  </div>
}
