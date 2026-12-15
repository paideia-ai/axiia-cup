import { useTranslate } from '../../i18n/language'
import { Clock3, Minus, UserRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { MatchSummary } from '../../api/types'
import { historyResult } from '../../lib/history-result'
import {
  participantIdentityPath,
  participantName,
} from '../../lib/participant-identity'
import type { RoleNames } from '../../lib/outcome'
import { roleIdentity } from '../../lib/role-identity'
import { rolePortrait } from '../../lib/role-portrait'
import { tm } from '../../testmode/mark'
import { speakerLabels } from '../timeline/labels'
import './history-bar.css'

export function HistoryBar({ match: m, roles }: {
  match: MatchSummary
  roles: RoleNames | null
}) {
  const t = useTranslate()

  const sides = ['a', 'b'] as const
  const nameOf = (side: 'a' | 'b') =>
    roleIdentity({
      scenarioID: m.scenarioID,
      side,
      role: m.participants?.[side]?.role,
      agentID: m.participants?.[side]?.agentID,
      fallback: roles?.[side],
    }).name
  const names = { a: nameOf('a'), b: nameOf('b') }
  const labels = speakerLabels(m.scenarioID, names, [], m.participants)
  const result = historyResult(m, names)
  const Icon = result.tone === 'pending' || result.tone === 'running'
    ? Clock3
    : result.tone === 'neutral'
    ? Minus
    : null
  return (
    <div
      className='history-card history-bar'
      data-scroll-anchor={`match-${m.id}`}
    >
      <Link
        to={`/matches/${m.id}`}
        className='hbr-meta'
        {...tm('L.match-card')}
        aria-label={t(
          '对战 #{0}，{1}，{2}',
          m.id,
          t(m.scenarioTitle),
          t(result.label),
        )}
      >
        {m.viewed === false && (
          <span
            className='history-unread-marker'
            role='img'
            aria-label={t('没有看过此对局')}
            title={t('没有看过此对局')}
          />
        )}
        <span className='hbr-number' {...tm('L.match-id')}>
          {t('对战 #{0}', m.id)}
          {m.challengeLeg != null && (
            <span className='hbr-leg' {...tm('L.challenge-leg')}>
              {t('约战{0}', m.challengeLeg === 1 ? '①' : '②')}
            </span>
          )}
        </span>
        <span
          className='hbr-scene'
          title={`${t(m.scenarioTitle)} · ${m.kind.toUpperCase()}`}
          {...tm('L.match-meta')}
        >
          <span>{t(m.scenarioTitle)}</span>
          <span className='hbr-kind'>{m.kind.toUpperCase()}</span>
        </span>
      </Link>
      <div className='hbr-participants'>
        {sides.map((side) => {
          const p = m.participants?.[side]
          const href = participantIdentityPath(m.scenarioID, m.id, p)
          const outcome = result.winner
            ? result.winner === side ? 'win' : 'loss'
            : undefined
          const name = p?.agentID != null
            ? participantName(p)
            : t(participantName(p))
          const info = p?.agentID != null && !p.isMine
            ? `${p.ownerDisplayName || t('其他玩家')} · ${name}`
            : p?.presetKey
            ? `NPC · ${name}`
            : name
          const title = `${t(names[side])} · ${
            p?.isMine ? t('我的智能体') + ' · ' : ''
          }${info}${
            outcome ? outcome === 'win' ? ' · ' + t('胜') : ' · ' + t('负') : ''
          }`
          const portrait = rolePortrait(labels, side)
          const content = (
            <>
              <span className='hbr-avatar'>
                {portrait
                  ? (
                    <img
                      src={portrait}
                      width='34'
                      height='34'
                      alt=''
                      loading='lazy'
                    />
                  )
                  : <UserRound aria-hidden='true' />}
                {p?.isMine && <span className='hbr-you'>{t('你')}</span>}
              </span>
              <span className='hbr-info'>
                <span className='hbr-name'>
                  <strong>{t(names[side])}</strong>
                  {outcome && (
                    <span className='hbr-side-result'>
                      {t(outcome === 'win' ? '胜' : '负')}
                    </span>
                  )}
                </span>
                <span className='ph-no-capture hbr-owner'>{info}</span>
              </span>
            </>
          )
          return href
            ? (
              <Link
                key={side}
                to={href}
                className='hbr-person'
                data-side={side}
                data-outcome={outcome}
                title={title}
                aria-label={title}
                {...(p?.isMine ? tm('L.owned-agent') : {})}
              >
                {content}
              </Link>
            )
            : (
              <div
                key={side}
                className='hbr-person'
                data-side={side}
                data-outcome={outcome}
                title={title}
              >
                {content}
              </div>
            )
        })}
      </div>
      <div
        className='hbr-result'
        data-tone={result.tone}
        {...tm('L.status-badge')}
      >
        <strong title={t(result.label)}>
          {Icon && <Icon aria-hidden='true' />}
          {result.role
            ? (
              <span className='hbr-result-copy'>
                {result.personal && <span>{t('你（')}</span>}
                <span className='hbr-result-role'>{t(result.role)}</span>
                <span>
                  {result.personal ? t('）') + ' ' : ' '}
                  {t(result.tone === 'loss' ? '负' : '胜')}
                </span>
              </span>
            )
            : t(result.label)}
        </strong>
      </div>
    </div>
  )
}
