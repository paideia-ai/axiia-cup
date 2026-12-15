import { useTranslate } from '../../i18n/language'
import type { ReactNode } from 'react'

import type { TurnDTO } from '../../api/types'
import type { ScriptEvent } from '../../lib/event'
import {
  eventNumber,
  eventRecord,
  eventString,
  eventSummary,
  eventType,
  scriptEvent,
} from '../../lib/event'
import { crossIdentified } from '../../lib/scoring-reasoning'
import type { SpeakerLabels } from './labels'
import { renderJuryEvent } from './jury-event-row'
import { speakerName } from './labels'
import { tm } from '../../testmode/mark'

// One rendering per `game.emit` type. An unknown type is still a row: its own text
// if it carries one, its type name otherwise, with the payload behind a fold. The
// SPA never dumps raw JSON into the reading flow.

function Narration({ children }: { children: ReactNode }) {
  return (
    <div className='rounded-lg border border-dashed border-(--border) bg-white/2 px-4 py-3 text-center'>
      {children}
    </div>
  )
}

function SceneRow({
  event,
  labels,
}: {
  event: ScriptEvent
  labels: SpeakerLabels
}) {
  const t = useTranslate()

  const actor = eventString(event, 'actor')
  const text = eventString(event, 'text') ?? ''
  return (
    <Narration>
      {actor
        ? (
          <p className='text-[11px] font-semibold tracking-[0.1em] text-(--foreground-muted)'>
            {t(speakerName(labels, actor))}
          </p>
        )
        : null}
      <p
        {...tm('FA.event-scene')}
        className='mt-1 whitespace-pre-wrap text-sm text-(--foreground-subtle)'
      >
        {t(text)}
      </p>
    </Narration>
  )
}

function OrderRow({
  event,
  labels,
}: {
  event: ScriptEvent
  labels: SpeakerLabels
}) {
  const t = useTranslate()

  const actor = eventString(event, 'actor')
  const first = eventString(event, 'first')
  const second = eventString(event, 'second')
  return (
    <div
      {...tm('FA.event-order')}
      className='rounded-lg border border-(--border) bg-[rgba(96,165,250,0.06)] px-4 py-3'
    >
      <p className='text-[11px] font-semibold tracking-[0.1em] text-(--info)'>
        {t(
          '次序已定{0}',
          t(actor ? ` · ${t(speakerName(labels, actor))}` : ''),
        )}
      </p>
      <div className='mt-2 flex flex-wrap items-center gap-2 text-sm text-(--foreground)'>
        <span className='rounded-md bg-white/6 px-2.5 py-1'>
          {t('先 · {0}', t(first ? speakerName(labels, first) : '—'))}
        </span>
        <span className='text-(--foreground-muted)'>{t('然后')}</span>
        <span className='rounded-md bg-white/6 px-2.5 py-1'>
          {t('后 · {0}', t(second ? speakerName(labels, second) : '—'))}
        </span>
      </div>
    </div>
  )
}

function GestureRow({
  event,
  labels,
}: {
  event: ScriptEvent
  labels: SpeakerLabels
}) {
  const t = useTranslate()

  const actor = eventString(event, 'actor')
  const opened = event.opened === true
  const who = actor ? speakerName(labels, actor) : '他'
  return (
    <p
      {...tm('FA.event-gesture')}
      className={`px-4 py-1.5 text-center text-sm italic ${
        opened ? 'text-(--warning)' : 'text-(--foreground-muted)'
      }`}
    >
      （{t(opened ? `${who}拆开密函，细读` : `${who}始终未拆密函`)}）
    </p>
  )
}

