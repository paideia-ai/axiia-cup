import { useTranslate } from '../i18n/language'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'

import type { Side } from '../api/types'
import type { ReplayBeatStep } from '../lib/replay'
import type { SpeakerLabels } from './timeline/labels'
import { judgeFavorSide, sideName } from './timeline/labels'
import { tm } from '../testmode/mark'
import { judgeTrendGeometry } from '../lib/judge-trend-geometry'
import './judge-trend.css'

// 裁判倾向轨迹小图（#24，P4 前端）：x＝节拍序（os-N），y＝带号强度——倾向
// A 侧向上、B 侧向下，幅度按强度档位离散取值。单序列折线：极性主要由位置
// （上/下）承载，点色沿用全站的侧别色（A=accent、B=info）作冗余强化；changed
// 节拍加同色空心外圈。零节拍不渲染（#18，不留空壳）；回放中传入 revealedKeys
// 只画已揭示的节拍——x 轴范围按全部节拍固定，图随回放逐点长满，兼作进度感。
//
// 心声的图上承载（F4 / B8「移动端正常做」）：节拍点可点按、可聚焦，选中后在
// 图下方内联显示完整心声——SVG <title> 只是桌面悬停加分（触屏不显示、键盘
// 不可达、且 excerpt 截断 60 字）。内联而非浮层：窄屏无定位问题，也不会被
// 外层 overflow-x-auto 裁掉。

const STRENGTH_MAGNITUDE: Record<string, number> = {
  胜负已定: 1,
  明显: 0.75,
  略偏: 0.5,
  均势: 0.25,
}
// 词汇外的强度文本按中档处理；favor 解析不出侧别时落在 0 线上。
const DEFAULT_MAGNITUDE = 0.5

// New stance values use the scenario decision vocabulary only. Historical
// favor values retain their original role/lane mapping and legacy axis labels.

const SIDE_COLOR: Record<Side, string> = {
  a: 'var(--accent)',
  b: 'var(--info)',
}
const NEUTRAL_COLOR = 'var(--foreground-subtle)'

const HEIGHT = 120
const MID_Y = HEIGHT / 2
const AMPLITUDE = 42

function excerpt(text: string | null, limit = 60): string {
  if (!text) return ''
  return text.length > limit ? `${text.slice(0, limit)}…` : text
}

