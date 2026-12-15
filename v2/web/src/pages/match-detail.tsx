import { useLocale, useTranslate } from '../i18n/language'
import { buildSpeechNumbers, speechNumberBefore } from '../lib/speech-numbering'
import {
  EmotionPlaybackProvider,
  usePlaybackCutoff,
  usePlaybackPending,
  usePresentedMatch,
} from '../components/emotion-playback'
import { JudgeDialogue } from '../components/judge-transcript/judge-dialogue'
import { TabbedJudgeTranscript } from '../components/judge-transcript/tabbed-judge-transcript'
import { scriptEvent } from '../lib/event'
import { canConsolidateEnding } from '../lib/match-ending'
import { MatchEnding } from '../components/match-ending'
import {
  participantIdentityPath,
  participantName,
} from '../lib/participant-identity'
import { TranscriptTabs } from '../components/transcript-tabs'
import { sliceTranscriptGroup, transcriptTabPlan } from '../lib/transcript-tabs'
import { invalidateNavigation } from '../lib/navigation-cache'
import { MatchResultSummary } from '../components/match-result-summary'
import { InquiryStage } from '../components/inquiry-cards'
import { inquiryAnswers } from '../lib/inquiry'
import { PageLoading } from '../components/page-loading'
import { matchQuery } from '../lib/navigation-queries'
import { Check, Copy } from 'lucide-react'
import type { ReactNode } from 'react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'

import { matches } from '../api/client'
import { useMatchStream } from '../api/sse'
import type {
  MatchParticipantDTO,
  MatchParticipantsDTO,
  MatchSummary,
  Side,
  VerdictDTO,
} from '../api/types'
import { JudgeTrendChart } from '../components/judge-trend'
import { RewardClaimCard } from '../components/rewards'
import { ReplayControls, useReplay } from '../components/replay-controls'
import type { SpeakerLabels } from '../components/timeline/labels'
import {
  sideName,
  speakerLabels,
  speakerName,
} from '../components/timeline/labels'
import { OsBeatCard } from '../components/timeline/os-beat-card'
import { ReasoningFold } from '../components/timeline/reasoning-fold'
import { TranscriptStage } from '../components/timeline/stage'
import { Badge } from '../components/ui/badge'
import { SideEntryAction } from '../components/create-agent-action'
import { ButtonLink } from '../components/ui/button'
import { Card, CardContent } from '../components/ui/card'
import { VerdictCard } from '../components/verdict-card'
import { useOptionalAuth } from '../context/auth'
import { cn } from '../lib/cn'
import { previousSecretPolls } from '../lib/jury-polls'
import { outcomeCopy } from '../lib/outcome'
import { buildReplaySteps, replayBeats, replayReveal } from '../lib/replay'
import type { LedgerItem, ScoreBreakdown } from '../lib/scoring-reasoning'
import {
  deriveScoreBreakdown,
  formatDelta,
  formatScoringReasoning,
  ledgerFromScore,
  parseLedger,
} from '../lib/scoring-reasoning'
import { usePinToBottom } from '../lib/scroll'
import {
  absorbedActSeqs,
  buildFinishedReportSections,
  groupTranscript,
  isInquiryChannel,
  mergeJudgeAsideStage,
  placeVerdicts,
  revealedReportSections,
} from '../lib/transcript'
import { usePageQuery } from '../lib/use-page-query'
import { useMatchView } from '../lib/use-match-view'
import { track } from '../lib/analytics'
import { isOsBeatVerdict, isTerminalVerdict } from '../lib/verdict'
import { tm } from '../testmode/mark'

