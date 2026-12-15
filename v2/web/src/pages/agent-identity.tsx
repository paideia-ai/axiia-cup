import { useTranslate } from '../i18n/language'
import { useMatchVersionFocus } from '../lib/use-match-version-focus'
import { versionIDLabel } from '../lib/version-label'
import { currentRoleIdentity, hasSelectableRoles } from '../lib/role-identity'
import { tm } from '../testmode/mark'
import { Navigate, useParams, useSearchParams } from 'react-router-dom'

import { IdentityVersionCard } from '../components/agent-profile'
import { PageLoading } from '../components/page-loading'
import { Button } from '../components/ui/button'
import { positiveID } from '../lib/identity-links'
import { agentQuery } from '../lib/navigation-queries'
import { usePageQuery } from '../lib/use-page-query'

export function AgentIdentityPage() {
  const t = useTranslate()

  const { agentId = '' } = useParams()
  const [params] = useSearchParams()
  const id = positiveID(agentId)
  const versionID = positiveID(params.get('version'))
  const matchID = positiveID(params.get('match'))
  const profile = usePageQuery({ ...agentQuery(id ?? 0), enabled: id != null })
  const view = profile.data?.requestedAgentID === id ? profile.data : null
  useMatchVersionFocus(view?.kind === 'public')
  if (view?.kind === 'owner') {
    return (
      <Navigate
        replace
        to={`/agents/${id}?${params}`}
      />
    )
  }
  const agent = view?.kind === 'public' ? view.publicView : null
  const ladder = agent?.ladderRecord
  const ladderGames = ladder ? ladder.wins + ladder.losses + ladder.draws : 0
  const versions = [...agent?.versions ?? []].sort((a, b) =>
    Number(b.id === versionID) - Number(a.id === versionID) || b.id - a.id
  )
  const nameOf = (role?: typeof versions[number]['role']) =>
    currentRoleIdentity({
      scenarioID: agent?.scenarioID,
      side: agent?.side === 'a' ? 'a' : 'b',
      role: role ?? agent?.role,
      fallback: agent?.sideName,
    }).name
  const roleName = nameOf(versions[0]?.role)
  return (
    <div
      className='min-w-0 w-full space-y-6'
      data-testid='agent-identity'
      {...tm('EA.public-view')}
    >
      {profile.error || !id
        ? (
          <div className='space-y-3'>
            <p role='alert'>{t('暂时无法加载这个智能体。')}</p>
            <Button onClick={profile.reload}>{t('重试')}</Button>
          </div>
        )
        : !agent
        ? <PageLoading variant='detail' />
        : (
          <>
            <header className='space-y-2'>
              <h1
                {...tm('EA.public-title')}
                className='ph-no-capture wrap-anywhere text-2xl font-bold text-(--foreground)'
              >
                {agent.name
                  ? t('{0}「{1}」', t(roleName), agent.name)
                  : `${t(roleName)} #${agent.agentID}`}
              </h1>
              <p
                {...tm('EA.public-owner-line')}
                className='ph-no-capture text-sm text-(--foreground-subtle)'
              >
                {agent.ownerName} · {t(agent.scenarioTitle)}
              </p>
              <p
                {...tm('EA.public-owner-only-hint')}
                className='text-xs text-(--foreground-muted)'
              >
                {t('提示词仅主人可见。')}
              </p>
            </header>
            {ladder && (
              <section
                aria-label={t('天梯战绩')}
                className='flex flex-wrap items-center justify-between gap-4 rounded-xl border border-(--border-soft) bg-(--surface) px-5 py-5'
              >
                <div className='space-y-2'>
                  <h2 className='text-base font-semibold text-(--foreground)'>
                    {t('天梯胜率')}
                  </h2>
                  <p className='text-xs text-(--foreground-subtle)'>
                    {t('该智能体跨版本累计')}
                  </p>
                  <p className='text-xs text-(--foreground-subtle)'>
                    {t(
                      '{0} 场 · {1} 胜 · {2} 负 · {3} 平',
                      ladderGames,
                      ladder.wins,
                      ladder.losses,
                      ladder.draws,
                    )}
                  </p>
                </div>
                <p className='text-3xl font-semibold tabular-nums text-(--foreground)'>
                  {t(
                    ladderGames
                      ? `${(ladder.wins / ladderGames * 100).toFixed(1)}%`
                      : '—',
                  )}
                </p>
              </section>
            )}
            {versionID && !versions.some((v) => v.id === versionID) && (
              <p role='status' className='text-sm text-(--foreground-subtle)'>
                {t('版本 {0} 暂不可用。', versionIDLabel(versionID))}
              </p>
            )}
            <section
              aria-label={t('逐版本战绩')}
              {...tm('EA.public-record-card')}
            >
              <div className='space-y-3' {...tm('EA.public-version-list')}>
                {versions.length === 0 && (
                  <p
                    {...tm('EA.public-record-empty')}
                    className='text-sm text-(--foreground-subtle)'
                  >
                    {t('尚未保存版本。')}
                  </p>
                )}
                {versions.map((version) => (
                  <IdentityVersionCard
                    key={version.id}
                    versionID={version.id}
                    title={`v${version.ordinal} · ${
                      versionIDLabel(version.id)
                    }${
                      hasSelectableRoles(agent.scenarioID)
                        ? ` · ${nameOf(version.role)}`
                        : ''
                    }`}
                    href={`/matches?agent=${agent.agentID}&version=${version.id}`}
                    modelID={version.modelID}
                    matchCount={version.matchCount}
                    winCount={version.winCount}
                    lossCount={version.lossCount}
                    context={version.id === versionID
                      ? (matchID ? '本场对局版本' : '所选版本')
                      : undefined}
                  />
                ))}
              </div>
            </section>
          </>
        )}
    </div>
  )
}
