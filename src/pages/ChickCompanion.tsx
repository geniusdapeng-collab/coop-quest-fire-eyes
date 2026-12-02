import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import './chick-companion.css'

const sprite = './products/splash-chick.webp'
const clamp = (value: number) => Math.max(0, Math.min(1, value))
const coinDirections = [[-29, -30], [-13, -49], [10, -53], [35, -34], [31, -12]]

export function ChickCompanion({ celebrating, onChirp }: { celebrating: boolean; onChirp: () => void }) {
  const [position, setPosition] = useState({ x: .91, y: .85 })
  const [dragging, setDragging] = useState(false)
  const [burst, setBurst] = useState(0)
  const figureRef = useRef<HTMLSpanElement>(null)
  const reaction = useRef<Animation | null>(null)
  const gesture = useRef<{ pointerId: number; clientX: number; clientY: number; x: number; y: number } | null>(null)
  const suppressClick = useRef(false)

  function react() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    reaction.current?.cancel()
    reaction.current = figureRef.current?.animate([
      { transform: 'translateY(0) rotate(0) scale(1)' },
      { offset: .17, transform: 'translateY(2%) rotate(2deg) scale(1.045,.94)' },
      { offset: .48, transform: 'translateY(-14%) rotate(-7deg) scale(1.025,1.06)' },
      { offset: .78, transform: 'translateY(1%) rotate(3deg) scale(1.03,.97)' },
      { transform: 'translateY(0) rotate(0) scale(1)' },
    ], { duration: 640, easing: 'cubic-bezier(.27,.64,.4,1)' }) ?? null
    setBurst((count) => count + 1)
  }

  useEffect(() => { if (celebrating) react() }, [celebrating])
  useEffect(() => () => reaction.current?.cancel(), [])

  function startDrag(event: PointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary || event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    suppressClick.current = false
    gesture.current = { pointerId: event.pointerId, clientX: event.clientX, clientY: event.clientY, ...position }
  }

  function move(event: PointerEvent<HTMLButtonElement>) {
    const start = gesture.current
    if (!start || start.pointerId !== event.pointerId) return
    const dx = event.clientX - start.clientX
    const dy = event.clientY - start.clientY
    if (!suppressClick.current && Math.hypot(dx, dy) < 7) return
    const button = event.currentTarget
    const area = button.parentElement!
    suppressClick.current = true
    setDragging(true)
    setPosition({
      x: clamp(start.x + dx / Math.max(1, area.clientWidth - button.offsetWidth)),
      y: clamp(start.y + dy / Math.max(1, area.clientHeight - button.offsetHeight)),
    })
  }

  function finishDrag(event: PointerEvent<HTMLButtonElement>) {
    if (gesture.current?.pointerId !== event.pointerId) return
    gesture.current = null
    setDragging(false)
  }

  return <div className="chick-companion-area">
    <button
      type="button"
      className="chick-companion"
      aria-label="护钱袋小鸡，点按让它叫，可拖动"
      data-dragging={dragging}
      style={{ '--chick-x': `${position.x * 100}%`, '--chick-y': `${position.y * 100}%` } as CSSProperties}
      onPointerDown={startDrag}
      onPointerMove={move}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      onLostPointerCapture={finishDrag}
      onClick={(event) => {
        if (event.detail > 0 && suppressClick.current) return
        react()
        onChirp()
      }}
    >
      <span className="chick-shadow" aria-hidden="true" />
      <span className="chick-figure" ref={figureRef} aria-hidden="true">
        <span className="chick-breath">
          <img className="chick-cape" src={sprite} alt="" draggable={false} />
          <img className="chick-body" src={sprite} alt="" draggable={false} />
          <span className="chick-eyelid chick-eyelid-near" />
          <span className="chick-eyelid chick-eyelid-far" />
        </span>
      </span>
      {burst > 0 && <span key={burst} className="chick-coins" aria-hidden="true">
        {coinDirections.map(([x, y]) => <i key={x} style={{ '--coin-x': `${x}px`, '--coin-y': `${y}px` } as CSSProperties} />)}
      </span>}
    </button>
  </div>
}
