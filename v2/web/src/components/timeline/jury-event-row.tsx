import { useTranslate } from '../../i18n/language'
import { OutputBody, OutputBoundary, OutputText } from '../emotion-playback'
import { ArrowRight } from 'lucide-react'
import '../verdict-accent.css'
import type { ReactNode } from 'react'
import type { JSONValue } from '../../api/types'
import type { ScriptEvent } from '../../lib/event'
import {
  eventArray,
  eventBoolean,
  eventNumber,
  eventString,
  eventStringArray,
  eventType,
} from '../../lib/event'
import type { SpeakerLabels } from './labels'
import { speakerName } from './labels'
import { ReasoningFold } from './reasoning-fold'
import { Badge } from '../ui/badge'
import { RolePortrait } from '../role-portrait'
import { tm } from '../../testmode/mark'

const ACTION_LABELS: Record<string, string> = {
  SECRET_POLL: '发起秘密意向投票',
  EARLY_FINAL_MOTION: '发起提前终局动议',
  REREAD_E1_RECORDS: '复核 E1：内审、停约与当晚邀约',
  REPLAY_E2_TIMELINE: '复核 E2：八分钟时间线',
  INSPECT_E3_SCENE: '复核 E3：现场与维修锤',
  INSPECT_E4_FORENSICS: '复核 E4：法医与痕迹',
  COMPARE_E5_STATEMENTS: '复核 E5：两次陈述与未求助',
  SPEAK: '开始公开发言',
  PASS: '结束中场行动窗口',
}

function JurySpeech({
  event,
  labels,
  showReasoning,
  speechNumber,
}: {
  event: ScriptEvent
  labels: SpeakerLabels
  showReasoning: boolean
  speechNumber?: number
}) {
  const t = useTranslate()

  const actor = eventString(event, 'actor') ?? ''
  const speech = eventString(event, 'text') ?? ''
  const reasoning = eventString(event, 'reasoning') ?? ''
  return (
    <OutputBoundary
      outputRef={eventString(event, 'outputRef')}
      labels={labels}
      speaker={actor}
    >
      <div
        {...tm('FA.jury-speech')}
        className='portrait-speech rounded-xl border border-(--border) bg-white/2 px-4 py-3'
      >
        <p className='portrait-speaker mb-2 flex items-center gap-2 text-xs font-semibold text-(--foreground-subtle)'>
          <RolePortrait labels={labels} speaker={actor} />
          {t(speakerName(labels, actor))}
          {speechNumber != null && (
            <span data-speech-number={speechNumber}>#{speechNumber}</span>
          )}
        </p>
        <OutputBody>
          <p className='mt-1 whitespace-pre-wrap text-sm leading-6 text-(--foreground)'>
            <OutputText text={speech || t('暂无公开发言')} />
          </p>
        </OutputBody>
        {showReasoning ? <ReasoningFold text={reasoning} /> : null}
      </div>
    </OutputBoundary>
  )
}

interface Ballot {
  outputRef?: string
  juror: string
  vote: string
  reason: string
  reasoning: string
  keyEvidence: string[]
}

interface PrivateMessage {
  outputRef?: string
  exchange: number | null
  speaker: string
  text: string
  reasoning: string
}

function objectOf(value: JSONValue): Record<string, JSONValue> | null {
  return value != null && typeof value === 'object' && !Array.isArray(value)
    ? value
    : null
}

function ballotsOf(event: ScriptEvent, key: string): Ballot[] {
  return (eventArray(event, key) ?? []).flatMap((value) => {
    const object = objectOf(value)
    if (!object || typeof object.juror !== 'string') return []
    return [{
      outputRef: typeof object.outputRef === 'string'
        ? object.outputRef
        : undefined,
      juror: object.juror,
      vote: typeof object.vote === 'string'
        ? object.vote
        : typeof object.procedureVote === 'string'
        ? object.procedureVote
        : typeof object.verdict === 'string'
        ? object.verdict
        : '',
      reason: typeof object.reason === 'string' ? object.reason : '',
      reasoning: typeof object.reasoning === 'string' ? object.reasoning : '',
      keyEvidence: Array.isArray(object.keyEvidence)
        ? object.keyEvidence.filter((item): item is string =>
          typeof item === 'string'
        )
        : [],
    }]
  })
}

