import { useTranslate } from '../../i18n/language'
import { NavigationActivity } from '../page-loading'
import { prefetchNavigation } from '../../lib/prefetch-navigation'
import {
  Bot,
  History,
  LayoutDashboard,
  Shield,
  Swords,
  UserRound,
} from 'lucide-react'
import type { PropsWithChildren, SyntheticEvent } from 'react'
import {
  Link,
  matchPath,
  NavLink,
  useLocation,
  useNavigate,
} from 'react-router-dom'

import { useAuth } from '../../context/auth'
import { cn } from '../../lib/cn'
import { protectedLoginUrl } from '../../lib/login-return'
import { BattleStrip } from '../battle-strip'
import { PointsIndicator } from '../rewards'
import { SoundToggle } from '../sound-controls'
import { Button } from '../ui/button'
import { BellIndicator } from './bell'
import { IcpRecord } from './icp-record'
import { tm } from '../../testmode/mark'

// 一级导航（#73/#74）：历史在最右；移动端底栏与桌面顶栏同一份清单。
const navigation = [
  { to: '/scenarios', label: '场景', icon: LayoutDashboard },
  { to: '/my-agents', label: '我的智能体', icon: Bot },
  { to: '/sortie', label: '天梯', icon: Swords },
  { to: '/matches', label: '历史', icon: History },
]

const COMMIT_SHA = (import.meta.env.VITE_COMMIT_SHA as string | undefined) ??
  'dev'

