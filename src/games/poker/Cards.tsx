import { useState, useRef } from 'react'
import back from '../../art/back.svg'
import { CardFace } from '../blackjack/ui/Deck'
import type { Card } from './rank'

function Cover() {
  return <img src={back} className="card-cover" alt="비공개" draggable={false} />
}

export function Face({ card, highlight = false }: { card: Card | null; highlight?: boolean }) {
  return (
    <span className={'pk-face' + (highlight ? ' pk-best' : '')}>
      {card ? <CardFace card={card} /> : <Cover />}
    </span>
  )
}

export function Peel({ card, reveal }: { card: Card; reveal: () => void }) {
  const [drag, setDrag] = useState(0)
  const start = useRef<{ x: number; y: number } | null>(null)
  const progress = useRef(0)
  return (
    <button
      className="pk-peel pk-face"
      aria-label="7구 펼치기"
      onPointerDown={(e) => {
        if (!e.isPrimary) return
        start.current = { x: e.clientX, y: e.clientY }
        progress.current = 0
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        if (!start.current || !e.isPrimary) return
        const distance = Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y)
        progress.current = Math.min(1, distance / e.currentTarget.offsetWidth)
        setDrag(progress.current)
      }}
      onPointerCancel={() => {
        start.current = null
        setDrag(0)
      }}
      onPointerUp={(e) => {
        if (!start.current || !e.isPrimary) return
        start.current = null
        if (progress.current < 0.06 || progress.current > 0.44) reveal()
        else setDrag(0)
      }}
      onClick={(e) => {
        if (e.detail === 0) reveal()
      }}
    >
      {drag > 0 && <CardFace card={card} />}
      <span
        style={{
          transform: 'translate(' + drag * 38 + '%, ' + drag * 85 + '%) rotate(' + drag * 9 + 'deg)',
        }}
      >
        <Cover />
      </span>
      <strong>쪼기</strong>
    </button>
  )
}