function messagesOf(event: ScriptEvent): PrivateMessage[] {
  return (eventArray(event, 'messages') ?? []).flatMap((value) => {
    const object = objectOf(value)
    if (
      !object || typeof object.speaker !== 'string' ||
      typeof object.text !== 'string'
    ) return []
    return [{
      outputRef: typeof object.outputRef === 'string'
        ? object.outputRef
        : undefined,
      exchange: typeof object.exchange === 'number' ? object.exchange : null,
      speaker: object.speaker,
      text: object.text,
      reasoning: typeof object.reasoning === 'string' ? object.reasoning : '',
    }]
  })
}

function actionLabel(actionID: string, labels: SpeakerLabels): string {
  const privateTarget = actionID.match(/^PRIVATE_CHAT_(J\d{2})$/)?.[1]
  if (privateTarget) {
    return `与 ${speakerName(labels, privateTarget.toLowerCase())} 一对一私聊`
  }
  return ACTION_LABELS[actionID] ?? actionID
}

function ActionDecision({
  event,
  labels,
  showReasoning,
}: {
  event: ScriptEvent
  labels: SpeakerLabels
  showReasoning: boolean
}) {
  const t = useTranslate()

  const player = eventString(event, 'player') ?? ''
  const actionID = eventString(event, 'actionId') ?? '—'
  const window = eventString(event, 'window')
  const round = eventNumber(event, 'round')
  const reasoning = eventString(event, 'reasoning') ?? ''
  const windowLabel = window === 'before-speech'
    ? '发言前'
    : window === 'mid-round'
    ? '轮次中场'
    : '行动窗口'
  return (
    <div
      {...tm('FA.jury-action-decision')}
      className='rounded-lg border border-dashed border-(--border) bg-white/2 px-4 py-3'
    >
      <p className='text-[11px] font-semibold tracking-[0.1em] text-(--foreground-muted)'>
        {t('真人幕后 · 行动选择')}
      </p>
      <p className='mt-1 text-sm text-(--foreground)'>
        {t(speakerName(labels, player))}
        {t(round == null ? '' : ` · 第 ${round} 轮`)} · {t(windowLabel)}
      </p>
      <p className='mt-1 text-sm font-semibold text-(--foreground-subtle)'>
        {t(actionLabel(actionID, labels))}
      </p>
      {showReasoning ? <ReasoningFold text={reasoning} /> : null}
    </div>
  )
}

function SpeakerDraw({
  event,
  labels,
}: {
  event: ScriptEvent
  labels: SpeakerLabels
}) {
  const t = useTranslate()

  const round = eventNumber(event, 'round')
  const speakers = eventStringArray(event, 'speakers') ?? []
  return (
    <div
      {...tm('FA.jury-speaker-draw')}
      className='rounded-lg border border-dashed border-(--border) bg-white/2 px-4 py-3'
    >
      <p className='text-[11px] font-semibold tracking-[0.1em] text-(--foreground-muted)'>
        {t(round == null ? '陪审员发言抽签' : `第 ${round} 轮陪审员发言抽签`)}
      </p>
      {speakers.length > 0
        ? (
          <div className='mt-2 flex flex-wrap items-center gap-2 text-sm text-(--foreground)'>
            {speakers.map((speaker, index) => (
              <span key={speaker} className='inline-flex items-center gap-2'>
                {index > 0
                  ? <span className='text-(--foreground-muted)'>→</span>
                  : null}
                <span className='rounded-md bg-white/6 px-2.5 py-1'>
                  {index + 1}. {t(speakerName(labels, speaker))}
                </span>
              </span>
            ))}
          </div>
        )
        : (
          <p className='mt-1 text-sm text-(--foreground-muted)'>
            {t('暂无抽签结果')}
          </p>
        )}
    </div>
  )
}

