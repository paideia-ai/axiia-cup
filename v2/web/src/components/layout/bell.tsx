import { useTranslate } from '../../i18n/language'
import { Bell } from 'lucide-react'
import { NavLink } from 'react-router-dom'

import { useBell } from '../../api/sse'
import { cn } from '../../lib/cn'
import { tm } from '../../testmode/mark'

export function BellIndicator() {
  const t = useTranslate()

  const unreadCount = useBell(true)

  return (
    <NavLink
      {...tm('NAV.bell')}
      to='/notifications'
      aria-label={t('通知')}
      className={({ isActive }) =>
        cn(
          'relative inline-flex h-9 w-9 items-center justify-center rounded-full text-(--foreground-subtle) transition hover:bg-white/6 hover:text-(--foreground)',
          isActive && 'bg-white/8 text-(--foreground)',
        )}
    >
      <Bell className='h-4 w-4' />
      {/* #72 顶栏降噪（mock V30）：数字角标改小圆点，数量进 aria */}
      {unreadCount > 0
        ? (
          <span
            {...tm('NAV.bell-unread-dot')}
            aria-label={t('{0} 条未读', unreadCount)}
            className='absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-(--accent)'
          />
        )
        : null}
    </NavLink>
  )
}
