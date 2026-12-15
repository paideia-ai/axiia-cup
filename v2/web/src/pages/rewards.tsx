import { useTranslate } from '../i18n/language'
import { Link } from 'react-router-dom'

import { Button } from '../components/ui/button'
import { Card, CardContent } from '../components/ui/card'
import { useRewards } from '../context/rewards'

export function RewardsPage() {
  const t = useTranslate()

  const state = useRewards()
  const wallet = state?.wallet
  return (
    <div className='max-w-2xl space-y-6' data-spec='U18-C18'>
      <div>
        <h1 className='text-2xl font-black tracking-tight text-(--foreground)'>
          {t('积分与奖励')}
        </h1>
        <p className='mt-2 text-sm text-(--foreground-subtle)'>
          {t('每日补充，出战消耗，胜利后亲手领取返还。')}
        </p>
      </div>
      <div className='flex items-center gap-3'>
        <Button
          variant='secondary'
          disabled={state?.loading}
          onClick={state?.refresh}
        >
          {t('刷新积分')}
        </Button>
        {state?.error
          ? (
            <p role='alert' className='text-sm text-(--warning)'>
              {t(state.error)}
            </p>
          )
          : null}
        {state?.loading && !wallet
          ? <p role='status'>{t('正在加载积分…')}</p>
          : null}
      </div>
      {wallet
        ? (
          <>
            <Card>
              <CardContent className='space-y-4 pt-5'>
                <div>
                  <p className='text-sm text-(--foreground-subtle)'>
                    {t(state?.error ? '上次更新余额' : '可用积分')}
                  </p>
                  <p className='mt-1 text-4xl font-black tabular-nums text-(--foreground)'>
                    {wallet.balance.toLocaleString('zh-CN')}
                  </p>
                </div>
                <dl className='grid gap-2 text-sm text-(--foreground-subtle)'>
                  <div className='flex justify-between gap-3'>
                    <dt>{t('每日补充')}</dt>
                    <dd>{t('{0} 积分', wallet.dailyAllowance)}</dd>
                  </div>
                  <div className='flex justify-between gap-3'>
                    <dt>{t('每场基础消耗')}</dt>
                    <dd>{t('{0} 积分', wallet.battleCost)}</dd>
                  </div>
                  <div className='flex justify-between gap-3'>
                    <dt>{t('NPC 胜利返还')}</dt>
                    <dd>{wallet.pveWinRefundPercent}%</dd>
                  </div>
                  <div className='flex justify-between gap-3'>
                    <dt>{t('玩家对战胜利返还')}</dt>
                    <dd>{wallet.pvpWinRefundPercent}%</dd>
                  </div>
                </dl>
                <p className='text-xs leading-relaxed text-(--foreground-subtle)'>
                  {t(
                    '北京时间每日 00:00 后首次访问补充当日积分，余额保留；未访问日不补发。每日额度相当于 {0} 场基础消耗，可跨场景使用。尝试不同角色，可以让积分玩得更久；每次出战前显示本次消耗。每次玩家约战只打一场，由发起人支付积分，并在获胜后主动领取返还；被挑战方不扣积分，也没有胜利返还。自打不返还胜利积分，运行失败自动退回该场消耗。',
                    wallet.dailyRuns,
                  )}
                </p>
                <p className='text-xs text-(--foreground-subtle)'>
                  {t(
                    '积分仅用于对战，不支持购买、转账或提现。出战次数由积分决定，并发上限与玩家约战解锁条件仍适用。',
                  )}
                </p>
              </CardContent>
            </Card>
            <section className='space-y-3' aria-labelledby='claimable-title'>
              <h2
                id='claimable-title'
                className='font-semibold text-(--foreground)'
              >
                {t('待领取奖励')}
              </h2>
              {wallet.claimableRewards.length === 0
                ? (
                  <p className='text-sm text-(--foreground-subtle)'>
                    {t('暂无待领取奖励。赢下一场后，来战报领取积分。')}
                  </p>
                )
                : (
                  <ul className='space-y-2'>
                    {wallet.claimableRewards.map((reward) => (
                      <li
                        key={reward.matchID}
                        className='flex flex-wrap items-center justify-between gap-2 rounded-lg border border-(--border-soft) px-4 py-3 text-sm text-(--foreground)'
                      >
                        <span>
                          {t(
                            '对战 #{0} · {1} · +{2} 积分',
                            reward.matchID,
                            reward.kind.toUpperCase(),
                            reward.points,
                          )}
                        </span>
                        <Link
                          className='text-(--accent) underline underline-offset-2'
                          to={`/matches/${reward.matchID}`}
                        >
                          {t('查看战报并领取')}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
            </section>
          </>
        )
        : null}
    </div>
  )
}