function SecretPollOpened({
  event,
  labels,
}: {
  event: ScriptEvent
  labels: SpeakerLabels
}) {
  const t = useTranslate()

  const mover = eventString(event, 'mover') ?? ''
  const round = eventNumber(event, 'round')
  return (
    <div
      {...tm('FA.jury-secret-poll-opened')}
      className='rounded-lg border border-(--border) bg-[rgba(96,165,250,0.06)] px-4 py-3'
    >
      <p className='text-[11px] font-semibold tracking-[0.1em] text-(--info)'>
        {t('秘密意向投票')}
      </p>
      <p className='mt-1 text-sm text-(--foreground)'>
        {t(speakerName(labels, mover))}
        {t(round == null ? '发起投票' : `在第 ${round} 轮发起投票`)}
      </p>
      <p className='mt-1 text-xs text-(--foreground-muted)'>
        {t('投票发生向全场公开；个人票型对其他场内 Agent 保密。')}
      </p>
    </div>
  )
}

function SecretPollResult({
  event,
  labels,
  showReasoning,
  previousSecretPoll,
}: {
  previousSecretPoll?: ScriptEvent
  event: ScriptEvent
  labels: SpeakerLabels
  showReasoning: boolean
}) {
  const t = useTranslate()

  const ballots = ballotsOf(event, 'ballots')
  const guilty = eventNumber(event, 'guiltyVotes')
  const notGuilty = eventNumber(event, 'notGuiltyVotes')
  const round = eventNumber(event, 'round')
  return (
    <div
      {...tm('FA.jury-secret-poll-result')}
      className='rounded-xl border border-(--border) bg-[rgba(96,165,250,0.06)] px-4 py-4'
    >
      <p className='text-[11px] font-semibold tracking-[0.1em] text-(--info)'>
        {t('真人幕后 · 秘密意向投票结果')}
      </p>
      <div className='mt-1 flex flex-wrap items-baseline justify-between gap-2'>
        <p className='text-lg font-black text-(--foreground)'>
          {t('有罪 {0} · 无罪 {1}', guilty ?? '—', notGuilty ?? '—')}
        </p>
        <p className='text-xs text-(--foreground-muted)'>
          {t('{0}不约束最终判决', t(round == null ? '' : `第 ${round} 轮 · `))}
        </p>
      </div>
      <BallotDetails secret>
        <BallotGrid
          showPortraits
          ballots={ballots}
          previousBallots={previousSecretPoll
            ? ballotsOf(previousSecretPoll, 'ballots')
            : []}
          labels={labels}
          kind='verdict'
          showReasoning={showReasoning}
        />
      </BallotDetails>
    </div>
  )
}

