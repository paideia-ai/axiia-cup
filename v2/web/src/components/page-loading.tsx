import { useTranslate } from '../i18n/language'
import type { HTMLAttributes } from 'react'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { useIsFetching } from '@tanstack/react-query'

import { useScrollPending } from '../context/navigation-memory'
import { navigationCache } from '../lib/navigation-cache'
import { canRetainPageData } from '../lib/use-page-query'

// Only signal a noticeable wait. Data is shown immediately when it arrives;
// there is deliberately no minimum animation duration.
const LOADING_FEEDBACK_DELAY_MS = 350

export function PageLoading(
  { variant = 'list', ...props }: HTMLAttributes<HTMLDivElement> & {
    variant?: 'cards' | 'list' | 'detail'
  },
) {
  const t = useTranslate()

  // Wait for actual page content, but never hold cached content for a refresh.
  useScrollPending(true)
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), LOADING_FEEDBACK_DELAY_MS)
    return () => clearTimeout(timer)
  }, [])
  return (
    <div
      {...props}
      className={`page-loading page-loading--${variant}`}
      role='status'
      aria-label={t('正在加载内容')}
      data-visible={visible || undefined}
    >
      <span className='sr-only'>{t('加载中…')}</span>
      <div className='page-loading-shapes' aria-hidden='true'>
        {Array.from({
          length: variant === 'cards' ? 4 : variant === 'detail' ? 2 : 5,
        }, (_, index) => (
          <div className='page-loading-block' key={index}>
            <span />
            <span />
            <span />
            {variant === 'cards' && (
              <>
                <span />
                <span />
                <span />
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

const subscribe = (listener: () => void) =>
  navigationCache.getQueryCache().subscribe(listener)
const failedRefreshes = () =>
  navigationCache.getQueryCache().getAll().filter((query) =>
    query.isActive() && query.state.data !== undefined &&
    query.state.status === 'error' && canRetainPageData(query.state.error)
  )
const failureSnapshot = () =>
  failedRefreshes().map((query) => query.queryHash).sort().join('|')

export function NavigationActivity() {
  const t = useTranslate()

  const fetchingCount = useIsFetching({ type: 'active' }, navigationCache)
  const fetching = fetchingCount > 0
  const failures = useSyncExternalStore(
    subscribe,
    failureSnapshot,
    failureSnapshot,
  )
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    if (!fetching) {
      setVisible(false)
      return
    }
    const timer = setTimeout(() => setVisible(true), LOADING_FEEDBACK_DELAY_MS)
    return () => clearTimeout(timer)
  }, [fetching])
  return (
    <>
      {fetching && visible && (
        <div
          className='navigation-activity'
          role='progressbar'
          aria-label={t('正在更新内容')}
        />
      )}
      {failures && (
        <div className='navigation-refresh-error' role='status'>
          {t('更新暂时失败，当前显示上次内容。')}
          <button
            type='button'
            onClick={() => {
              for (const query of failedRefreshes()) {
                void navigationCache.refetchQueries({
                  queryKey: query.queryKey,
                  exact: true,
                })
              }
            }}
          >
            {t('重试')}
          </button>
        </div>
      )}
    </>
  )
}