export function VerdictEventRow({
  event,
  labels,
  requestDetails,
  requestGroups,
  judgmentAside,
  children,
}: {
  event: ScriptEvent
  labels: SpeakerLabels
  requestDetails?: Record<string, ReactNode>
  requestGroups?: { label: string; ids: string[] }[]
  judgmentAside?: ReactNode
  children?: ReactNode
}) {
  const t = useTranslate()

  const actor = eventString(event, 'actor')
  const judgment = eventString(event, 'judgment') ??
    eventString(event, 'scheme')
  const winner = eventString(event, 'winner')
  const requests = eventRecord(event, 'requests')
  const requestEntries = Object.entries(requests ?? {})
  const groups = requestGroups
    ? [
      ...requestGroups.map((group) => ({
        label: group.label,
        entries: requestEntries.filter(([id]) => group.ids.includes(id)),
      })),
      {
        label: '',
        entries: requestEntries.filter(([id]) =>
          !requestGroups.some((group) => group.ids.includes(id))
        ),
      },
    ].filter((group) => group.entries.length > 0)
    : [{ label: '', entries: requestEntries }]
  return (
    <div
      {...tm('FA.event-verdict')}
      className='rounded-xl border border-(--border) bg-[rgba(224,74,47,0.06)] px-4 py-4'
    >
      <p className='text-[11px] font-semibold tracking-[0.1em] text-(--accent)'>
        {t('裁决{0}', t(actor ? ` · ${t(speakerName(labels, actor))}` : ''))}
      </p>
      {judgment
        ? (
          <div className='mt-2 flex items-baseline justify-between gap-3'>
            <p className='text-base font-semibold text-(--foreground)'>
              {t(judgment)}
            </p>
            {judgmentAside}
          </div>
        )
        : null}
      {winner
        ? (
          <p className='mt-1 text-sm text-(--foreground-subtle)'>
            {t('采信 {0}', t(speakerName(labels, winner)))}
          </p>
        )
        : null}
      {requests
        ? (
          <div {...tm('FA.event-verdict-requests')} className='mt-3 space-y-4'>
            {groups.map((group) => (
              <div
                key={group.label}
                role={group.label ? 'group' : undefined}
                aria-label={t(group.label || undefined)}
              >
                {group.label && (
                  <h3 className='mb-2 text-xs font-semibold text-(--foreground-subtle)'>
                    {t(group.label)}
                  </h3>
                )}
                <div
                  className={group.label
                    ? 'grid gap-1.5 sm:grid-cols-3'
                    : 'grid grid-cols-2 gap-1.5 sm:grid-cols-3'}
                >
                  {group.entries.map(([id, decision]) => (
                    <div
                      key={id}
                      className={`rounded-md px-2.5 py-1.5 text-xs ${
                        decision === '同意'
                          ? 'bg-[rgba(52,211,153,0.12)] text-(--success)'
                          : 'bg-white/4 text-(--foreground-muted)'
                      }`}
                    >
                      <div className='flex items-center justify-between gap-2'>
                        <span className='font-mono'>{id}</span>
                        <span>{t(decision)}</span>
                      </div>
                      {requestDetails?.[id]}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )
        : null}
      {children}
    </div>
  )
}

function ScoreRow({
  event,
  labels,
}: {
  event: ScriptEvent
  labels: SpeakerLabels
}) {
  const t = useTranslate()

  const scoreA = eventNumber(event, 'scoreA')
  const scoreB = eventNumber(event, 'scoreB')
  const winner = eventString(event, 'winner')
  const trueRequests = eventRecord(event, 'trueRequests')
  const guesses = eventRecord(event, 'guesses')
  // Whichever keys the script chose to break the ledger down by — sides in one
  // scenario, role or NPC lanes in the next.
  const sides = [
    ...new Set([
      ...Object.keys(trueRequests ?? {}),
      ...Object.keys(guesses ?? {}),
    ]),
  ]
  // F2（#69）：原本要两行对读才知道的「猜中/被识破」就地标注，与结果卡、
  // 隐藏目标区块同一口径——派生统一收进 crossIdentified（round4 评审 #9），
  // 只在恰好两侧对猜时有定义。
  const cross = crossIdentified(trueRequests, guesses)
  return (
    <div
      {...tm('FA.event-score')}
      className='rounded-xl border border-(--border) bg-white/2 px-4 py-4'
    >
      <p className='text-[11px] font-semibold tracking-[0.1em] text-(--foreground-muted)'>
        {t('计分')}
      </p>
      <div className='mt-2 flex items-baseline gap-3 text-sm text-(--foreground)'>
        <span className='text-lg font-black'>
          {scoreA ?? '—'} : {scoreB ?? '—'}
        </span>
        {winner
          ? (
            <span className='text-(--foreground-subtle)'>
              {t('胜方 {0}', t(speakerName(labels, winner)))}
            </span>
          )
          : null}
      </div>
      {trueRequests || guesses
        ? (
          <div className='mt-3 space-y-1 text-xs text-(--foreground-subtle)'>
            {sides.map((side) => {
              const truth = trueRequests?.[side]
              const guess = guesses?.[side]
              if (!truth && !guess) return null
              return (
                <p {...tm('FA.event-score-side')} key={side}>
                  {t(speakerName(labels, side))}
                  {truth
                    ? (
                      <>
                        {' '}
                        {t('真目标')}{' '}
                        <span className='font-mono text-(--foreground)'>
                          {t(truth)}
                        </span>
                        {cross.identified[side] === true
                          ? (
                            <span className='text-(--accent)'>
                              {t('（被识破）')}
                            </span>
                          )
                          : null}
                      </>
                    )
                    : null}
                  {guess
                    ? (
                      <>
                        {' '}
                        {t('· 猜')}{' '}
                        <span className='font-mono text-(--foreground)'>
                          {t(guess)}
                        </span>
                        {cross.guessedRight[side] === true
                          ? (
                            <span className='text-(--success)'>
                              {t('（猜中）')}
                            </span>
                          )
                          : null}
                      </>
                    )
                    : null}
                </p>
              )
            })}
          </div>
        )
        : null}
    </div>
  )
}

function GenericRow({
  event,
  turn,
  labels,
}: {
  event: ScriptEvent | null
  turn: TurnDTO
  labels: SpeakerLabels
}) {
  const t = useTranslate()

  const type = event ? eventType(event) : null
  const summary = event ? eventSummary(event) : null
  const line = summary ?? turn.finalText
  return (
    <Narration>
      <p
        {...tm('FA.event-generic')}
        className='text-[11px] font-semibold tracking-[0.1em] text-(--foreground-muted)'
      >
        {t(speakerName(labels, turn.speaker))}
        {t(type ? ` · ${type}` : '')}
      </p>
      <p className='mt-1 whitespace-pre-wrap text-sm text-(--foreground-subtle)'>
        {t(line || '（本场景的一个事件，此版本尚未适配呈现）')}
      </p>
      {event
        ? (
          <details {...tm('FA.event-raw-data')} className='mt-2 text-left'>
            <summary className='cursor-pointer text-[11px] text-(--foreground-muted)'>
              {t('原始数据')}
            </summary>
            <pre className='mt-1 overflow-x-auto rounded-md bg-black/30 p-2 text-[11px] text-(--foreground-muted)'>
              {JSON.stringify(event, null, 2)}
            </pre>
          </details>
        )
        : null}
    </Narration>
  )
}

// Event rows are narration the engine committed without an LLM call — a 密函
// delivery, not somebody speaking. They must never read as a speech bubble.
export function EventRow({
  turn,
  labels,
  scenarioID,
  showReasoning,
  previousSecretPoll,
  speechNumber,
}: {
  speechNumber?: number
  previousSecretPoll?: ScriptEvent
  turn: TurnDTO
  labels: SpeakerLabels
  scenarioID: string
  showReasoning: boolean
}) {
  const event = scriptEvent(turn)
  const juryRow = event && scenarioID === 'legal-harbor-murder-jury'
    ? renderJuryEvent(
      event,
      labels,
      showReasoning,
      previousSecretPoll,
      speechNumber,
    )
    : null
  if (juryRow) return juryRow
  switch (event ? eventType(event) : null) {
    case 'scene':
      return <SceneRow event={event!} labels={labels} />
    case 'order':
      return <OrderRow event={event!} labels={labels} />
    case 'gesture':
      return <GestureRow event={event!} labels={labels} />
    case 'verdict':
      return scenarioID === 'trolley-problem'
        ? null
        : <VerdictEventRow event={event!} labels={labels} />
    case 'score':
      return scenarioID === 'fengyiting-real'
        ? null
        : <ScoreRow event={event!} labels={labels} />
    default:
      return <GenericRow event={event} turn={turn} labels={labels} />
  }
}