export function JudgeTrendChart({
  beats,
  labels,
  speakers,
  revealedKeys = null,
  fitWidth = false,
  onSelectBeat,
  connectionGap = 4,
  legendPosition = 'side',
}: {
  beats: ReplayBeatStep[]
  labels: SpeakerLabels
  speakers: string[]
  // 回放揭示切片：null＝完整战报（全画）。
  revealedKeys?: ReadonlySet<string> | null
  // Narrow sidebars retain the normal spacing until the full plot no longer fits.
  fitWidth?: boolean
  onSelectBeat?: (key: string) => void
  // Optional pixel clearance from the visible marker edge, including its ring.
  connectionGap?: number
  legendPosition?: 'side' | 'stacked'
}) {
  const t = useTranslate()

  // F4：选中节拍的 key。hooks 一律声明在零节拍提前 return 之前。
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const plotContainer = useRef<HTMLDivElement>(null)
  const [availableWidth, setAvailableWidth] = useState<number | null>(null)
  useLayoutEffect(() => {
    const container = plotContainer.current
    if (!fitWidth || !container) return
    const measure = () => setAvailableWidth(container.clientWidth)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(container)
    return () => observer.disconnect()
  }, [fitWidth, beats.length])
  const allPoints = beats
    .map((step) => {
      const side = judgeFavorSide(labels, step.beat.favor, step.beat.dimension)
      const magnitude = side == null
        ? 0
        : STRENGTH_MAGNITUDE[step.beat.strength ?? ''] ?? DEFAULT_MAGNITUDE
      const y = side === 'a'
        ? MID_Y - magnitude * AMPLITUDE
        : side === 'b'
        ? MID_Y + magnitude * AMPLITUDE
        : MID_Y
      return {
        step,
        radius: selectedKey === step.verdict.key
          ? 10.5 + 2.5 / 2
          : step.changed
          ? 8 + 1.5 / 2
          : 4.5 + 2 / 2,
        y,
        color: side ? SIDE_COLOR[side] : NEUTRAL_COLOR,
      }
    })

  const geometry = judgeTrendGeometry(allPoints, {
    gap: connectionGap,
    availableWidth: fitWidth ? availableWidth ?? undefined : undefined,
  })
  const points = allPoints.map((point, index) => ({
    ...point,
    x: geometry.xs[index],
  })).filter((point) =>
    revealedKeys == null || revealedKeys.has(point.step.verdict.key)
  )

  // 回放收缩/退出会让节拍从图上消失（F4）：key 不在可见集合里就清掉选中，
  // 不把上一次的说明残留到下一轮回放。
  const revealedSignature = points
    .map((point) => point.step.verdict.key)
    .join('|')
  useEffect(() => {
    setSelectedKey((current) =>
      current != null && !revealedSignature.split('|').includes(current)
        ? null
        : current
    )
  }, [revealedSignature])

  if (beats.length === 0) return null
  const isStance = beats.every((step) => step.beat.dimension === 'stance')
  const title = isStance ? '裁判立场倾向' : '裁判倾向轨迹（旧版）'
  const nameA = isStance
    ? labels.module?.judgeStances?.a ?? '立场甲'
    : sideName(labels, 'a', speakers)
  const nameB = isStance
    ? labels.module?.judgeStances?.b ?? '立场乙'
    : sideName(labels, 'b', speakers)

  const width = geometry.width
  const line = geometry.segments.filter((_, index) =>
    revealedKeys == null ||
    (revealedKeys.has(allPoints[index].step.verdict.key) &&
      revealedKeys.has(allPoints[index + 1].step.verdict.key))
  ).map((segment) =>
    `M${segment.x1} ${segment.y1} L${segment.x2} ${segment.y2}`
  ).join(' ')
  const selected =
    points.find((point) => point.step.verdict.key === selectedKey) ?? null
  const toggleSelect = (key: string) => {
    setSelectedKey((current) => (current === key ? null : key))
    onSelectBeat?.(key)
  }

  return (
    <div {...tm('FA.trend-chart')} className='ph-no-capture space-y-2'>
      <div className='flex flex-wrap items-baseline gap-x-3 gap-y-1'>
        <p className='text-[11px] font-semibold tracking-[0.08em] text-(--foreground-muted)'>
          {t(title)}
        </p>
      </div>
      <div
        className={legendPosition === 'stacked'
          ? 'grid grid-cols-1 gap-2'
          : 'flex items-stretch gap-3'}
      >
        <div
          {...tm('FA.trend-legend')}
          className={legendPosition === 'stacked'
            ? 'contents text-[11px] text-(--foreground-subtle)'
            : 'flex shrink-0 flex-col justify-between text-[11px] text-(--foreground-subtle)'}
          style={legendPosition === 'side' ? { height: HEIGHT } : undefined}
        >
          <span
            className={legendPosition === 'stacked'
              ? 'col-start-1 row-start-1 inline-flex items-center gap-1.5'
              : 'inline-flex items-center gap-1.5'}
          >
            <span
              aria-hidden
              className='inline-block h-2 w-2 rounded-full'
              style={{ background: SIDE_COLOR.a }}
            />
            {t(nameA)}
          </span>
          <span
            className={legendPosition === 'stacked'
              ? 'col-start-1 row-start-3 inline-flex items-center gap-1.5'
              : 'inline-flex items-center gap-1.5'}
          >
            <span
              aria-hidden
              className='inline-block h-2 w-2 rounded-full'
              style={{ background: SIDE_COLOR.b }}
            />
            {t(nameB)}
          </span>
        </div>
        <div
          ref={plotContainer}
          className={legendPosition === 'stacked'
            ? 'judge-trend-scroll col-start-1 row-start-2 min-w-0 overflow-x-auto'
            : 'judge-trend-scroll min-w-0 flex-1 overflow-x-auto'}
        >
          <svg
            {...tm('FA.trend-plot')}
            width={width}
            height={HEIGHT}
            role='group'
            aria-label={t(
              '{0}：上为{1}，下为{2}，共 {3} 拍',
              t(title),
              t(nameA),
              t(nameB),
              beats.length,
            )}
            className='block'
          >
            <line
              x1={0}
              y1={MID_Y}
              x2={width}
              y2={MID_Y}
              stroke='var(--border)'
              strokeWidth={1}
            />
            {line
              ? (
                <path
                  d={line}
                  fill='none'
                  stroke='var(--foreground-muted)'
                  strokeWidth={2}
                  strokeLinejoin='round'
                  strokeLinecap='round'
                />
              )
              : null}
            {points.map((point) => {
              const key = point.step.verdict.key
              const isSelected = selectedKey === key
              return (
                // F4：点按 / Enter / 空格选中节拍，图下方内联显示完整心声；
                // <title> 保留作桌面悬停加分。
                <g
                  {...tm('FA.trend-beat')}
                  key={key}
                  role='button'
                  tabIndex={0}
                  aria-pressed={isSelected}
                  aria-label={t('点选查看 {0} 心声', t(key))}
                  onClick={() => toggleSelect(key)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      toggleSelect(key)
                    }
                  }}
                  style={{ cursor: 'pointer', touchAction: 'manipulation' }}
                >
                  <title>
                    {t(
                      [
                        `${point.step.verdict.key} · 倾向：${
                          point.step.beat.favor ?? '—'
                        }${
                          point.step.beat.strength
                            ? `（${point.step.beat.strength}）`
                            : ''
                        }`,
                        point.step.beat.attention
                          ? `最挂心：${point.step.beat.attention}`
                          : '',
                        excerpt(
                          point.step.beat.os ?? point.step.beat.fallbackText,
                        ),
                      ].filter(Boolean).join('\n'),
                    )}
                  </title>
                  {/* F4：不可见命中圆——触控目标撑到 28px 见方。 */}
                  <circle
                    cx={point.x}
                    cy={point.y}
                    r={14}
                    fill='transparent'
                    stroke='none'
                  />
                  {point.step.changed
                    ? (
                      <circle
                        cx={point.x}
                        cy={point.y}
                        r={8}
                        fill='none'
                        stroke={point.color}
                        strokeWidth={1.5}
                      />
                    )
                    : null}
                  {isSelected
                    ? (
                      <circle
                        cx={point.x}
                        cy={point.y}
                        r={10.5}
                        fill='none'
                        stroke={point.color}
                        strokeWidth={2.5}
                      />
                    )
                    : null}
                  <circle
                    cx={point.x}
                    cy={point.y}
                    r={4.5}
                    fill={point.color}
                    stroke='var(--background)'
                    strokeWidth={2}
                  />
                </g>
              )
            })}
          </svg>
        </div>
      </div>
      {selected && !onSelectBeat
        ? (
          // F4：内联心声说明——完整 os / fallback（<title> 只截 60 字），
          // 「查看心声卡」滚到对话全文里那张始终可见的卡。
          <div
            {...tm('FA.trend-beat-detail')}
            className='rounded-xl border border-dashed border-(--border) px-3 py-2.5'
          >
            <div className='flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs text-(--foreground-subtle)'>
              <span className='font-semibold text-(--foreground)'>
                {t(
                  '{0} · 倾向：{1}{2}',
                  t(selected.step.verdict.key),
                  selected.step.beat.favor ?? '—',
                  t(
                    selected.step.beat.strength
                      ? `（${selected.step.beat.strength}）`
                      : '',
                  ),
                )}
              </span>
              {selected.step.beat.attention
                ? (
                  <span>
                    {t('最挂心：{0}', t(selected.step.beat.attention))}
                  </span>
                )
                : null}
              <span className='ml-auto inline-flex items-center gap-3'>
                <button
                  {...tm('FA.trend-view-card-button')}
                  type='button'
                  onClick={() =>
                    document
                      .getElementById(`beat-${selected.step.verdict.key}`)
                      ?.scrollIntoView({
                        behavior: 'smooth',
                        block: 'center',
                      })}
                  className='cursor-pointer font-semibold text-(--info) transition hover:opacity-80'
                >
                  {t('查看心声卡')}
                </button>
                <button
                  {...tm('FA.trend-close-button')}
                  type='button'
                  onClick={() => setSelectedKey(null)}
                  className='cursor-pointer font-semibold transition hover:text-(--foreground)'
                >
                  {t('关闭')}
                </button>
              </span>
            </div>
            {(selected.step.beat.os ?? selected.step.beat.fallbackText)
              ? (
                <p className='mt-1.5 whitespace-pre-wrap text-sm italic leading-relaxed text-(--foreground)'>
                  {t(selected.step.beat.os ?? selected.step.beat.fallbackText)}
                </p>
              )
              : null}
          </div>
        )
        : null}
    </div>
  )
}