function PrivateChat({
  event,
  labels,
  showReasoning,
}: {
  event: ScriptEvent
  labels: SpeakerLabels
  showReasoning: boolean
}) {
  const t = useTranslate()

  const mover = eventString(event, 'mover') ?? ''
  const target = eventString(event, 'target') ?? ''
  const round = eventNumber(event, 'round')
  const messages = messagesOf(event)
  return (
    <div
      {...tm('FA.jury-private-chat')}
      className='rounded-xl border border-[rgba(168,85,247,0.32)] bg-[rgba(168,85,247,0.05)] px-4 py-4'
    >
      <p className='text-[11px] font-semibold tracking-[0.1em] text-(--info)'>
        {t('真人幕后 · 一对一私聊')}
      </p>
      <p className='mt-1 text-sm text-(--foreground)'>
        {t(
          '{0} 与 {1}{2}',
          t(speakerName(labels, mover)),
          t(speakerName(labels, target)),
          t(round == null ? '' : ` · 第 ${round} 轮`),
        )}
      </p>
      <p className='mt-1 text-xs text-(--foreground-muted)'>
        {t('场内其他 Agent 不知道这次私聊发生，也不知道对象或内容。')}
      </p>
      {messages.length > 0
        ? (
          <div className='mt-3 space-y-2'>
            {messages.map((message, index) => {
              const fromMover = message.speaker === mover
              return (
                <OutputBoundary
                  key={index}
                  outputRef={message.outputRef}
                  labels={labels}
                  speaker={message.speaker}
                >
                  <div
                    key={`${
                      message.exchange ?? 'message'
                    }-${message.speaker}-${index}`}
                    className={`flex ${
                      fromMover ? 'justify-start' : 'justify-end'
                    }`}
                  >
                    <div
                      {...tm('FA.jury-private-message')}
                      className='portrait-speech max-w-[92%] rounded-lg bg-black/15 px-3 py-2 sm:max-w-[82%]'
                    >
                      <p className='portrait-speaker mb-2 flex items-center gap-2 text-[11px] font-semibold text-(--foreground-subtle)'>
                        <RolePortrait
                          labels={labels}
                          speaker={message.speaker}
                        />
                        <span>
                          {t(speakerName(labels, message.speaker))}
                          {t(
                            message.exchange == null
                              ? ''
                              : ` · 第 ${message.exchange} 轮私聊`,
                          )}
                        </span>
                        <span data-private-speech-number={index + 1}>
                          {t('私聊 #{0}', index + 1)}
                        </span>
                      </p>
                      <OutputBody>
                        <p className='mt-1 whitespace-pre-wrap text-sm text-(--foreground)'>
                          <OutputText text={message.text} />
                        </p>
                      </OutputBody>
                      {showReasoning
                        ? <ReasoningFold text={message.reasoning} />
                        : null}
                    </div>
                  </div>
                </OutputBoundary>
              )
            })}
          </div>
        )
        : (
          <p className='mt-3 text-sm text-(--foreground-muted)'>
            {t('暂无私聊记录')}
          </p>
        )}
    </div>
  )
}

function EvidenceReview({
  event,
  labels,
}: {
  event: ScriptEvent
  labels: SpeakerLabels
}) {
  const t = useTranslate()

  const mover = eventString(event, 'mover') ?? ''
  const evidence = eventString(event, 'evidenceId') ?? '—'
  const title = eventString(event, 'title') ?? ''
  const text = eventString(event, 'text') ?? ''
  const round = eventNumber(event, 'round')
  return (
    <div
      {...tm('FA.jury-evidence-review')}
      className='rounded-lg border border-[rgba(251,191,36,0.35)] bg-[rgba(251,191,36,0.05)] px-4 py-3'
    >
      <p className='text-[11px] font-semibold tracking-[0.1em] text-(--warning)'>
        {t('公开证据复核 · {0}', t(evidence))}
      </p>
      {title
        ? (
          <p className='mt-1 text-sm font-semibold text-(--foreground)'>
            {t(title)}
          </p>
        )
        : null}
      <p className='mt-1 text-xs text-(--foreground-muted)'>
        {t(
          '由 {0} 请求{1} · 固定证据卡，不是新发现',
          t(speakerName(labels, mover)),
          t(round == null ? '' : ` · 第 ${round} 轮`),
        )}
      </p>
      {text
        ? (
          <p className='mt-2 whitespace-pre-wrap text-sm leading-6 text-(--foreground-subtle)'>
            {t(text)}
          </p>
        )
        : null}
    </div>
  )
}

