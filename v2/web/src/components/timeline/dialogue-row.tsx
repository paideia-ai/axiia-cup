import { useTranslate } from '../../i18n/language'
import {
  OutputBody,
  OutputBoundary,
  OutputText,
  useEmotionBuffering,
} from '../emotion-playback'
import type { LiveBubble } from '../../api/sse'
import type { TurnDTO } from '../../api/types'
import { stripStreamingActTags } from '../../lib/act-markup'
import { Card, CardContent } from '../ui/card'
import type { SpeakerLabels } from './labels'
import { speakerAccent, speakerName, speakerSide } from './labels'
import { ReasoningFold } from './reasoning-fold'
import { RolePortrait } from '../role-portrait'
import { tm } from '../../testmode/mark'

function Speaker({
  speaker,
  labels,
  speechNumber,
  live,
}: {
  speaker: string
  labels: SpeakerLabels
  speechNumber?: number
  live: boolean
}) {
  const t = useTranslate()

  const isSide = speakerSide(labels, speaker) != null
  const isDiaochan = labels.module?.slotID === 'fengyiting-real' &&
    speaker === 'diaochan'
  return (
    <div
      {...tm('FA.speaker-line')}
      className='portrait-speaker portrait-dialogue-speaker mb-2 flex flex-wrap items-center gap-2 text-xs text-(--foreground-muted)'
    >
      <RolePortrait labels={labels} speaker={speaker} generating={live} />
      <span className='font-semibold text-(--foreground-subtle)'>
        {t(speakerName(labels, speaker))}
      </span>
      {isSide || isDiaochan ? null : (
        <span
          {...tm('FA.narrator-badge')}
          className='rounded-full bg-[rgba(251,191,36,0.14)] px-2 py-0.5 text-[10px] font-semibold text-(--warning)'
        >
          {t('旁白角色')}
        </span>
      )}
      {speechNumber != null && (
        <span data-speech-number={speechNumber}>#{speechNumber}</span>
      )}
      {live
        ? (
          <span
            {...tm('FA.live-indicator')}
            className='inline-flex items-center gap-1 text-(--accent)'
          >
            <span className='h-1.5 w-1.5 animate-pulse rounded-full bg-(--accent)' />
            {t('正在发言')}
          </span>
        )
        : null}
    </div>
  )
}

// `showReasoning` is the 调试模式 gate (#22): off, the model's 内心 trace does not
// render at all — dialogue itself is never gated.
export function DialogueRow({
  turn,
  labels,
  showReasoning,
  speechNumber,
}: {
  turn: TurnDTO
  labels: SpeakerLabels
  showReasoning: boolean
  speechNumber?: number
}) {
  return (
    <OutputBoundary
      outputRef={turn.outputRef}
      labels={labels}
      speaker={turn.speaker}
    >
      <Card
        {...tm('FA.dialogue-row')}
        data-dialogue-seq={turn.seq}
        className={`border-l-2 ${speakerAccent(labels, turn.speaker)}`}
      >
        <CardContent className='portrait-speech space-y-1 py-4'>
          <Speaker
            speaker={turn.speaker}
            labels={labels}
            speechNumber={speechNumber}
            live={false}
          />
          <OutputBody>
            <p
              {...tm('FA.dialogue-text')}
              className='whitespace-pre-wrap text-sm text-(--foreground)'
            >
              <OutputText text={turn.finalText} />
            </p>
          </OutputBody>
          {showReasoning && turn.reasoning
            ? <ReasoningFold text={turn.reasoning} />
            : null}
        </CardContent>
      </Card>
    </OutputBoundary>
  )
}

// The in-flight twin of a dialogue row: the same shape, fed by chunk deltas, and
// replaced by the committed row the moment `turnCompleted` lands. The reasoning
// arrives before the speech does, so an empty body is a normal early state.
//
// 一个 act 生成的 text 流里带结构化标签（#22），committed 行由 transcript.ts 剥
// 干净，流式这一段只能自己剥。除非服务端明说这是 `say`，否则一律按形状剥——
// 老服务端不送 call，宁可暂时多剥（落定即恢复），也不让原始标签闪给玩家。
export function LiveDialogueRow({
  bubble,
  labels,
  showReasoning,
  speechNumber,
}: {
  bubble: LiveBubble
  labels: SpeakerLabels
  showReasoning: boolean
  speechNumber?: number
}) {
  const t = useTranslate()

  const buffering = useEmotionBuffering()
  const text = buffering
    ? ''
    : bubble.call === 'say'
    ? bubble.text
    : stripStreamingActTags(bubble.text)
  return (
    <Card
      {...tm('FA.live-dialogue-row')}
      className={`border-l-2 ${
        speakerAccent(labels, bubble.speaker)
      } border-dashed bg-white/1`}
    >
      <CardContent className='portrait-speech space-y-1 py-4'>
        <Speaker
          speaker={bubble.speaker}
          labels={labels}
          speechNumber={speechNumber}
          live
        />
        {text
          ? (
            <p className='whitespace-pre-wrap text-sm text-(--foreground)'>
              {text}
              <span className='ml-0.5 inline-block h-3.5 w-[2px] translate-y-0.5 animate-pulse bg-(--accent)' />
            </p>
          )
          : (
            <p
              {...tm('FA.live-placeholder')}
              className='text-sm text-(--foreground-muted)'
            >
              {t(bubble.reasoning ? '正在斟酌措辞…' : '正在思考…')}
            </p>
          )}
        {showReasoning
          ? <ReasoningFold text={bubble.reasoning} streaming />
          : null}
      </CardContent>
    </Card>
  )
}
