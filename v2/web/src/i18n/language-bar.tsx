import { GripVertical } from 'lucide-react'
import { type CSSProperties, type PointerEvent, useRef, useState } from 'react'
import type { Language } from './translate'
import './language.css'

export type LanguageProps = {
  language: Language
  loading?: boolean
  choose: (language: Language) => void
}

function clamp(fraction: number) {
  return Math.max(0, Math.min(1, fraction))
}

// Store a fraction of the available travel. A resized viewport or the mobile
// navigation can then reduce the travel without pushing us off screen.
export function LanguageBar(
  { language, choose, loading, variant = 1 }: LanguageProps & {
    variant?: number
  },
) {
  const panel = useRef<HTMLDivElement>(null)
  const [position, setPosition] = useState({ x: 1, y: 1 })
  const drag = useRef<
    {
      id: number
      startX: number
      startY: number
      width: number
      height: number
      moved: boolean
      origin: typeof position
    } | null
  >(null)
  const en = language === 'en'
  const moveLabel = en
    ? 'Drag to move, or click to switch sides'
    : '拖动悬浮窗，或点击换边'

  function start(e: PointerEvent<HTMLButtonElement>) {
    const box = panel.current
    const area = box?.parentElement
    if (!box || !area || !e.isPrimary || e.button !== 0) return
    drag.current = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origin: position,
      width: Math.max(1, area.clientWidth - box.offsetWidth),
      height: Math.max(1, area.clientHeight - box.offsetHeight),
      moved: false,
    }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function move(e: PointerEvent<HTMLButtonElement>) {
    const d = drag.current
    if (
      !d || d.id !== e.pointerId || !e.currentTarget.hasPointerCapture(d.id)
    ) return
    const dx = e.clientX - d.startX
    const dy = e.clientY - d.startY
    if (!d.moved && Math.hypot(dx, dy) < 5) return
    d.moved = true
    setPosition({
      x: clamp(d.origin.x + dx / d.width),
      y: clamp(d.origin.y + dy / d.height),
    })
  }
  return (
    <div className='language-area' translate='no'>
      <div
        className='language-float'
        ref={panel}
        data-variant={variant}
        data-language={language}
        style={{
          top: position.y * 100 + '%',
          translate: `0 ${-position.y * 100}%`,
          '--room': 1 - position.x,
        } as CSSProperties}
      >
        {variant === 1 && (
          <span className='language-sleeve' aria-hidden='true' />
        )}
        <div
          className='language-buttons'
          role='group'
          aria-label={en ? 'Language' : '语言'}
        >
          <button
            type='button'
            lang='zh-CN'
            aria-label='中文'
            aria-pressed={!en}
            onClick={() => choose('zh')}
          >
            中
          </button>
          <button
            type='button'
            lang='en'
            aria-label='English'
            aria-pressed={en}
            onClick={() => choose('en')}
          >
            EN
          </button>
        </div>
        <button
          type='button'
          className='language-handle'
          aria-label={moveLabel}
          title={moveLabel}
          onPointerDown={start}
          onPointerMove={move}
          onPointerCancel={() => {
            drag.current = null
          }}
          onClick={(e) => {
            if (e.detail === 0 || !drag.current?.moved) {
              setPosition((p) => ({ ...p, x: p.x >= 0.5 ? 0 : 1 }))
            }
            drag.current = null
          }}
        >
          <GripVertical size={13} strokeWidth={1.8} aria-hidden='true' />
        </button>
        <span className='language-credit' lang='en' aria-hidden={!en}>
          {loading ? 'Loading…' : (
            <>
              <span>Translated by</span> <strong>Gemini 4 Neon</strong>
            </>
          )}
        </span>
      </div>
    </div>
  )
}