function MotionOpened({
  event,
  labels,
}: {
  event: ScriptEvent
  labels: SpeakerLabels
}) {
  const t = useTranslate()

  const mover = eventString(event, 'mover') ?? ''
  const threshold = eventNumber(event, 'threshold')
  const round = eventNumber(event, 'round')
  return (
    <div
      {...tm('FA.jury-motion-opened')}
      className='rounded-lg border border-(--border) bg-white/2 px-4 py-3'
    >
      <p className='text-[11px] font-semibold tracking-[0.1em] text-(--foreground-muted)'>
        {t('提前终局动议')}
      </p>
      <p className='mt-1 text-sm text-(--foreground)'>
        {t('{0} 请求立即进入最终判决', t(speakerName(labels, mover)))}
      </p>
      <p className='mt-1 text-xs text-(--foreground-muted)'>
        {t(
          '{0}十一人记名程序票 · {1}/11 通过',
          t(round == null ? '' : `第 ${round} 轮 · `),
          threshold ?? 6,
        )}
      </p>
    </div>
  )
}

function MotionVotes({
  event,
  labels,
  showReasoning,
}: {
  event: ScriptEvent
  labels: SpeakerLabels
  showReasoning: boolean
}) {
  const t = useTranslate()

  return (
    <div
      {...tm('FA.jury-motion-votes')}
      className='rounded-lg border border-(--border-soft) bg-white/2 px-4 py-3'
    >
      <p className='text-[11px] font-semibold tracking-[0.1em] text-(--foreground-muted)'>
        {t('提前终局 · 十一人记名程序票')}
      </p>
      <BallotGrid
        ballots={ballotsOf(event, 'votes')}
        labels={labels}
        kind='procedure'
        showReasoning={showReasoning}
      />
    </div>
  )
}

function MotionResult({ event }: { event: ScriptEvent }) {
  const t = useTranslate()

  const passed = eventBoolean(event, 'passed') === true
  const endNow = eventNumber(event, 'endNowVotes')
  const threshold = eventNumber(event, 'threshold')
  return (
    <div
      {...tm('FA.jury-motion-result')}
      className={`rounded-lg border px-4 py-3 ${
        passed
          ? 'border-[rgba(52,211,153,0.4)] bg-[rgba(52,211,153,0.08)]'
          : 'border-(--border-soft) bg-white/2'
      }`}
    >
      <p className='text-sm font-semibold text-(--foreground)'>
        {t(
          '动议{0}',
          t(passed ? '通过，立即进入最终判决' : '未通过，审议继续'),
        )}
      </p>
      <p className='mt-1 text-xs text-(--foreground-muted)'>
        {t('END_NOW {0} 票 · 门槛 {1}/11', endNow ?? '—', threshold ?? 6)}
      </p>
    </div>
  )
}

function BallotDetails({ children, secret = false }: {
  children: ReactNode
  secret?: boolean
}) {
  const t = useTranslate()

  return (
    <details className='group -mb-2 mt-3 border-t border-(--border-soft) open:mb-0'>
      <summary className='min-h-9 cursor-pointer rounded-sm py-2.5 text-xs font-semibold text-(--foreground-subtle) focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-(--info)'>
        <span className='group-open:hidden'>{t('展开详细票型')}</span>
        <span className='hidden group-open:inline'>{t('收起详细票型')}</span>
        {t(secret ? ' · 仅观众可见' : '')}
      </summary>
      {secret && (
        <p className='mt-2 text-xs text-(--foreground-subtle)'>
          {t(
            '个人票型对其他场内 Agent 保密；箭头左侧为上次秘密意向投票，右侧徽标为当前票型。',
          )}
        </p>
      )}
      {children}
    </details>
  )
}