export function AppShell({ children }: PropsWithChildren) {
  const t = useTranslate()

  const { account, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const { pathname } = location
  const showBattleStrip = account &&
    !/^\/(?:admin|express)(?:\/|$)/.test(pathname)
  const navigationItems = !account
    ? navigation.filter((item) => item.to === '/scenarios')
    : account.isAdmin
    ? [...navigation, { to: '/admin', label: '管理面板', icon: Shield }]
    : navigation
  const prefetch = (event: SyntheticEvent) => {
    if (!(event.target instanceof Element)) return
    const anchor = event.target.closest('a[href]')
    if (
      !(anchor instanceof HTMLAnchorElement) ||
      anchor.origin !== locationOrigin()
    ) return
    if (
      'relatedTarget' in event && event.relatedTarget instanceof Node &&
      anchor.contains(event.relatedTarget)
    ) return
    prefetchNavigation(anchor.pathname, !!account)
  }
  const contentWidth = 'max-w-[1040px]'
  // Participant identities are standalone, regardless of their URL prefix.
  const standaloneIdentity = [
    '/scenarios/:scenarioId/npcs/:presetKey',
    '/agents/:agentId/identity',
  ].some((path) => matchPath(path, pathname))
  const navigationActive = (to: string) =>
    !standaloneIdentity &&
    (to === '/my-agents'
      ? pathname === '/my-agents' || pathname.startsWith('/agents/')
      : pathname === to || pathname.startsWith(`${to}/`))

  return (
    <div
      className='flex min-h-dvh flex-col bg-(--background)'
      onPointerOver={prefetch}
      onFocus={prefetch}
      onPointerDown={prefetch}
    >
      <header
        {...tm('NAV.header')}
        className='shell-glass shell-header sticky top-0 z-20'
      >
        {/* Keep the compact 48px navigation above the glass surface. */}
        <div
          className={`relative mx-auto flex h-12 w-full ${contentWidth} items-center gap-2 px-4 sm:gap-3 sm:px-6`}
        >
          <NavLink
            {...tm('NAV.logo')}
            to='/scenarios'
            aria-label='AXIIA CUP'
            className='shell-logo shrink-0 text-sm font-black tracking-[0.12em] text-(--accent) lg:mr-4 sm:tracking-[0.24em]'
          >
            AXIIA<span className='hidden sm:ml-1 sm:inline'>CUP</span>
          </NavLink>
          <nav
            {...tm('NAV.desktop-nav')}
            className='hidden items-center gap-1 md:flex'
          >
            {navigationItems.map((item) => {
              const active = navigationActive(item.to)
              return (
                <Link
                  key={item.to}
                  {...tm('NAV.nav-link')}
                  to={item.to}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'shell-nav-link inline-flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-medium whitespace-nowrap text-(--foreground-subtle) lg:px-3',
                    active && 'text-(--foreground)',
                  )}
                >
                  <item.icon className='hidden h-4 w-4 lg:block' />
                  {t(item.label)}
                </Link>
              )
            })}
          </nav>
          <div className='shell-actions ml-auto flex min-w-0 items-center gap-0 sm:gap-1 lg:gap-2'>
            {account
              ? (
                <>
                  <PointsIndicator />
                  <SoundToggle />
                  <BellIndicator />
                  <NavLink
                    {...tm('NAV.settings-link')}
                    to='/settings'
                    aria-label={t('账户设置')}
                    className={({ isActive }) =>
                      cn(
                        'inline-flex min-w-0 items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-medium text-(--foreground-subtle)',
                        isActive && 'text-(--foreground)',
                      )}
                  >
                    <UserRound className='h-4 w-4 shrink-0' />
                    <span className='ph-no-capture hidden max-w-24 truncate sm:inline md:hidden lg:inline'>
                      {account.displayName}
                    </span>
                  </NavLink>
                  <Button
                    {...tm('NAV.logout-button')}
                    data-testid='logout'
                    data-track='logout'
                    size='sm'
                    variant='secondary'
                    onClick={() => {
                      void logout().then(() => navigate('/', { replace: true }))
                    }}
                  >
                    {t('退出')}
                  </Button>
                </>
              )
              : (
                <Link
                  to={protectedLoginUrl(location)}
                  className='rounded-md px-3 py-1.5 text-sm font-medium text-(--foreground-subtle) transition hover:text-(--foreground)'
                >
                  {t('登录')}
                </Link>
              )}
          </div>
        </div>
        <NavigationActivity />
      </header>
      <main
        className={`app-main mx-auto flex w-full ${contentWidth} flex-1 flex-col gap-6 px-4 py-8 pb-24 sm:px-6 md:pb-8`}
      >
        {showBattleStrip ? <BattleStrip key={account.id} /> : null}
        {children}
      </main>
      <footer
        {...tm('NAV.footer')}
        className='hidden border-t border-(--border-soft) py-4 md:block'
      >
        <div
          className={`mx-auto flex w-full ${contentWidth} items-center justify-between gap-3 px-4 sm:px-6`}
        >
          <IcpRecord />
          <code
            {...tm('NAV.build-sha')}
            className='text-[10px] text-(--foreground-muted)'
          >
            build {COMMIT_SHA}
          </code>
        </div>
      </footer>
      <nav
        {...tm('NAV.mobile-nav')}
        className='shell-glass shell-mobile-nav fixed inset-x-0 bottom-0 z-20 flex items-center justify-around md:hidden'
      >
        {navigationItems.map((item) => {
          const active = navigationActive(item.to)
          return (
            <Link
              key={item.to}
              {...tm('NAV.mobile-nav-link')}
              to={item.to}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'shell-mobile-link flex flex-1 flex-col items-center gap-1 py-2 text-[10px] font-medium text-(--foreground-muted)',
                active && 'text-(--accent)',
                item.to === '/sortie' && active && 'font-bold',
              )}
            >
              <span
                className={cn(
                  'shell-mobile-icon inline-flex h-7 w-12 items-center justify-center rounded-full',
                  item.to === '/sortie' &&
                    '!h-11 !w-11 -mt-4 shadow-[0_0_0_4px_var(--background)]',
                  item.to === '/sortie' && !active &&
                    '!bg-[#303030] text-[#ddd]',
                  item.to === '/sortie' && active &&
                    '!bg-(--accent) text-white',
                )}
              >
                <item.icon
                  className={cn(
                    'h-5 w-5',
                    item.to === '/sortie' && 'h-[23px] w-[23px]',
                  )}
                />
              </span>
              {t(item.label)}
            </Link>
          )
        })}
      </nav>
    </div>
  )
}

function locationOrigin() {
  return globalThis.location.origin
}
