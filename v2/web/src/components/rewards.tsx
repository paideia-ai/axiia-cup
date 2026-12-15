import { useTranslate } from '../i18n/language'
import { Coins, Gift } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

import { ApiError, rewards } from '../api/client'
import type { MatchRewardResponse } from '../api/types'
import { type BattleQuoteState, useRewards } from '../context/rewards'
import { refreshRewards } from '../lib/reward-events'
import {
  getSoundPreferences,
  playSound,
  prepareRewardSound,
} from '../lib/sound'
import { Button } from './ui/button'

export function PointsIndicator() {
  const t = useTranslate()

  const state = useRewards()
  if (!state || (state.unavailable && !state.wallet)) return null
  const balance = state.wallet?.balance
  const pending = balance == null && state.loading
  const label = balance != null
    ? `${balance} 积分，查看积分与奖励`
    : pending
    ? '积分加载中，查看积分与奖励'
    : '积分暂时无法加载，查看积分与奖励'
  return (
    <Link
      to='/rewards'
      aria-label={t(label)}
      aria-busy={pending || undefined}
      title={t(
        state.error
          ? balance == null ? state.error : '上次确认余额，刷新失败'
          : undefined,
      )}
      className='inline-flex shrink-0 items-center gap-1 rounded-full px-1 py-1.5 text-xs font-semibold text-(--foreground-subtle) hover:text-(--foreground) sm:px-2'
      data-spec='U18-C18'
    >
      <Coins aria-hidden className='h-4 w-4 shrink-0' />
      <span className='min-w-[5ch] text-right tabular-nums'>
        {balance == null ? '—' : balance.toLocaleString('zh-CN')}
      </span>
    </Link>
  )
}

export function BattleAvailabilityNotice(
  { quoteState }: { quoteState: BattleQuoteState },
) {
  const t = useTranslate()

  if (quoteState.loading) {
    return (
      <p role='status' className='mb-3 text-xs text-(--foreground-subtle)'>
        {t('正在确认对战资格…')}
      </p>
    )
  }
  if (quoteState.error) {
    return (
      <div
        className='mb-3 flex items-center justify-between gap-2 text-xs text-(--warning)'
        role='alert'
      >
        <span>{t('暂时无法开始对战，请重试。')}</span>
        <Button variant='secondary' size='sm' onClick={quoteState.retry}>
          {t('重试')}
        </Button>
      </div>
    )
  }
  return quoteState.blocked
    ? (
      <p role='status' className='mb-3 text-xs text-(--warning)'>
        {t('积分不足')}
      </p>
    )
    : null
}

// The caller keys this by account + match; no previous match's success can bleed
// into the next route. Eligibility and amount are always returned by the server.
export function RewardClaimCard({ matchID }: { matchID: number }) {
  const t = useTranslate()

  const walletState = useRewards()
  const [reward, setReward] = useState<MatchRewardResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [nonce, setNonce] = useState(0)
  const inFlight = useRef(false)
  const alive = useRef(true)
  const generation = useRef(0)

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  useEffect(() => {
    const current = ++generation.current
    void rewards.match(matchID).then((value) => {
      if (current !== generation.current) return
      setReward(value)
      setError(null)
    }).catch((cause: unknown) => {
      if (current !== generation.current) return
      if (cause instanceof ApiError && [403, 404, 405].includes(cause.status)) {
        return
      }
      setError('奖励加载失败，请重试')
    })
    return () => {
      generation.current++
    }
  }, [matchID, nonce])

  const claim = async () => {
    if (inFlight.current || reward?.status !== 'claimable') return
    const audioReady = prepareRewardSound()
    inFlight.current = true
    setBusy(true)
    setError(null)
    try {
      const result = await rewards.claim(matchID)
      if (!alive.current) return
      walletState?.applyClaim(result)
      refreshRewards()
      setReward({ ...reward, status: 'claimed' })
      if (!result.alreadyClaimed && result.creditedPoints > 0) {
        const preferences = getSoundPreferences()
        // Loading audio never delays the receipt or balance update. Only retain
        // a foreground, unmuted claim, and cancel it if preferences change.
        if (
          preferences.enabled && preferences.volume > 0 && !document.hidden &&
          document.hasFocus()
        ) {
          void audioReady.then((ready) => {
            if (
              ready && alive.current && getSoundPreferences() === preferences
            ) {
              playSound('reward', `reward:${matchID}`)
            }
          })
        }
      }
    } catch {
      if (alive.current) setError('领取未确认，请重试；同一奖励只会到账一次。')
    } finally {
      inFlight.current = false
      if (alive.current) setBusy(false)
    }
  }

  if (!reward && !error) return null
  if (reward?.status === 'ineligible' || reward?.status === 'pending') {
    return null
  }
  return (
    <section
      aria-label={t('胜利奖励')}
      className='flex flex-wrap items-center justify-between gap-3 rounded-xl border border-(--border) bg-(--surface) px-5 py-4'
      data-spec='U18-C17 U18-C19 U19-C10'
    >
      <div className='space-y-1'>
        <p className='flex items-center gap-2 text-sm font-semibold text-(--foreground)'>
          <Gift aria-hidden className='h-4 w-4 text-(--accent)' />
          {t('胜利奖励{0}', t(reward ? ` · ${reward.points} 积分` : ''))}
        </p>
        <p role='status' className='text-xs text-(--foreground-subtle)'>
          {t(
            reward?.status === 'claimed'
              ? `已领取 · +${reward.points} 积分`
              : '点击领取，将胜利化为下一场的机会。',
          )}
        </p>
        {error
          ? <p role='alert' className='text-sm text-(--warning)'>{t(error)}</p>
          : null}
      </div>
      {reward?.status === 'claimable'
        ? (
          <Button onClick={() => void claim()} disabled={busy}>
            {t(busy ? '领取中…' : '领取奖励')}
          </Button>
        )
        : !reward && error
        ? (
          <Button
            variant='secondary'
            onClick={() => setNonce((value) => value + 1)}
          >
            {t('重试')}
          </Button>
        )
        : null}
    </section>
  )
}