function BallotGrid({
  ballots,
  previousBallots = [],
  labels,
  kind,
  showReasoning,
  showPortraits = false,
}: {
  previousBallots?: Ballot[]
  ballots: Ballot[]
  labels: SpeakerLabels
  kind: 'procedure' | 'verdict'
  showReasoning: boolean
  showPortraits?: boolean
}) {
  const t = useTranslate()

  if (ballots.length === 0) {
    return (
      <p className='mt-2 text-sm text-(--foreground-muted)'>
        {t('暂无票型详情')}
      </p>
    )
  }
  return (
    <div className='mt-3 grid gap-2 sm:grid-cols-2'>
      {ballots.map((ballot) => {
        const previous = previousBallots.find((item) =>
          item.juror === ballot.juror
        )?.vote
        const changed = kind === 'verdict' && previous !== ballot.vote &&
          (previous === 'GUILTY' || previous === 'NOT_GUILTY') &&
          (ballot.vote === 'GUILTY' || ballot.vote === 'NOT_GUILTY')
        const guilty = ballot.vote === 'GUILTY'
        const endNow = ballot.vote === 'END_NOW'
        const voteLabel = kind === 'verdict'
          ? ballot.vote === 'GUILTY'
            ? '有罪'
            : ballot.vote === 'NOT_GUILTY'
            ? '无罪'
            : '票型未知'
          : ballot.vote === 'END_NOW'
          ? '结束审议'
          : ballot.vote === 'CONTINUE'
          ? '继续审议'
          : '票型未知'
        return (
          <OutputBoundary
            key={ballot.juror}
            outputRef={ballot.outputRef}
            labels={labels}
            speaker={ballot.juror}
          >
            <div
              {...tm('FA.jury-ballot')}
              key={ballot.juror}
              className='rounded-md bg-black/10 px-3 py-2'
            >
              <div className='flex flex-wrap items-center justify-between gap-2'>
                <p className='flex items-center gap-2 text-xs font-semibold text-(--foreground)'>
                  {showPortraits && (
                    <RolePortrait
                      labels={labels}
                      speaker={ballot.juror}
                      size='sm'
                    />
                  )}
                  {t(speakerName(labels, ballot.juror))}
                </p>
                <div className='flex shrink-0 items-center gap-1.5'>
                  {changed && (
                    <>
                      <Badge
                        aria-label={t(
                          '上次票型：{0}',
                          t(previous === 'GUILTY' ? '有罪' : '无罪'),
                        )}
                        tone={previous === 'GUILTY' ? 'accent' : 'info'}
                        className='bg-transparent px-2 py-0.5 font-normal ring-1 ring-inset ring-(--border)'
                      >
                        {t(previous === 'GUILTY' ? '有罪' : '无罪')}
                      </Badge>
                      <ArrowRight
                        aria-hidden='true'
                        size={12}
                        strokeWidth={1.5}
                        className='text-(--foreground-subtle)'
                      />
                    </>
                  )}
                  <Badge
                    aria-label={t(
                      kind === 'verdict' ? `当前票型：${voteLabel}` : undefined,
                    )}
                    tone={guilty || endNow ? 'accent' : 'info'}
                    className={`px-2 py-0.5 ${
                      kind === 'procedure' ? 'text-[10px]' : ''
                    }`}
                  >
                    <OutputText text={voteLabel} source={ballot.vote} />
                  </Badge>
                </div>
              </div>
              {ballot.keyEvidence.length > 0
                ? (
                  <p className='mt-1 font-mono text-[10px] text-(--foreground-muted)'>
                    {t(ballot.keyEvidence.join(' + '))}
                  </p>
                )
                : null}
              <OutputBody>
                {ballot.reason
                  ? (
                    <p className='mt-1 whitespace-pre-wrap text-xs text-(--foreground-subtle)'>
                      <OutputText text={ballot.reason} />
                    </p>
                  )
                  : null}
              </OutputBody>
              {showReasoning ? <ReasoningFold text={ballot.reasoning} /> : null}
            </div>
          </OutputBoundary>
        )
      })}
    </div>
  )
}

