import { type CSSProperties, useEffect, useState } from 'react'
import { ArrowUpRight, Pause, Play, Repeat2 } from 'lucide-react'
import { LanguageBar } from '../../src/i18n/language-bar'
import type { Language } from '../../src/i18n/translate'
import './variants.css'
import './motion.css'

const demos = [
  ['贴边滑开', '双键原地，向左展开'],
  ['双行错峰', '两行文字依次升起'],
  ['轻弹归位', '越过终点，轻轻回落'],
  ['拉伸滑块', '先伸展，再收拢'],
  ['翻页展开', '从侧面翻入署名'],
  ['交叉淡入', '原位明暗交替'],
  ['弧线换位', '沿浅弧线移动'],
  ['按压回弹', '短暂压低，再舒展'],
  ['光带扫过', '高光跟随边缘'],
  ['分拍进场', '先切语言，再展开'],
]

export function MotionComparison() {
  const [active, setActive] = useState<Language[]>(() => demos.map(() => 'zh'))
  const [auto, setAuto] = useState(() =>
    !matchMedia('(prefers-reduced-motion: reduce)').matches
  )
  const [pace, setPace] = useState(1)
  const changeAll = () =>
    setActive((current) => {
      const target = current.every((lang) => lang === 'en') ? 'zh' : 'en'
      return current.map(() => target)
    })
  useEffect(() => {
    if (!auto) return
    const id = setInterval(changeAll, 1550 + pace * 500)
    return () => clearInterval(id)
  }, [auto, pace])
  return (
    <main className='motion-review' style={{ '--pace': pace } as CSSProperties}>
      <header>
        <span>AXIIA CUP</span>
        <h1>语言胶囊动效</h1>
        <p>点「中」或「EN」单独切换。点方案名称，在网站里试用。</p>
      </header>
      <nav aria-label='动画播放'>
        <button
          type='button'
          id='play'
          aria-pressed={auto}
          onClick={() =>
            setAuto(!auto)}
        >
          {auto ? <Pause size={15} /> : <Play size={15} />}
          {auto ? '暂停轮播' : '自动往返'}
        </button>
        <button
          type='button'
          id='swap'
          onClick={() => {
            setAuto(false)
            changeAll()
          }}
        >
          <Repeat2 size={16} />全部切换
        </button>
        <div role='group' aria-label='速度'>
          {[1, 2, 4].map((n) => (
            <button
              type='button'
              key={n}
              aria-pressed={pace === n}
              onClick={() => setPace(n)}
            >
              {1 / n}×
            </button>
          ))}
        </div>
      </nav>
      <p className='motion-reduced'>
        系统已开启减少动态效果，当前使用即时切换。
      </p>
      <ol>
        {demos.map(([name, copy], i) => (
          <li key={name}>
            <a href={'/preview?motion#' + (i + 1)}>
              <span>{String(i + 1).padStart(2, '0')}</span>
              <strong>
                {name}
                <ArrowUpRight size={14} aria-hidden />
              </strong>
              <small>{copy}</small>
            </a>
            <LanguageBar
              variant={i + 1}
              language={active[i]}
              choose={(lang) => {
                setAuto(false)
                setActive((current) =>
                  current.map((v, j) => i === j ? lang : v)
                )
              }}
            />
          </li>
        ))}
      </ol>
    </main>
  )
}
