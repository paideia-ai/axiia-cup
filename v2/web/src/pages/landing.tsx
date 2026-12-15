import { useLanguage, useTranslate } from '../i18n/language'
import { ArrowRight } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'

import { landing as landingApi } from '../api/client'
import { Badge } from '../components/ui/badge'
import { ButtonLink } from '../components/ui/button'
import { IcpRecord } from '../components/layout/icp-record'
import { useAuth } from '../context/auth'
import { authUrl } from '../lib/auth-url'
import { useAsync } from '../lib/use-async'
import { tm } from '../testmode/mark'

const steps = [
  {
    n: '01',
    title: '编写提示词',
    description:
      '为两个对立角色各写一份系统提示词，围绕公开规则持续优化策略。你会为甲乙两方都构建智能体。',
  },
  {
    n: '02',
    title: '自动对战',
    description: '发起对战后，智能体自动完成对话，由裁判判定结果。',
  },
  {
    n: '03',
    title: '排行竞技',
    description:
      '先在 PvE 中战胜预设对手解锁 PvP；瑞士轮赛制按胜场和小分排序。',
  },
]

export function LandingPage() {
  const language = useLanguage()
  const t = useTranslate()

  const location = useLocation()
  const loginUrl = authUrl('/login', location.search)
  const registerUrl = authUrl('/register', location.search)
  const { isLoading, account } = useAuth()
  // 免鉴权取首页素材；失败就当没有（下面整段不渲染）。
  const { data: landing } = useAsync(
    () => landingApi.get().catch(() => null),
    [],
  )

  return (
    <div className='relative min-h-dvh overflow-hidden bg-[radial-gradient(circle_at_top,rgba(224,74,47,0.18),transparent_28%),linear-gradient(180deg,#111_0%,#0c0c0c_38%,#090909_100%)]'>
      <div className='pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(224,74,47,0.08),transparent_24%),radial-gradient(circle_at_80%_30%,rgba(255,255,255,0.04),transparent_18%)]' />
      <div className='mx-auto flex min-h-dvh w-full max-w-7xl flex-col px-4 py-8 sm:px-6'>
        <header
          {...tm('A.header')}
          className='flex items-center justify-between py-4'
        >
          <Link
            {...tm('A.logo')}
            to='/'
            className='text-sm font-black tracking-[0.24em] text-(--accent)'
          >
            AXIIA CUP
          </Link>
          <div className='flex items-center gap-3'>
            {isLoading
              ? (
                <div
                  {...tm('A.session-restoring')}
                  className='text-sm text-(--foreground-subtle)'
                >
                  {t('正在恢复会话...')}
                </div>
              )
              : account
              ? (
                <ButtonLink
                  to='/scenarios'
                  size='sm'
                  {...tm('A.header-enter-button')}
                >
                  {t('进入场景')}
                </ButtonLink>
              )
              : (
                <>
                  <Link
                    {...tm('A.header-login-link')}
                    to={loginUrl}
                    className='text-sm text-(--foreground-subtle) hover:text-(--foreground)'
                  >
                    {t('登录')}
                  </Link>
                  <ButtonLink
                    to={registerUrl}
                    size='sm'
                    {...tm('A.header-register-button')}
                  >
                    {t('注册')}
                  </ButtonLink>
                </>
              )}
          </div>
        </header>

        <section
          {...tm('A.pitch')}
          className='relative flex flex-1 flex-col items-center justify-center py-16 text-center'
        >
          <div className='max-w-4xl'>
            <Badge tone='success' className='mb-8' {...tm('A.season-badge')}>
              {t('冬季内测进行中')}
            </Badge>
            <h1
              {...tm('A.tagline')}
              className='text-5xl font-black leading-20 tracking-[-0.06em] text-white md:text-7xl [html:lang(en)_&]:text-[clamp(1.63rem,7.9vw,4.5rem)] [html:lang(en)_&]:leading-[1.1] [html:lang(en)_&]:tracking-[-0.035em]'
            >
              {t('用提示词打造')}
              <span className='block text-(--accent)'>
                {t('最强对话智能体')}
              </span>
            </h1>
            <p
              {...tm('A.pitch-intro')}
              className='mx-auto mt-6 max-w-2xl text-base leading-8 text-(--foreground-subtle) md:text-lg'
            >
              {t(
                'Axiia Cup 是一个面向人文学科的 AI 智能体对抗赛。编写你的系统提示词，让两个 AI 在历史、法律、戏剧场景中展开博弈。',
              )}
            </p>
            {account
              ? (
                <div className='mt-10 flex justify-center'>
                  <ButtonLink to='/scenarios' size='lg' {...tm('A.cta-enter')}>
                    {t('进入场景')}
                    <ArrowRight className='ml-2 h-4 w-4' />
                  </ButtonLink>
                </div>
              )
              : !isLoading
              ? (
                <div className='mt-10 flex justify-center gap-4 [html:lang(en)_&]:flex-wrap [html:lang(en)_&]:gap-3 [html:lang(en)_&>a]:px-4'>
                  <ButtonLink
                    to={registerUrl}
                    size='lg'
                    {...tm('A.cta-register')}
                  >
                    {t('立即注册')}
                    <ArrowRight className='ml-2 h-4 w-4' />
                  </ButtonLink>
                  <ButtonLink
                    to='/scenarios'
                    size='lg'
                    variant='secondary'
                    {...tm('A.cta-browse')}
                  >
                    {t('浏览场景')}
                  </ButtonLink>
                </div>
              )
              : null}
          </div>

          <div
            {...tm('A.how-it-works')}
            className='mt-16 grid w-full max-w-5xl divide-y divide-[rgba(255,255,255,0.07)] text-left lg:grid-cols-3 lg:divide-x lg:divide-y-0'
          >
            {steps.map((step) => (
              <div
                key={step.n}
                {...tm('A.how-it-works-card')}
                className='px-0 py-6 lg:px-8 lg:first:pl-0 lg:last:pr-0'
              >
                <p className='text-[2.5rem] font-black leading-none tracking-[-0.05em] text-[rgba(224,74,47,0.22)]'>
                  {step.n}
                </p>
                <h2 className='mt-4 text-base font-semibold text-white'>
                  {t(step.title)}
                </h2>
                <p className='mt-2 text-sm leading-7 text-(--foreground-subtle)'>
                  {t(step.description)}
                </p>
              </div>
            ))}
          </div>
        </section>

        {
          /* B1 规格四项：真实对局节选 / 白名单示范对局 / 顶尖玩家 / 总对战数。
            公开页，数据来自免鉴权的 GET /v1/landing；取不到就整段不渲染，
            首页不该因为一个接口挂掉而变成半张脸。 */
        }
        {landing
          ? (
            <section
              {...tm('A.landing-data')}
              className='mx-auto w-full max-w-5xl space-y-10 pb-16'
            >
              {landing.excerpt
                ? (
                  <div {...tm('A.excerpt')}>
                    <h2 className='text-sm font-semibold tracking-[0.14em] text-(--foreground-muted) uppercase'>
                      {t('真实对局节选')}
                    </h2>
                    {language === 'en' && (
                      <p className='mt-1 text-xs text-(--foreground-subtle)'>
                        This excerpt appears in its original language.
                      </p>
                    )}
                    <div className='ph-no-capture mt-3 space-y-2 rounded-2xl border border-[rgba(255,255,255,0.08)] bg-white/2 px-5 py-4'>
                      {landing.excerpt.turns.map((turn, index) => (
                        <p
                          key={index}
                          className='text-sm leading-7 text-(--foreground-subtle)'
                        >
                          <span className='mr-2 font-semibold text-white'>
                            {t(turn.speaker)}
                          </span>
                          {turn.text}
                        </p>
                      ))}
                      <p className='pt-1 text-xs text-(--foreground-muted)'>
                        {t(
                          '节选自《{0}》· 对局 #{1}',
                          t(landing.excerpt.scenarioTitle),
                          landing
                            .excerpt.matchID,
                        )}
                      </p>
                    </div>
                  </div>
                )
                : null}

              <div className='grid gap-8 md:grid-cols-3'>
                {landing.demoMatches.length > 0
                  ? (
                    <div {...tm('A.demo-matches')}>
                      <h2 className='text-sm font-semibold tracking-[0.14em] text-(--foreground-muted) uppercase'>
                        {t('示范对局')}
                      </h2>
                      <ul className='mt-3 space-y-2'>
                        {landing.demoMatches.map((demo) => (
                          <li key={demo.matchID}>
                            <Link
                              {...tm('A.demo-match-link')}
                              to={`/matches/${demo.matchID}`}
                              className='text-sm text-(--accent) hover:underline'
                            >
                              {t(
                                '{0} · 对局 #{1}',
                                t(demo.scenarioTitle),
                                demo.matchID,
                              )}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )
                  : null}

                {landing.topPlayers.length > 0
                  ? (
                    <div {...tm('A.top-players')}>
                      <h2 className='text-sm font-semibold tracking-[0.14em] text-(--foreground-muted) uppercase'>
                        {t('顶尖玩家')}
                      </h2>
                      <ol className='mt-3 space-y-1.5'>
                        {landing.topPlayers.map((player, index) => (
                          <li
                            key={player.displayName}
                            {...tm('A.top-player-row')}
                            className='flex items-center justify-between text-sm text-(--foreground-subtle)'
                          >
                            <span>
                              <span className='mr-2 tabular-nums text-(--foreground-muted)'>
                                {index + 1}
                              </span>
                              <span className='ph-no-capture'>
                                {player.displayName}
                              </span>
                            </span>
                            <span className='tabular-nums'>
                              {t('{0} 胜', player.wins)}
                            </span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )
                  : null}

                <div {...tm('A.total-battles')}>
                  <h2 className='text-sm font-semibold tracking-[0.14em] text-(--foreground-muted) uppercase'>
                    {t('总对战数')}
                  </h2>
                  <p
                    {...tm('A.total-battles-count')}
                    data-testid='landing-total-battles'
                    className='mt-3 text-[2.5rem] font-black leading-none tracking-[-0.04em] text-white tabular-nums'
                  >
                    {landing.totalBattles}
                  </p>
                  <p
                    {...tm('A.total-battles-caption')}
                    className='mt-2 text-xs text-(--foreground-muted)'
                  >
                    {t('已完成并计分的对局')}
                  </p>
                </div>
              </div>
            </section>
          )
          : null}

        <footer {...tm('A.footer')} className='py-4'>
          <IcpRecord />
        </footer>
      </div>
    </div>
  )
}