function FinalVoteReveal({
  event,
  labels,
  showReasoning,
}: {
  event: ScriptEvent
  labels: SpeakerLabels
  showReasoning: boolean
}) {
  const t = useTranslate()

  const guilty = eventNumber(event, 'guiltyVotes')
  const notGuilty = eventNumber(event, 'notGuiltyVotes')
  const threshold = eventNumber(event, 'threshold')
  const endReason = eventString(event, 'endReason')
  const endLabel = endReason === 'early-motion'
    ? '提前终局'
    : endReason === 'five-rounds'
    ? '五轮审议结束'
    : '审议结束'
  return (
    <div
      {...tm('FA.jury-final-vote-reveal')}
      className='verdict-outcome-accent rounded-xl border border-(--border) bg-[rgba(224,74,47,0.05)] px-4 py-4'
    >
      <div className='flex flex-wrap items-end justify-between gap-2'>
        <div>
          <p className='text-base font-semibold tracking-[0.1em] text-(--accent)'>
            {t('十一人最终判决')}
          </p>
          <p className='mt-1 text-lg font-black text-(--foreground)'>
            {t('有罪 {0} · 无罪 {1}', guilty ?? '—', notGuilty ?? '—')}
          </p>
        </div>
        <p className='text-xs text-(--foreground-muted)'>
          {t('{0} 票形成裁决 · {1}', threshold ?? 6, t(endLabel))}
        </p>
      </div>
      <BallotDetails>
        <BallotGrid
          showPortraits
          ballots={ballotsOf(event, 'votes')}
          labels={labels}
          kind='verdict'
          showReasoning={showReasoning}
        />
      </BallotDetails>
    </div>
  )
}

function MatchResult({
  event,
  labels,
}: {
  event: ScriptEvent
  labels: SpeakerLabels
}) {
  const t = useTranslate()

  const winner = eventString(event, 'winner') ?? ''
  const guilty = eventNumber(event, 'guiltyVotes')
  const notGuilty = eventNumber(event, 'notGuiltyVotes')
  return (
    <div
      {...tm('FA.jury-match-result')}
      className='rounded-xl border border-(--border) bg-white/2 px-4 py-4 text-center'
    >
      <p className='text-[11px] font-semibold tracking-[0.1em] text-(--foreground-muted)'>
        {t('对局结果')}
      </p>
      <p className='mt-1 text-lg font-black text-(--foreground)'>
        {t(winner ? `${speakerName(labels, winner)}获胜` : '胜方待定')}
      </p>
      <p className='mt-1 text-sm text-(--foreground-subtle)'>
        {t('有罪 {0} : {1} 无罪', guilty ?? '—', notGuilty ?? '—')}
      </p>
    </div>
  )
}

export function renderJuryEvent(
  event: ScriptEvent,
  labels: SpeakerLabels,
  showReasoning: boolean,
  previousSecretPoll?: ScriptEvent,
  speechNumber?: number,
) {
  switch (eventType(event)) {
    case 'jury_speech':
      return (
        <JurySpeech
          speechNumber={speechNumber}
          event={event}
          labels={labels}
          showReasoning={showReasoning}
        />
      )
    case 'observer_action_decision':
      return (
        <ActionDecision
          event={event}
          labels={labels}
          showReasoning={showReasoning}
        />
      )
    case 'npc_speaker_draw':
      return <SpeakerDraw event={event} labels={labels} />
    case 'secret_poll_opened':
      return <SecretPollOpened event={event} labels={labels} />
    case 'observer_secret_poll':
      return (
        <SecretPollResult
          previousSecretPoll={previousSecretPoll}
          event={event}
          labels={labels}
          showReasoning={showReasoning}
        />
      )
    case 'observer_private_chat':
      return (
        <PrivateChat
          event={event}
          labels={labels}
          showReasoning={showReasoning}
        />
      )
    case 'evidence_review':
      return <EvidenceReview event={event} labels={labels} />
    case 'early_motion_opened':
      return <MotionOpened event={event} labels={labels} />
    case 'early_motion_votes':
      return (
        <MotionVotes
          event={event}
          labels={labels}
          showReasoning={showReasoning}
        />
      )
    case 'early_motion_result':
      return <MotionResult event={event} />
    case 'final_vote_reveal':
      return (
        <FinalVoteReveal
          event={event}
          labels={labels}
          showReasoning={showReasoning}
        />
      )
    case 'score':
      return <MatchResult event={event} labels={labels} />
    default:
      return null
  }
}