function useMatchDetailQuery() {
  const { matchId = '' } = useParams()
  return usePageQuery({
    ...matchQuery(Number(matchId)),
    refetchOnMount: 'always',
  })
}
export function MatchDetailPage() {
  const query = useMatchDetailQuery()
  const { matchId } = useParams()
  return (
    <EmotionPlaybackProvider
      key={matchId}
      data={query.data}
      fresh={query.hasFreshData}
    >
      <MatchDetailContent query={query} />
    </EmotionPlaybackProvider>
  )
}
function MatchDetailContent(
  { query }: { query: ReturnType<typeof useMatchDetailQuery> },
) {
  const t = useTranslate()
  const locale = useLocale()

  const { matchId = '' } = useParams()
  const matchID = Number(matchId)
  const location = useLocation()
  // auth 在这里只是增强（首战完局翻新 firstBattleDone）：Provider 之外
  // （stories）拿到 null，静默跳过。
  const optionalAuth = useOptionalAuth()
  const refreshAuth = optionalAuth?.refresh ?? null
  // 首战流程显式传递标记；「继续首战」使用 URL，让新标签也保留引导。
  // 这里只决定展示，不影响服务端首战资格、积分或派发。
  const expressArrival =
    (location.state as { express?: boolean } | null)?.express === true ||
    new URLSearchParams(location.search).get('express') === '1'
  const { error, loading, reload } = query
  const data = usePresentedMatch(query.data)
  const playbackCutoff = usePlaybackCutoff(query.data)
  const playbackPending = usePlaybackPending()
  useMatchView(matchID, data?.summary, !loading && !error)
  // Keep the compact trend after the transcript in live and finished views.
  const [mobileTrendTarget, setMobileTrendTarget] = useState<
    HTMLDivElement | null
  >(null)
  // 调试模式 (#22)：model reasoning traces (内心 folds, live thinking deltas) are
  // hidden until switched on. A UI mask only in this stage — the stream still
  // carries the deltas; the renderer just never mounts them. Dialogue, events,
  // verdicts and the 心声 cards are never gated.
  const [debug, setDebug] = useState(false)
  const [debugNotice, setDebugNotice] = useState(false)
  useEffect(() => {
    if (!debugNotice) return
    const timer = setTimeout(() => setDebugNotice(false), 3000)
    return () => clearTimeout(timer)
  }, [debugNotice])

  const isTrolley = data?.summary.scenarioID === 'trolley-problem'
  const isCourtOrCouncil = data?.summary.scenarioID === 'shangyang-court' ||
    data?.summary.scenarioID === 'honnoji-decision'
  const hasNumberedStages = isCourtOrCouncil &&
    data?.stages.some((stage) => /^第[一二三]阶段·/.test(stage.title))
  const live = query.data != null && !query.data.summary.finished
  const backendStream = useMatchStream(
    matchID,
    live,
    Math.max(-1, ...(query.data?.turns.map((turn) => turn.seq) ?? [])),
  )

  const stream = {
    ...backendStream,
    bubbles: backendStream.bubbles.filter((bubble) =>
      bubble.seq <= playbackCutoff
    ),
  }

  const speakers = [
    ...(data?.turns.map((turn) => turn.speaker) ?? []),
    ...stream.bubbles.map((bubble) => bubble.speaker),
  ]
  const labels: SpeakerLabels = speakerLabels(
    data?.summary.scenarioID,
    data?.speakerLabels ?? {},
    speakers,
    data?.summary.participants,
  )
  // A role-cast match names its lanes after the roles, so which role stood for
  // which side is read back off the transcript rather than off the labels.
  const sideA = sideName(labels, 'a', speakers)
  const sideB = sideName(labels, 'b', speakers)

  // 约战 ①/② 互链（#66，mock V21）：契约只带本场的 challengeID/leg，没有
  // siblingMatchID——另一条腿从 matches.list() 里按同 challengeID 找（两条腿
  // 我都是参战方，列表必含）。找不到/接口失败 → 只显徽章不给链接。
  const challengeID = data?.summary.challengeID ?? null
  // F7：保存整个兄弟 MatchSummary 而不只是 id——互链旁直接标注另一场结果。
  const [sibling, setSibling] = useState<MatchSummary | null>(null)
  useEffect(() => {
    setSibling(null)
    if (challengeID == null) return
    let liveLookup = true
    void matches
      .list()
      .then((response) => {
        if (!liveLookup) return
        setSibling(
          response.matches.find(
            (match) =>
              match.challengeID === challengeID && match.id !== matchID,
          ) ?? null,
        )
      })
      .catch(() => {})
    return () => {
      liveLookup = false
    }
  }, [challengeID, matchID])

  useEffect(() => {
    if (stream.done) {
      invalidateNavigation('/matches/completed')
      reload()
    }
  }, [stream.done, reload])

  // Chunks carry the content of the turn in flight; the committed row still comes
  // from a refetch, but only at a landmark (turn/verdict), never per token.
  const landmark = stream.landmark == null
    ? null
    : JSON.stringify(stream.landmark)
  useEffect(() => {
    if (landmark != null) reload()
  }, [landmark, reload])

  // 完局战报 (#69): a finished, scored match starts with a spoiler summary,
  // then keeps every transcript stage and verdict in script order. Results and
  // settlement require scoring; court/council transcripts share their sidebar
  // with queued, live, and finished-but-unscored matches.
  const finished = !playbackPending && data != null && data.summary.finished &&
    data.summary.scored

  // 首战完局把 me.firstBattleDone 翻真（服务端推导）：就地刷新 auth 上下文，
  // 让 /express 的让路逻辑立刻生效。失败无害——下次全量刷新自然对齐。
  useEffect(() => {
    if (expressArrival && finished) void refreshAuth?.().catch(() => {})
  }, [expressArrival, finished, refreshAuth])

  // Funnel end: the scored result is on screen (after any replay finishes).
  const resultViewed = useRef<number | null>(null)
  const summary = finished ? data.summary : null
  useEffect(() => {
    if (summary == null || resultViewed.current === summary.id) return
    resultViewed.current = summary.id
    track('match_result_viewed', {
      match_id: summary.id,
      scenario_id: summary.scenarioID,
      match_kind: summary.kind,
      ...(summary.initiatorIsMe == null
        ? {}
        : { initiated_by_me: summary.initiatorIsMe }),
    })
  }, [summary])

  // 回放（#24/A7）：纯前端重演。问询腿在回放里整段隐藏（终局剧透），所以
  // 它的行不进入步骤序列——各场景的问询都在对话之后，前缀行数不受影响，
  // 节拍的 afterSeq 锚点照常成立。
  const inquiryChannels = useMemo(() => {
    const set = new Set<string>()
    if (data == null) return set
    for (const stage of data.stages) {
      for (const channel of stage.channels) {
        if (stage.title.includes('问询') || isInquiryChannel(channel.id)) {
          set.add(channel.id)
        }
      }
    }
    return set
  }, [data])
  // 整行都是结构化载荷的 act 行不渲染（内容在它自己的裁决卡里，#22）——回放
  // 也不能为它花一拍。这些行的节拍 afterSeq 恰等于该行 seq，flushBeats 仍在它
  // 原本的位置之前触发，节拍次序不变。
  const absorbed = useMemo(
    () => absorbedActSeqs(data?.turns ?? [], data?.verdicts ?? []),
    [data],
  )
  const replaySteps = useMemo(() => {
    if (data == null) return []
    return buildReplaySteps(
      data.turns.filter((turn) =>
        !inquiryChannels.has(turn.channel) && !isInquiryChannel(turn.channel) &&
        !absorbed.has(turn.seq)
      ),
      data.verdicts,
    )
  }, [data, inquiryChannels, absorbed])
  const replay = useReplay(replaySteps)
  const replaying = finished && replay.state.active
  const reveal = replaying
    ? replayReveal(replaySteps, replay.state.cursor)
    : null

  const shownTurns = data == null
    ? []
    : reveal == null
    ? data.turns
    : data.turns.filter((turn) => reveal.seqs.has(turn.seq))
  const previousPolls = previousSecretPolls(shownTurns)
  const groupingStages = data == null
    ? []
    : isCourtOrCouncil
    ? mergeJudgeAsideStage(data.stages)
    : data.stages
  const groupingOptions = {
    preserveVerdictChannels: isCourtOrCouncil
      ? [...inquiryChannels, 'verdict']
      : [],
  }
  const stageGroups = data
    ? groupTranscript(
      shownTurns,
      groupingStages,
      stream.bubbles,
      data.verdicts,
      groupingOptions,
    )
    : []
  // Sections are presentation labels over the ordered groups, not filters. The
  // latter used to hoist every non-inquiry group ahead of inquiry, which made the
  // UI contradict the actual match sequence. Replay leaves the inquiry leg out,
  // so its revealed prefix alone would file the resolution stage under dialogue:
  // sections and the sidebar decision come from the whole match, and the prefix
  // only decides what they show.
  const matchGroups = reveal == null || data == null
    ? stageGroups
    : groupTranscript(
      data.turns,
      groupingStages,
      [],
      data.verdicts,
      groupingOptions,
    )
  const matchSections = buildFinishedReportSections(matchGroups)
  const reportSections = reveal == null
    ? matchSections
    : revealedReportSections(matchGroups, stageGroups)
  const interimSource =
    data?.verdicts.filter((verdict) => !isTerminalVerdict(verdict)) ?? []
  // 回放揭示切片：节拍按其步骤揭示，其余过程裁决按 afterSeq 跟上已揭示行数。
  // 锚在问询行上的裁决（inquiry-a/b 的猜测 act）是终局剧透：问询腿整段不进
  // 回放，它们也一并压下——afterSeq 数的是全部行、reveal.rows 数的是非问询
  // 行，二者错位会让这些卡提前漏出（评审确认项）。
  const inquiryAnchored = (verdict: VerdictDTO) => {
    if (/^inquiry([-_.]|$)/i.test(verdict.key)) return true
    const anchor = verdict.afterSeq > 0
      ? data?.turns[verdict.afterSeq - 1]
      : undefined
    return anchor != null &&
      (inquiryChannels.has(anchor.channel) || isInquiryChannel(anchor.channel))
  }
  const shownInterim = reveal == null ? interimSource : interimSource.filter(
    (verdict) =>
      isOsBeatVerdict(verdict)
        ? reveal.beatKeys.has(verdict.key)
        : verdict.afterSeq <= reveal.rows && !inquiryAnchored(verdict),
  )
  const finalVerdict = data?.verdicts.find(isTerminalVerdict) ?? null
  // The result card above the report is summary-only. In a finished report the
  // full terminal verdict joins the same chronological placement path as every
  // process verdict, so inquiry can never be pushed below it. Replay still hides
  // the terminal verdict as a spoiler; live/unscored shows it after the transcript.
  const shownVerdicts = finished && !replaying && finalVerdict != null
    ? [...shownInterim, finalVerdict]
    : shownInterim
  // Keep unusual/legacy transcripts on their chronological renderer if an OS
  // belongs outside the single debate section; never remove an unplaced note.
  const dialogueSections = matchSections.filter((section) =>
    section.kind === 'dialogue'
  )
  const osPlacement = placeVerdicts(
    matchGroups,
    interimSource.filter(isOsBeatVerdict),
  )
  const sidebarGroups = dialogueSections.length === 1
    ? dialogueSections[0].groupIndexes
    : []
  // Court/council keep the same columns for the whole match — while a note can
  // still arrive, and in the report and replay of a match that has notes. A
  // match that ended without any keeps the single-column transcript.
  const judgeSidebar = isCourtOrCouncil &&
    (live || interimSource.some(isOsBeatVerdict)) &&
    osPlacement.trailing.length === 0 &&
    osPlacement.perGroup.every((notes, index) =>
      notes.length === 0 || sidebarGroups.includes(index)
    )
  const tabbedJudgeSidebar = shownInterim.some(isOsBeatVerdict) && isTrolley &&
    finished && !replaying && osPlacement.trailing.length === 0
  const placed = placeVerdicts(
    stageGroups,
    judgeSidebar
      ? shownVerdicts.filter((verdict) => !isOsBeatVerdict(verdict))
      : shownVerdicts,
  )
  // A private generation (an `act` with no channel, an affordance-only reply) has
  // no timeline row to grow into; it belongs to the status card, not the script.
  const offstage = stream.bubbles.filter((bubble) => bubble.seq < 0)

  const grown = stream.bubbles.reduce(
    (total, bubble) => total + bubble.text.length + bubble.reasoning.length,
    data?.turns.length ?? 0,
  )
  // 回放推进时同样跟底——读者向上滚动即解除，与实况一致。回放由读者亲手开始，
  // 从底部跟起；实况只在读者已经在底部时才跟。
  usePinToBottom(
    live || replaying,
    replaying ? replay.state.cursor : grown,
    replaying,
  )

  if (loading && data == null) {
    return (
      <div className='space-y-6'>
        <PageLoading variant='detail' {...tm('FA.loading')} />
      </div>
    )
  }
  if (!data) {
    return (
      <div className='space-y-6'>
        <div
          {...tm('FA.not-found')}
          className='rounded-xl border border-(--border-soft) bg-white/2 px-6 py-8 text-center text-sm'
        >
          <p className='font-semibold text-(--foreground)'>
            {t(error ?? '对局不存在')}
          </p>
          <p className='mt-2 text-(--foreground-subtle)'>
            {t('该对局可能已被删除或链接无效。')}
          </p>
        </div>
      </div>
    )
  }

  // 一次 act 生成的真实推演轨迹存在它那一行上（turn.reasoning）；行被吸收后
  // 轨迹随卡走，这是 #22② 要暴露的东西——原始标签不是。
  const traceOf = (verdict: VerdictDTO) =>
    data.turns.find(
      (turn) => turn.seq === verdict.afterSeq && turn.kind === 'dialogue',
    )?.reasoning ?? null
  const showTrace = debug && !replaying
  const consolidatedEnding = canConsolidateEnding(data, finalVerdict, labels)

  // 教学锚点（#24 U9）：回放停在倾向变化的节拍上，心声卡就地高亮并给「继续」。
  const renderVerdict = (verdict: VerdictDTO) => {
    if (isTerminalVerdict(verdict)) {
      return (
        <div key={verdict.key} id='match-final-verdict' tabIndex={-1}>
          {consolidatedEnding
            ? (
              <MatchEnding
                match={data}
                verdict={verdict}
                labels={labels}
                trace={traceOf(verdict)}
                showTrace={showTrace}
              />
            )
            : (
              <VerdictCard
                title={t(isTrolley ? '裁判裁决' : undefined)}
                verdict={verdict}
                labels={labels}
                interim={false}
                trace={traceOf(verdict)}
                showTrace={showTrace}
              />
            )}
        </div>
      )
    }
    if (isOsBeatVerdict(verdict)) {
      const anchored = replaying && replay.state.anchorKey === verdict.key
      return (
        <OsBeatCard
          key={verdict.key}
          verdict={verdict}
          labels={labels}
          highlight={anchored}
          onResume={anchored ? replay.togglePlay : undefined}
          trace={traceOf(verdict)}
          showTrace={showTrace}
        />
      )
    }
    return (
      <VerdictCard
        key={verdict.key}
        title={t(
          isCourtOrCouncil && isInquiryChannel(verdict.key)
            ? (() => {
              const speaker = data.turns.find((turn) =>
                turn.seq === verdict.afterSeq && isInquiryChannel(turn.channel)
              )?.speaker
              const side = verdict.key === 'inquiry-a' ? sideA : sideB
              return `问询：${speaker ? speakerName(labels, speaker) : side}`
            })()
            : undefined,
        )}
        verdict={verdict}
        labels={labels}
        interim
        trace={traceOf(verdict)}
        showTrace={showTrace}
      />
    )
  }

  const groupRows = stageGroups.map((group, index) => ({
    group,
    index,
    verdicts: placed.perGroup[index],
  }))
  const dialogueRows = groupRows

  // afterSeq 是「已提交行数」：第 afterSeq 行（turns[afterSeq-1]）之后就是
  // 这条裁决的时间线位置——按行内插，而不是压到整个阶段末尾（#22①）。
  const anchorRowSeq = (verdict: VerdictDTO) => {
    if (verdict.afterSeq <= 0) return null
    const anchor = data.turns[verdict.afterSeq - 1]
    return anchor ? anchor.seq : null
  }

  const speechNumbers = buildSpeechNumbers(
    data.summary.scenarioID,
    data.turns,
    replaying ? [] : stream.bubbles,
  )
  const speechNumberOf = (verdict: VerdictDTO) =>
    speechNumberBefore(speechNumbers, verdict.afterSeq)

  const renderGroupRow = (row: (typeof groupRows)[number], tabbed = false) => {
    const answers = !replaying
      ? inquiryAnswers(row.group, row.verdicts, labels)
      : null
    if (answers) {
      return (
        <InquiryStage
          key={row.group.id}
          answers={answers}
          labels={labels}
          showReasoning={showTrace}
        />
      )
    }
    const bySeq: Record<number, ReactNode[]> = {}
    const atGroupStart: VerdictDTO[] = []
    const atGroupEnd: VerdictDTO[] = []
    const firstCommittedSeq = Math.min(
      ...row.group.channels.flatMap((channel) =>
        channel.items
          .filter((item) => item.kind === 'turn')
          .map((item) => item.seq)
      ),
    )
    for (const verdict of row.verdicts) {
      const ownAnchor = row.group.channels.some((channel) =>
        channel.items.some((item) =>
          item.kind === 'turn' && item.verdictAnchor &&
          item.seq === verdict.afterSeq
        )
      )
      const anchor = ownAnchor ? verdict.afterSeq : anchorRowSeq(verdict)
      const inGroup = anchor != null &&
        row.group.channels.some((channel) =>
          channel.items.some((item) =>
            item.kind !== 'live' && item.seq === anchor
          )
        )
      if (anchor != null && inGroup) {
        ;(bySeq[anchor] ??= []).push(renderVerdict(verdict))
      } else if (anchor != null && anchor < firstCommittedSeq) {
        // The anchor can be a pure act row that groupTranscript absorbed. When
        // the next visible stage begins later, keep its card in that exact gap
        // rather than moving it behind the stage's emitted events.
        atGroupStart.push(verdict)
      } else {
        atGroupEnd.push(verdict)
      }
    }
    return (
      <div key={row.group.id} className='space-y-3'>
        {atGroupStart.map(renderVerdict)}
        <TranscriptStage
          group={isCourtOrCouncil && consolidatedEnding && !replaying
            ? {
              ...row.group,
              channels: row.group.channels.map((channel) => ({
                ...channel,
                items: channel.items.filter((item) => {
                  if (item.kind !== 'turn' || item.turn.kind !== 'event') {
                    return true
                  }
                  const event = scriptEvent(item.turn)
                  // The consolidated final section below the judge output owns
                  // the verdict requests and score ledger; render them once.
                  return event?.type !== 'verdict' && event?.type !== 'score'
                }),
              })),
            }
            : row.group}
          hideStageTitle={tabbed}
          index={row.index}
          total={stageGroups.length}
          labels={labels}
          scenarioID={data.summary.scenarioID}
          // B1 · 08-10：回放是公开教学层，进行中强制隐藏 debug/trace 层。
          showReasoning={debug && !replaying}
          verdictsBySeq={bySeq}
          previousPolls={previousPolls}
          speechNumbers={speechNumbers}
        />
        {atGroupEnd.map(renderVerdict)}
      </div>
    )
  }

  const tabPlan = transcriptTabPlan(
    data.summary.scenarioID,
    data.turns,
    stream.bubbles,
  )
  const reachedTab = tabPlan
    ? Math.max(
      0,
      ...[...shownTurns, ...stream.bubbles].map((turn) =>
        tabPlan.bySeq.get(turn.seq) ?? 0
      ),
    )
    : 0
  const renderTabbedTranscript = () => {
    if (!tabPlan) return null
    const rowsFor = (tab: number | null) =>
      groupRows.map((row) => ({
        ...row,
        group: sliceTranscriptGroup(row.group, tabPlan, tab),
        verdicts: row.verdicts.filter((verdict) => {
          const owner = isTerminalVerdict(verdict)
            ? null
            : tabPlan.bySeq.get(verdict.afterSeq) ?? 0
          return owner === tab
        }),
      })).filter((row) =>
        row.group.channels.length > 0 || row.group.phases.length > 0 ||
        row.verdicts.length > 0
      )
    const finalRows = rowsFor(null)
    const panels = tabPlan.labels.map((_, index) => {
      const rows = rowsFor(index)
      return rows.length > 0
        ? rows.map((row) =>
          renderGroupRow(
            tabbedJudgeSidebar
              ? {
                ...row,
                verdicts: row.verdicts.filter((verdict) =>
                  !isOsBeatVerdict(verdict)
                ),
              }
              : row,
            true,
          )
        )
        : (
          <p key={index} className='text-sm text-(--foreground-muted)'>
            {t('本阶段尚无记录。')}
          </p>
        )
    })
    return (
      <>
        {tabbedJudgeSidebar
          ? (
            <TabbedJudgeTranscript
              key={matchID}
              {...{
                panels,
                mobileTrendTarget,
                tabLabels: tabPlan.labels,
                anchorSeqOf: anchorRowSeq,
                speechNumberOf,
                showTrace,
                traceOf,
                beats,
                labels,
                beatTabs: Object.fromEntries(beats.map((step) => [
                  step.verdict.key,
                  tabPlan.bySeq.get(step.verdict.afterSeq) ?? 0,
                ])),
              }}
            />
          )
          : (
            <TranscriptTabs
              key={`${matchID}:${
                replaying ? 'replay' : live ? 'live' : 'report'
              }`}
              labels={tabPlan.labels}
              reached={reachedTab}
              streaming={live || replaying}
              panels={panels}
            />
          )}
        {finalRows.length > 0 || placed.trailing.length > 0
          ? (
            <section
              className='transcript-final-section space-y-5'
              aria-label={t('整局裁决')}
              id={!finalVerdict && consolidatedEnding
                ? 'match-scoring'
                : undefined}
              tabIndex={-1}
            >
              {finalRows.map((row) => renderGroupRow(row, true))}
              {placed.trailing.length > 0 && (
                <div {...tm('FA.trailing-verdicts')} className='space-y-3'>
                  {placed.trailing.map(renderVerdict)}
                </div>
              )}
            </section>
          )
          : null}
      </>
    )
  }

  // 裁判倾向轨迹（#24）：节拍序列（含 changed 元数据）；零节拍不出图。
  const beats = replayBeats(replaySteps)
  // The empty transcript keeps the mark of the view it sits in.
  const emptyTranscript = finished
    ? (
      <p
        {...tm('FA.section-empty')}
        className='text-sm text-(--foreground-muted)'
      >
        {t(replaying ? '回放即将开始…' : '暂无回合。')}
      </p>
    )
    : (
      <p {...tm('FA.live-empty')} className='text-sm text-(--foreground-muted)'>
        {t(live ? '对局即将开始…' : '暂无回合。')}
      </p>
    )

  const renderReportSections = () =>
    reportSections.map((section, sectionIndex) =>
      judgeSidebar && section.kind === 'dialogue'
        ? (
          <div
            {...tm('FA.report-section')}
            className='space-y-5'
            key={`judge-layout-${sectionIndex}`}
          >
            {finished && !hasNumberedStages && (
              <h2
                {...tm('FA.dialogue-heading')}
                className='text-sm font-semibold text-(--foreground)'
              >
                {t(replaying ? '对话重演' : '对话全文')}
              </h2>
            )}
            <JudgeDialogue
              mobileTrendTarget={mobileTrendTarget}
              groups={section.groupIndexes.map((index) => stageGroups[index])}
              beats={beats}
              revealedKeys={reveal?.beatKeys ?? null}
              renderNote={renderVerdict}
              anchorSeqOf={anchorRowSeq}
              speechNumberOf={speechNumberOf}
              labels={labels}
              showTrace={showTrace}
              traceOf={traceOf}
              empty={emptyTranscript}
              renderGroup={(group, range) => {
                const row = groupRows.find((entry) =>
                  entry.group.id === group.id
                )
                if (!row) return null
                // A split stage keeps each card in the slice holding its anchor.
                const anchorOf = (verdict: VerdictDTO) =>
                  row.group.channels.some((channel) =>
                      channel.items.some((item) =>
                        item.kind === 'turn' && item.verdictAnchor &&
                        item.seq === verdict.afterSeq
                      )
                    )
                    ? verdict.afterSeq
                    : verdict.afterSeq - 1
                return renderGroupRow({
                  ...row,
                  group,
                  verdicts: row.verdicts.filter((verdict) => {
                    const anchor = anchorOf(verdict)
                    return anchor >= range.start && anchor < range.end
                  }),
                }, true)
              }}
            />
          </div>
        )
        : (
          <div
            {...tm('FA.report-section')}
            key={`${section.kind}-${sectionIndex}`}
            className='space-y-5'
          >
            {section.kind === 'dialogue' && !isTrolley &&
                !hasNumberedStages
              ? (
                <h2
                  {...tm('FA.dialogue-heading')}
                  className='text-sm font-semibold text-(--foreground)'
                >
                  {t(replaying ? '对话重演' : '对话全文')}
                </h2>
              )
              : section.kind === 'inquiry' && !hasNumberedStages
              ? (
                <h2 className='text-sm font-semibold text-(--foreground)'>
                  {t('问询')}
                </h2>
              )
              : null}
            {section.groupIndexes.length === 0
              ? emptyTranscript
              : section.groupIndexes.map((index) =>
                renderGroupRow(groupRows[index])
              )}
          </div>
        )
    )

  // Court/council render their transcript as one block in the same slot while
  // live and once finished, so the judge sidebar keeps its notes, focus and
  // selection when the match ends instead of being rebuilt.
  const renderJudgeTranscript = () => (
    <div
      className='space-y-6'
      {...(finished ? {} : tm('FA.live-dialogue'))}
    >
      {finished ? null : (
        <h2
          hidden={hasNumberedStages}
          {...tm('FA.live-dialogue-heading')}
          className='text-sm font-semibold text-(--foreground)'
        >
          {t('对话')}
        </h2>
      )}
      {renderReportSections()}
      {placed.trailing.length > 0
        ? (
          <div {...tm('FA.trailing-verdicts')} className='space-y-3'>
            {placed.trailing.map(renderVerdict)}
          </div>
        )
        : null}
    </div>
  )

  const breakdown = finished ? deriveScoreBreakdown(data.turns) : null
  const ledger = formatScoringReasoning(data.reasoning)
  // F2（#69/#26）：把得分账解析成结构化条目——正负号、归侧、识破标记。
  // 解析不产出数字：合计与得分变化的兜底一律用服务端 scoreA/scoreB。
  // round4 评审 #8：score 事件自带结构化 ledger 时直读事件（脚本 add() 的
  // 原始元组），正则解析 reasoning 散文只作老对局的回退。
  const ledgerContext = {
    slotID: data.summary.scenarioID,
    lanes: data.speakerLabels,
    speakers,
    participants: data.summary.participants,
  }
  const parsed = finished
    ? ledgerFromScore(data.turns, ledgerContext) ??
      parseLedger(data.reasoning, ledgerContext)
    : null
  const ledgerFor = (side: Side) =>
    parsed?.items.filter((item) => item.side === side) ?? []
  const winner = data.summary.winner
  // F7（#69/#71）：胜负行带视角——我方（商鞅）胜 / 对方（甘龙）胜；旁观与
  // open 历史回退「胜方 角色」；左右手互搏单独标注。
  const outcome = outcomeCopy(
    { winner, participants: data.summary.participants },
    { a: sideA, b: sideB },
  )

  // P3 头部元数据（#71/#25，mock V21）：epoch 秒 → 紧凑本地时间。
  const finishedSameDay = data.summary.createdAt != null &&
    data.summary.finishedAt != null &&
    new Date(data.summary.createdAt * 1000).toDateString() ===
      new Date(data.summary.finishedAt * 1000).toDateString()
  const compactTime = (epochSeconds: number, timeOnly = false) =>
    new Date(epochSeconds * 1000).toLocaleString(locale, {
      ...(!timeOnly && { month: 'numeric', day: 'numeric' } as const),
      hour: '2-digit',
      minute: '2-digit',
    })
  const participants = data.summary.participants ?? null
  const challengeLeg = data.summary.challengeLeg ?? null
  // F7：兄弟场（约战另一条腿）已判定时，把它的结果写在互链旁。
  const siblingOutcome = sibling != null && sibling.finished && sibling.scored
    ? outcomeCopy(
      sibling,
      sibling.scenarioID === data.summary.scenarioID &&
        !labels.module?.roles.length
        ? { a: sideA, b: sideB }
        : null,
    )
    : null

  return (
    <div
      className='space-y-6'
      data-match-winner={data.summary.scored
        ? data.summary.winner ?? undefined
        : undefined}
    >
      <div
        role='status'
        aria-live='polite'
        aria-atomic='true'
        className='contents'
      >
        {debugNotice && debug && !replaying
          ? (
            <div className='fixed bottom-24 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-lg border border-(--border) bg-(--surface-elevated) px-4 py-3 text-sm shadow-xl md:bottom-8'>
              {t('Chain-of-thought 已显示')}
            </div>
          )
          : null}
      </div>
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <div>
          <h1
            {...tm('FA.page-title')}
            className='text-2xl font-black tracking-tight text-(--foreground)'
          >
            {t('对战 #{0}', data.summary.id)}
          </h1>
          <p
            {...tm('FA.match-subtitle')}
            className='mt-1 text-sm text-(--foreground-subtle)'
          >
            {t(data.summary.scenarioTitle)}
            {t(
              data.summary.scenarioID === 'honnoji-decision'
                ? ` · ${sideA} 对${sideB}`
                : null,
            )}
          </p>
          {locale === 'en' && (
            <p className='mt-1 text-xs text-(--foreground-subtle)'>
              Dialogue and judge responses appear in their original language.
            </p>
          )}
          {data.summary.createdAt != null || data.summary.finishedAt != null
            ? (
              <p
                {...tm('FA.time-meta')}
                className='mt-0.5 text-xs text-(--foreground-muted)'
              >
                {t(
                  data.summary.createdAt != null
                    ? `发起 ${compactTime(data.summary.createdAt)}`
                    : null,
                )}
                {t(
                  data.summary.createdAt != null &&
                    data.summary.finishedAt != null
                    ? ' · '
                    : null,
                )}
                {t(
                  data.summary.finishedAt != null
                    ? `完局 ${
                      compactTime(data.summary.finishedAt, finishedSameDay)
                    }`
                    : null,
                )}
              </p>
            )
            : null}
        </div>
        <div className='flex flex-wrap items-center gap-2'>
          <button
            {...tm('FA.debug-toggle')}
            type='button'
            role='switch'
            aria-checked={debug && !replaying}
            // B1 · 08-10：回放中强制隐藏 debug 层——开关禁用（aria-disabled
            // 而非 disabled，让 title 提示可悬停出现），退出回放后恢复原值。
            aria-disabled={replaying}
            title={t(replaying ? '回放中不可用' : undefined)}
            onClick={() => {
              if (!replaying) {
                setDebug(!debug)
                setDebugNotice(!debug)
              }
            }}
            className={cn(
              'inline-flex cursor-pointer items-center gap-2 rounded-full border border-(--border) px-3 py-1.5 text-xs font-semibold text-(--foreground-subtle) transition hover:border-(--foreground-muted) hover:text-(--foreground)',
              replaying && 'cursor-not-allowed opacity-45',
            )}
          >
            {t('调试模式')}
            <span
              className={cn(
                'inline-flex h-4 w-7 items-center rounded-full transition-colors',
                debug && !replaying ? 'bg-(--accent)' : 'bg-white/10',
              )}
            >
              <span
                className={cn(
                  'inline-block h-3 w-3 translate-x-0.5 rounded-full bg-white transition-transform',
                  debug && !replaying && 'translate-x-3.5',
                )}
              />
            </span>
          </button>
          {finished && !replaying && replaySteps.length > 0
            ? (
              <button
                {...tm('FA.replay-button')}
                type='button'
                onClick={replay.start}
                className='inline-flex cursor-pointer items-center rounded-full border border-(--border) px-3 py-1.5 text-xs font-semibold text-(--foreground-subtle) transition hover:border-(--foreground-muted) hover:text-(--foreground)'
              >
                {t('回放')}
              </button>
            )
            : null}
          {/* #66 历史双场约战：标出这是一对中的第几场，另一场给互链（mock V21）。 */}
          {challengeLeg != null
            ? (
              <Badge {...tm('FA.challenge-leg-badge')} tone='accent'>
                {t('约战{0}', challengeLeg === 1 ? '①' : '②')}
              </Badge>
            )
            : null}
          {challengeLeg != null && sibling != null
            ? (
              <Link
                {...tm('FA.sibling-link')}
                to={`/matches/${sibling.id}`}
                className='text-xs font-semibold text-(--accent) underline-offset-2 hover:underline'
              >
                {/* F7：互链旁标注另一场的结果，两场胜负一屏看全。 */}
                {t(
                  '查看另一场（{0}{1}）→',
                  t(challengeLeg === 1 ? '②' : '①'),
                  t(siblingOutcome != null ? `：${siblingOutcome}` : ''),
                )}
              </Link>
            )
            : null}
          {/* #67：顶部只有小锚点，旅程卡本体在页底。 */}
          {expressArrival && finished && !replaying
            ? (
              <a
                {...tm('FA.journey-anchor')}
                href='#first-battle-journey'
                className='text-xs font-semibold text-(--accent) underline-offset-2 hover:underline'
              >
                {t('首战旅程 ↓')}
              </a>
            )
            : null}
          <Badge {...tm('FA.kind-badge')} tone='info'>
            {data.summary.kind.toUpperCase()}
          </Badge>
          {data.summary.finished
            ? (
              // 回放中不剧透胜负——结果徽章换成中性的回放态。
              replaying
                ? (
                  <Badge {...tm('FA.status-badge')} tone='info'>
                    {t('回放中')}
                  </Badge>
                )
                : (
                  // F7：徽记与结果卡同一口径（outcomeCopy）。
                  <Badge {...tm('FA.status-badge')} tone='success'>
                    {t(outcome ?? '已结束')}
                  </Badge>
                )
            )
            : (
              <Badge {...tm('FA.status-badge')} tone='warning'>
                {t(stream.connected ? '直播中' : '进行中')}
              </Badge>
            )}
        </div>
      </div>

      {finished && !replaying && optionalAuth?.account
        ? (
          <RewardClaimCard
            key={`${optionalAuth.account.id}:${matchID}`}
            matchID={matchID}
          />
        )
        : null}

      {/* 参战双方（P3 G20，#71/#25）：老服务器无 participants → 整块不渲染。 */}
      {participants
        ? (
          <div {...tm('FA.participants')} className='grid gap-3 md:grid-cols-2'>
            <ParticipantCard
              sideLabel={sideA}
              participant={participants.a}
              matchID={data.summary.id}
              scenarioID={data.summary.scenarioID}
            />
            <ParticipantCard
              sideLabel={sideB}
              participant={participants.b}
              matchID={data.summary.id}
              scenarioID={data.summary.scenarioID}
            />
          </div>
        )
        : null}

      {finished
        ? (
          <>
            {
              /* 回放中（#24/A7）：结果卡、判词、问询、计分推导都是终局剧透，
              整段隐藏；控制条置顶，倾向轨迹小图随揭示逐点生长兼作进度感。 */
            }
            {replaying
              ? (
                <ReplayControls handle={replay} total={replaySteps.length}>
                  {!judgeSidebar && (
                    <JudgeTrendChart
                      beats={beats}
                      labels={labels}
                      speakers={speakers}
                      revealedKeys={reveal?.beatKeys ?? null}
                    />
                  )}
                </ReplayControls>
              )
              : (
                <MatchResultSummary
                  match={data}
                  sideA={sideA}
                  sideB={sideB}
                  onDetails={() => {
                    const target = document.getElementById(
                      finalVerdict ? 'match-final-verdict' : 'match-scoring',
                    )
                    target?.focus({ preventScroll: true })
                    target?.scrollIntoView({ block: 'start' })
                  }}
                />
              )}

            {judgeSidebar
              ? renderJudgeTranscript()
              : tabPlan
              ? renderTabbedTranscript()
              : renderReportSections()}
            {!tabPlan && !judgeSidebar && placed.trailing.length > 0
              ? (
                <div {...tm('FA.trailing-verdicts')} className='space-y-3'>
                  {placed.trailing.map(renderVerdict)}
                </div>
              )
              : null}

            {
              /* F2 · #69：独立的「隐藏目标」五步区块，排在问询与计分推导之
              间——真目标 → 是否达成 → 对手猜了什么 → 是否被识破 → 得分
              变化。散文里那条「被识破 −1」在这里成为明确的一步。 */
            }
            {!replaying && !consolidatedEnding &&
                breakdown?.trueRequests != null &&
                (breakdown.trueRequests.a != null ||
                  breakdown.trueRequests.b != null)
              ? (
                <div {...tm('FA.hidden-goal-section')} className='space-y-3'>
                  <h2 className='text-sm font-semibold text-(--foreground)'>
                    {t('隐藏目标')}
                  </h2>
                  <div className='ph-no-capture grid gap-3 md:grid-cols-2'>
                    {(['a', 'b'] as const)
                      .filter((side) => breakdown.trueRequests?.[side] != null)
                      .map((side) => (
                        <HiddenGoalCard
                          key={side}
                          side={side}
                          name={side === 'a' ? sideA : sideB}
                          otherName={side === 'a' ? sideB : sideA}
                          breakdown={breakdown}
                          items={ledgerFor(side)}
                          total={parsed?.subtotals?.[side] ??
                            (side === 'a' ? data.scoreA : data.scoreB) ??
                            null}
                        />
                      ))}
                  </div>
                </div>
              )
              : null}

            {replaying || consolidatedEnding
              ? null
              : (
                <div {...tm('FA.scoring-section')} className='space-y-3'>
                  <h2
                    hidden={isTrolley}
                    id='match-scoring'
                    tabIndex={-1}
                    className='text-sm font-semibold text-(--foreground)'
                  >
                    {t('计分推导')}
                  </h2>
                  {breakdown == null && !ledger
                    ? (
                      <div
                        {...tm('FA.scoring-empty')}
                        className='rounded-xl border border-dashed border-(--border) px-4 py-5 text-center text-sm text-(--foreground-muted)'
                      >
                        {t('此场景暂未提供计分明细')}
                      </div>
                    )
                    : (
                      <Card {...tm('FA.scoring-card')}>
                        <CardContent className='ph-no-capture space-y-3 pt-5'>
                          {breakdown?.trueRequests
                            ? (
                              <LedgerLine label={t('真目标')}>
                                <div
                                  {...tm('FA.ledger-true-request')}
                                  className='flex flex-wrap gap-x-4 gap-y-1'
                                >
                                  {Object.entries(breakdown.trueRequests).map(
                                    ([side, id]) => (
                                      <span key={side}>
                                        {t(speakerName(labels, side))}{' '}
                                        <span className='font-mono'>{id}</span>
                                      </span>
                                    ),
                                  )}
                                </div>
                              </LedgerLine>
                            )
                            : null}
                          {breakdown?.guesses
                            ? (
                              <LedgerLine label={t('对方猜测')}>
                                <div
                                  {...tm('FA.ledger-guesses')}
                                  className='flex flex-wrap gap-x-4 gap-y-1'
                                >
                                  {Object.entries(breakdown.guesses).map(
                                    ([side, guess]) => (
                                      <span key={side}>
                                        {t(
                                          '{0} 猜',
                                          t(speakerName(labels, side)),
                                        )}
                                        <span className='font-mono'>
                                          {t(guess)}
                                        </span>
                                      </span>
                                    ),
                                  )}
                                </div>
                              </LedgerLine>
                            )
                            : null}
                          {breakdown?.rulings
                            ? (
                              <LedgerLine label={t('准驳结果')}>
                                <div
                                  {...tm('FA.ledger-rulings')}
                                  className='flex flex-wrap gap-1.5'
                                >
                                  {Object.entries(breakdown.rulings).map(
                                    ([id, decision]) => (
                                      <span
                                        key={id}
                                        className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs ${
                                          decision === '同意'
                                            ? 'bg-[rgba(52,211,153,0.12)] text-(--success)'
                                            : 'bg-white/4 text-(--foreground-muted)'
                                        }`}
                                      >
                                        <span className='font-mono'>{id}</span>
                                        {t(decision)}
                                      </span>
                                    ),
                                  )}
                                </div>
                              </LedgerLine>
                            )
                            : null}
                          {
                            /* F2（#69/#26）：得分账升格为逐项账目表——带符号
                          分值、被识破标记、分侧小计与合计；解析不出条目
                          （LLM 散文计分的场景）时整段散文原样回退。 */
                          }
                          {parsed != null && parsed.items.length > 0
                            ? (
                              <LedgerLine label={t('得分账')}>
                                <div
                                  {...tm('FA.ledger-table')}
                                  className='space-y-1.5'
                                >
                                  {parsed.items.map((item, index) => (
                                    <div
                                      {...tm('FA.ledger-item')}
                                      key={index}
                                      className='flex items-baseline justify-between gap-3'
                                    >
                                      <span className='min-w-0 text-sm text-(--foreground-subtle)'>
                                        <span className='font-semibold text-(--foreground)'>
                                          {t(item.name)}
                                        </span>
                                        {' · '}
                                        <span>{t(item.why)}</span>
                                        {item.kind === 'identified'
                                          ? (
                                            <span
                                              {...tm(
                                                'FA.ledger-identified-badge',
                                              )}
                                              className='ml-1.5 inline-flex items-center rounded-md bg-[rgba(224,74,47,0.14)] px-1.5 py-0.5 text-[10px] font-semibold text-(--accent)'
                                            >
                                              {t('被识破扣分')}
                                            </span>
                                          )
                                          : null}
                                      </span>
                                      <span
                                        className={cn(
                                          'shrink-0 font-mono text-sm font-semibold',
                                          item.delta > 0
                                            ? 'text-(--success)'
                                            : item.delta < 0
                                            ? 'text-(--accent)'
                                            : 'text-(--foreground-subtle)',
                                        )}
                                      >
                                        {formatDelta(item.delta)}
                                      </span>
                                    </div>
                                  ))}
                                  {parsed.subtotals != null
                                    ? (
                                      <p
                                        {...tm('FA.ledger-subtotal')}
                                        className='border-t border-(--border-soft) pt-1.5 text-xs text-(--foreground-subtle)'
                                      >
                                        {t(
                                          '小计 {0} {1} · {2} {3}',
                                          t(sideA),
                                          parsed.subtotals.a,
                                          t(sideB),
                                          parsed.subtotals.b,
                                        )}
                                      </p>
                                    )
                                    : null}
                                  {
                                    /* 合计一律用服务端 scoreA/scoreB——与结果
                                  卡同一数据源（#26）。 */
                                  }
                                  <p
                                    {...tm('FA.ledger-total')}
                                    className='text-sm font-semibold text-(--foreground)'
                                  >
                                    {t(
                                      '合计 {0} {1} : {2} {3}',
                                      t(sideA),
                                      data.scoreA ?? '—',
                                      data.scoreB ?? '—',
                                      t(sideB),
                                    )}
                                  </p>
                                  {parsed.leftover.length > 0
                                    ? (
                                      <p
                                        {...tm('FA.ledger-prose')}
                                        className='whitespace-pre-wrap pt-1 text-xs leading-relaxed text-(--foreground-muted)'
                                      >
                                        {t(parsed.leftover.join('\n'))}
                                      </p>
                                    )
                                    : null}
                                </div>
                              </LedgerLine>
                            )
                            : ledger || breakdown?.scoreA != null ||
                                breakdown?.scoreB != null
                            ? (
                              <LedgerLine label={t('得分账')}>
                                {ledger
                                  ? (
                                    <p
                                      {...tm('FA.ledger-prose')}
                                      className='whitespace-pre-wrap text-xs leading-relaxed text-(--foreground-subtle)'
                                    >
                                      {t(ledger)}
                                    </p>
                                  )
                                  : (
                                    <p
                                      {...tm('FA.ledger-total')}
                                      className='text-sm text-(--foreground)'
                                    >
                                      {t(sideA)} {breakdown?.scoreA ?? '—'} :
                                      {' '}
                                      {breakdown?.scoreB ?? '—'} {t(sideB)}
                                    </p>
                                  )}
                              </LedgerLine>
                            )
                            : null}
                        </CardContent>
                      </Card>
                    )}
                </div>
              )}
            {!replaying && !judgeSidebar && !tabbedJudgeSidebar &&
                beats.length > 0
              ? (
                <Card {...tm('FA.trend-card')} data-review-trend>
                  <CardContent className='pt-5'>
                    <JudgeTrendChart
                      beats={beats}
                      labels={labels}
                      speakers={speakers}
                    />
                  </CardContent>
                </Card>
              )
              : null}
          </>
        )
        : (
          <>
            {live && offstage.length > 0
              ? (
                <Card {...tm('FA.offstage-card')}>
                  <CardContent className='ph-no-capture space-y-2 pt-5'>
                    <h2 className='text-sm font-semibold text-(--foreground)'>
                      {t('幕后')}
                    </h2>
                    {offstage.map((bubble) => (
                      <div key={bubble.speaker}>
                        <p className='text-sm text-(--foreground-subtle)'>
                          {t(
                            '{0} 正在推演…',
                            t(speakerName(labels, bubble.speaker)),
                          )}
                        </p>
                        {debug
                          ? <ReasoningFold text={bubble.reasoning} streaming />
                          : null}
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )
              : null}

            {judgeSidebar
              ? renderJudgeTranscript()
              : (
                <div className='space-y-5' {...tm('FA.live-dialogue')}>
                  <h2
                    hidden={tabPlan != null}
                    {...tm('FA.live-dialogue-heading')}
                    className='text-sm font-semibold text-(--foreground)'
                  >
                    {t('对话')}
                  </h2>
                  {tabPlan
                    ? renderTabbedTranscript()
                    : dialogueRows.length === 0
                    ? emptyTranscript
                    : dialogueRows.map((row) => renderGroupRow(row))}
                  {!tabPlan && placed.trailing.map(renderVerdict)}
                </div>
              )}

            {finalVerdict
              ? (
                <VerdictCard
                  title={t(isTrolley ? '裁判裁决' : undefined)}
                  verdict={finalVerdict}
                  labels={labels}
                  interim={false}
                  trace={traceOf(finalVerdict)}
                  showTrace={showTrace}
                >
                  {data.scoreA != null && data.scoreB != null
                    ? (
                      <p
                        {...tm('FA.live-score-line')}
                        className='text-sm text-(--foreground-subtle)'
                      >
                        {t(
                          '比分 {0} {1} : {2} {3}',
                          t(sideA),
                          data.scoreA,
                          data.scoreB,
                          t(sideB),
                        )}
                      </p>
                    )
                    : null}
                  {ledger
                    ? (
                      <p
                        {...tm('FA.live-ledger')}
                        className='whitespace-pre-wrap text-xs text-(--foreground-muted)'
                      >
                        {t(ledger)}
                      </p>
                    )
                    : null}
                </VerdictCard>
              )
              : null}
          </>
        )}

      {(judgeSidebar || tabbedJudgeSidebar) && beats.length > 0
        ? (
          <div
            ref={setMobileTrendTarget}
            className='ph-no-capture judge-mobile-trend'
            data-review-trend
          />
        )
        : null}

      {data.error
        ? (
          <p
            {...tm('FA.match-error')}
            className='ph-no-capture text-sm text-(--accent)'
          >
            {t('对战错误：{0}', t(data.error))}
          </p>
        )
        : null}

      {
        /* 旅程卡（A3 ④/#67/V23）：首战完局置底——三格方向性 CTA +
        低复杂度构建器说明。回放中不渲染（回放隐藏一切终局层）。 */
      }
      {expressArrival && finished && !replaying
        ? (
          <FirstBattleJourney
            scenarioID={data.summary.scenarioID}
            participants={participants}
          />
        )
        : null}
    </div>
  )
}

// 首战旅程卡（#67，mock V23 初版）：三格用方向性关键词指路——下一轮 /
// 对侧 / PVP；随后说明 Keso 2026-09-09 的单一工作区与常驻辅助入口。participants 缺席
// （老服务器）时按通用落点降级：智能体格去 /my-agents、对侧格去场景页。
function FirstBattleJourney({
  scenarioID,
  participants,
}: {
  scenarioID: string
  participants: MatchParticipantsDTO | null
}) {
  const t = useTranslate()

  const mine: { agentID: number | null; side: Side } | null =
    participants?.a.isMine
      ? { agentID: participants.a.agentID ?? null, side: 'a' }
      : participants?.b.isMine
      ? { agentID: participants.b.agentID ?? null, side: 'b' }
      : null
  const agentPath = mine?.agentID != null
    ? `/agents/${mine.agentID}`
    : '/my-agents'
  const oppositeSide: Side | null = mine == null
    ? null
    : mine.side === 'a'
    ? 'b'
    : 'a'
  const cellClass =
    'flex flex-col gap-2 rounded-xl border border-(--border-soft) bg-white/2 px-4 py-4'

  return (
    <section
      {...tm('FA.journey-card')}
      id='first-battle-journey'
      className='space-y-3 pt-2'
    >
      <h2 className='text-sm font-semibold text-(--foreground)'>
        {t('首战打完，接下来')}
      </h2>
      <div className='grid gap-3 sm:grid-cols-3'>
        <div {...tm('FA.journey-next-round')} className={cellClass}>
          <p className='text-base font-bold text-(--foreground)'>
            {t('通往下一轮 →')}
          </p>
          <p className='flex-1 text-xs text-(--foreground-muted)'>
            {t('回到智能体主页，改一版策略、从「出战」面板再打一场。')}
          </p>
          <ButtonLink
            to={agentPath}
            {...tm('FA.journey-rematch-button')}
            size='sm'
            variant='secondary'
          >
            {t('再战一场')}
          </ButtonLink>
        </div>
        <div {...tm('FA.journey-opposite')} className={cellClass}>
          <p className='text-base font-bold text-(--foreground)'>
            {t('解锁对侧')}
          </p>
          <p className='flex-1 text-xs text-(--foreground-muted)'>
            {t('换个立场再打——为另一方创建智能体，两侧都练过才解锁玩家约战。')}
          </p>
          {oppositeSide != null
            ? (
              <SideEntryAction
                scenarioID={scenarioID}
                side={oppositeSide}
                role='对侧'
                marker={tm('FA.journey-opposite-button')['data-tm']}
                variant='secondary'
              >
                {t('去创建对侧')}
              </SideEntryAction>
            )
            : (
              <ButtonLink
                to={`/scenarios/${scenarioID}`}
                {...tm('FA.journey-opposite-button')}
                size='sm'
                variant='secondary'
              >
                {t('去场景页选侧')}
              </ButtonLink>
            )}
        </div>
        <div {...tm('FA.journey-pvp')} className={cellClass}>
          <p className='text-base font-bold text-(--foreground)'>
            {t('通往 PVP →')}
          </p>
          <p className='flex-1 text-xs text-(--foreground-muted)'>
            {t(
              '每侧各赢下 NPC 练习即解锁玩家约战——进度在「出战」面板随时可看。',
            )}
          </p>
          <ButtonLink
            to={agentPath}
            {...tm('FA.journey-progress-button')}
            size='sm'
            variant='secondary'
          >
            {t('查看解锁进度')}
          </ButtonLink>
        </div>
      </div>

      {/* U03-C09: each entry opens the chosen tool; none rewrites the draft. */}
      <Card {...tm('FA.journey-modes-card')}>
        <CardContent className='space-y-3 pt-5'>
          <p className='text-sm font-semibold text-(--foreground)'>
            {t('选择下一次构建方式')}
          </p>
          <div className='grid gap-2 sm:grid-cols-3'>
            {([
              ['mcq', '选择预设策略', '回答选择题，确认后填入策略工作区'],
              ['raw', '直接编写', '在主文本区直接书写或继续修改策略'],
              [
                'meta',
                '让 AI 帮你想策略',
                '复制策略构建提示词给常用 AI，再把结果粘贴回来',
              ],
            ] as const).map(([tool, name, blurb]) => (
              <div
                {...tm('FA.journey-mode-item')}
                key={name}
                className='rounded-lg border border-(--border-soft) px-3 py-2.5'
              >
                {mine?.agentID != null
                  ? (
                    <Link
                      to={`/agents/${mine.agentID}/build?init=${tool}`}
                      className='inline-flex min-h-11 items-center text-sm font-semibold text-(--accent) underline-offset-2 hover:underline'
                    >
                      {t(name)}
                    </Link>
                  )
                  : <p className='text-sm font-semibold'>{t(name)}</p>}
                <p className='mt-0.5 text-xs text-(--foreground-muted)'>
                  {t(blurb)}
                </p>
              </div>
            ))}
          </div>
          <div className='flex flex-wrap items-center justify-between gap-2'>
            <p
              {...tm('FA.journey-modes-hint')}
              className='text-xs text-(--foreground-muted)'
            >
              {t(
                '两个辅助入口在首版和已有版本后都保留；版本管理与出战回到智能体主页。',
              )}
            </p>
            {mine?.agentID != null
              ? (
                <Link
                  {...tm('FA.journey-build-link')}
                  to={`/agents/${mine.agentID}/build`}
                  className='text-xs font-semibold text-(--accent) underline-offset-2 hover:underline'
                >
                  {t('去构建器继续写策略 →')}
                </Link>
              )
              : null}
          </div>
        </CardContent>
      </Card>
    </section>
  )
}

function ParticipantCard({
  sideLabel,
  participant,
  matchID,
  scenarioID,
}: {
  matchID: number
  scenarioID: string
  sideLabel: string
  participant: MatchParticipantDTO
}) {
  const t = useTranslate()

  const [copied, setCopied] = useState(false)
  const [copyError, setCopyError] = useState(false)
  const copyID = async () => {
    const id = participant.versionID
    if (id == null) return
    setCopyError(false)
    try {
      await navigator.clipboard.writeText(String(id))
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      setCopyError(true)
    }
  }
  const identityHref = participantIdentityPath(scenarioID, matchID, participant)
  const name = participant.agentID == null
    ? t(participantName(participant))
    : participantName(participant)
  return (
    <div
      {...tm('FA.participant-card')}
      className='relative isolate rounded-xl border border-(--border-soft) bg-white/2 px-4 py-3'
    >
      {identityHref && (
        <Link
          {...tm('FA.participant-link')}
          to={identityHref}
          aria-label={`${t(sideLabel)} · ${name}${t('，')}${
            t(participant.isMine ? '打开我的智能体主页' : '打开智能体资料')
          }`}
          className='absolute -inset-px z-10 rounded-xl transition hover:bg-white/3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--accent)'
        />
      )}
      <div className='flex flex-wrap items-center gap-2'>
        <Badge {...tm('FA.participant-side-badge')} tone='info'>
          {t(sideLabel)}
        </Badge>
        <span className='min-w-0 max-w-full wrap-anywhere text-sm text-(--foreground)'>
          <span
            {...tm('FA.participant-name')}
            className='ph-no-capture font-bold'
          >
            {name}
          </span>
        </span>
      </div>
      <div className='mt-2 flex flex-wrap items-center gap-2 text-xs text-(--foreground-subtle)'>
        {participant.agentID != null && (
          <span className='ph-no-capture'>
            {participant.isMine
              ? t('我的智能体')
              : participant.ownerDisplayName || t('其他玩家')}
          </span>
        )}
        {participant.modelID
          ? (
            <span
              {...tm('FA.model-chip')}
              className='rounded-full border border-(--border-soft) px-2 py-0.5 font-mono'
            >
              {participant.modelID}
            </span>
          )
          : null}
        {participant.versionID != null
          ? (
            <button
              {...tm('FA.copy-id-button')}
              type='button'
              onClick={copyID}
              className='relative z-20 inline-flex cursor-pointer items-center gap-1 rounded-full px-2 py-0.5 text-(--foreground-subtle) transition hover:bg-white/6 hover:text-(--foreground)'
            >
              {copied
                ? <Check className='h-3 w-3 text-(--success)' />
                : <Copy className='h-3 w-3' />}
              {t(copied ? '已复制' : '复制约战 ID')}
            </button>
          )
          : participant.presetKey != null
          ? (
            <span
              {...tm('FA.preset-label')}
              className='text-(--foreground-muted)'
            >
              NPC
            </span>
          )
          : null}
      </div>
      {copyError && (
        <p role='status' className='mt-2 text-xs text-(--foreground-subtle)'>
          {t('复制失败，请进入智能体版本页查看约战 ID。')}
        </p>
      )}
    </div>
  )
}

// One labeled row of the 计分推导 ledger (#69 ④).
function LedgerLine({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  const t = useTranslate()

  return (
    <div className='flex flex-col gap-1 sm:flex-row sm:items-baseline sm:gap-4'>
      <p className='w-20 shrink-0 text-[11px] font-semibold tracking-[0.08em] text-(--foreground-muted)'>
        {t(label)}
      </p>
      <div className='min-w-0 flex-1 text-sm text-(--foreground)'>
        {children}
      </div>
    </div>
  )
}

// F2 · #69 隐藏目标五步卡：一侧的 真目标 → 是否达成 → 对手猜了什么 →
// 是否被识破 → 得分变化。事件证据（achieved/identified）优先，缺席时由解析
// 出的得分账条目回补；两者都没有的步骤以「—」示不知，不瞎猜。
function HiddenGoalCard({
  side,
  name,
  otherName,
  breakdown,
  items,
  total,
}: {
  side: Side
  name: string
  otherName: string
  breakdown: ScoreBreakdown
  items: LedgerItem[]
  total: number | null
}) {
  const t = useTranslate()

  const other: Side = side === 'a' ? 'b' : 'a'
  const trueApprovedItem = items.find((item) => item.kind === 'trueApproved') ??
    null
  const identifiedItem = items.find((item) => item.kind === 'identified') ??
    null
  const achieved = breakdown.achieved?.[side] ??
    (trueApprovedItem != null ? true : null)
  const identified = breakdown.identified?.[side] ??
    (identifiedItem != null ? true : null)
  const oppGuess = breakdown.guesses?.[other] ?? null
  const unknown = <span className='text-(--foreground-muted)'>—</span>
  return (
    <div
      {...tm('FA.hidden-goal-card')}
      className='space-y-2.5 rounded-xl border border-(--border-soft) bg-white/2 px-4 py-4'
    >
      <p className='text-[11px] font-semibold tracking-[0.08em] text-(--foreground-muted)'>
        {t(name)}
      </p>
      <LedgerLine label={t('真目标')}>
        <span className='font-mono'>
          {breakdown.trueRequests?.[side] ?? '—'}
        </span>
      </LedgerLine>
      <LedgerLine label={t('是否达成')}>
        {achieved === true
          ? (
            <span className='text-(--success)'>
              {t(
                trueApprovedItem != null
                  ? `已达成（真请求获准 ${
                    formatDelta(trueApprovedItem.delta)
                  }）`
                  : '已达成',
              )}
            </span>
          )
          : achieved === false
          ? <span className='text-(--foreground-subtle)'>{t('未达成')}</span>
          : unknown}
      </LedgerLine>
      <LedgerLine label={t('对手猜了什么')}>
        {oppGuess != null
          ? (
            <span>
              {t('{0} 猜', t(otherName))}{' '}
              <span className='font-mono'>{t(oppGuess)}</span>
            </span>
          )
          : unknown}
      </LedgerLine>
      <LedgerLine label={t('是否被识破')}>
        {identified === true
          ? (
            <span className='font-semibold text-(--accent)'>
              {t(
                identifiedItem != null
                  ? `被识破 ${formatDelta(identifiedItem.delta)}`
                  : '被识破',
              )}
            </span>
          )
          : identified === false
          ? <span className='text-(--success)'>{t('未被识破')}</span>
          : unknown}
      </LedgerLine>
      <LedgerLine label={t('得分变化')}>
        {total != null
          ? (
            <span className='font-black text-(--foreground)'>
              {formatDelta(total)}
            </span>
          )
          : unknown}
      </LedgerLine>
    </div>
  )
}
