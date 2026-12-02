import { useId, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, MessageCircleHeart } from 'lucide-react'
import type { SceneSpec } from '@contracts/generative'
import { reviewsForScene } from '@contracts/product-profile'

export function ProductReviewCloud({ scene }: { scene: SceneSpec }) {
  const headingId = useId()
  const sliderId = useId()
  const slider = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(0)
  const reviews = reviewsForScene(scene)
  const split = Math.ceil(reviews.length / 2)
  const groups = reviews.length > 4 ? [reviews.slice(0, split), reviews.slice(split)] : [reviews]

  if (!reviews.length) return null

  function goTo(index: number) {
    if (index < 0 || index >= groups.length || !slider.current) return
    slider.current.scrollTo({ left: slider.current.clientWidth * index })
  }

  return <section className="product-reviews" aria-labelledby={headingId}>
    <header className="product-reviews-header">
      <div>
        <MessageCircleHeart size={21} aria-hidden="true" />
        <h2 id={headingId}>买家怎么说</h2>
        <span>游戏内模拟</span>
      </div>
      {groups.length > 1 && <div className="product-reviews-nav">
        <button type="button" aria-label="上一组评价" aria-controls={sliderId} aria-disabled={active === 0} onClick={() => goTo(active - 1)}><ChevronLeft size={17} /></button>
        <button type="button" aria-label="下一组评价" aria-controls={sliderId} aria-disabled={active === groups.length - 1} onClick={() => goTo(active + 1)}><ChevronRight size={17} /></button>
      </div>}
    </header>
    <div id={sliderId} ref={slider} className="product-reviews-slider" tabIndex={groups.length > 1 ? 0 : undefined} role="group" aria-label="模拟买家评价，可横向滑动" onScroll={(event) => {
      const { scrollLeft, clientWidth } = event.currentTarget
      if (clientWidth) setActive(Math.min(groups.length - 1, Math.max(0, Math.round(scrollLeft / clientWidth))))
    }}>
      {groups.map((group, index) => <ul className="product-reviews-cloud" key={index}>
        {group.map((review, reviewIndex) => <li key={`${reviewIndex}-${review}`}>{review}</li>)}
      </ul>)}
    </div>
    {groups.length > 1 && <div className="product-reviews-position" aria-hidden="true">{groups.map((_, index) => <span key={index} className={index === active ? 'active' : undefined} />)}</div>}
  </section>
}
