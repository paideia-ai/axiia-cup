import { useTranslate } from '../i18n/language'
import { useState } from 'react'
import { Link } from 'react-router-dom'

import { admin } from '../api/client'
import { Badge } from '../components/ui/badge'
import { Button } from '../components/ui/button'
import { Card, CardContent } from '../components/ui/card'
import { Input } from '../components/ui/input'
import { useAuth } from '../context/auth'
import { messageOf, useAsync } from '../lib/use-async'
import { tm } from '../testmode/mark'

function statusTone(status: string) {
  if (status === 'live') return 'success' as const
  if (status === 'retired') return 'info' as const
  return 'warning' as const
}

function SlotsCard() {
  const t = useTranslate()

  const { data, error, loading } = useAsync(() => admin.slots(), [])

  return (
    <Card {...tm('ADM.slots-card')}>
      <CardContent className='space-y-3 pt-5'>
        <h2 className='text-sm font-semibold text-(--foreground)'>
          {t('场景槽位')}
        </h2>
        {loading && !data
          ? (
            <p
              {...tm('ADM.slots-loading')}
              className='text-sm text-(--foreground-subtle)'
            >
              {t('加载中…')}
            </p>
          )
          : error
          ? (
            <p {...tm('ADM.slots-error')} className='text-sm text-(--accent)'>
              {t(error)}
            </p>
          )
          : data && data.slots.length === 0
          ? (
            <p
              {...tm('ADM.slots-empty')}
              className='text-sm text-(--foreground-subtle)'
            >
              {t('暂无槽位。')}
            </p>
          )
          : (
            <div className='overflow-x-auto'>
              <table
                {...tm('ADM.slots-table')}
                className='w-full min-w-[36rem] text-left text-sm'
              >
                <thead className='text-xs text-(--foreground-muted)'>
                  <tr>
                    <th className='py-2 pr-3 font-medium'>ID</th>
                    <th className='py-2 pr-3 font-medium'>{t('标题')}</th>
                    <th className='py-2 pr-3 font-medium'>{t('状态')}</th>
                    <th className='py-2 font-medium'>{t('脚本')}</th>
                  </tr>
                </thead>
                <tbody className='divide-y divide-(--border-soft)'>
                  {data?.slots.map((slot) => (
                    <tr key={slot.id} {...tm('ADM.slot-row')}>
                      <td className='py-2.5 pr-3'>
                        <Link
                          {...tm('ADM.slot-link')}
                          to={`/admin/slots/${encodeURIComponent(slot.id)}`}
                          className='font-mono text-xs text-(--accent)'
                        >
                          {slot.id}
                        </Link>
                      </td>
                      <td className='py-2.5 pr-3 text-(--foreground)'>
                        {t(slot.title)}
                      </td>
                      <td className='py-2.5 pr-3'>
                        <Badge
                          tone={statusTone(slot.status)}
                          {...tm('ADM.slot-status-badge')}
                        >
                          {t(slot.status)}
                        </Badge>
                      </td>
                      <td
                        {...tm('ADM.slot-script-sha')}
                        className='py-2.5 font-mono text-xs text-(--foreground-muted)'
                      >
                        {t(slot.scriptSHA.slice(0, 12))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
      </CardContent>
    </Card>
  )
}

function RegistrationCodeCard() {
  const t = useTranslate()

  const [code, setCode] = useState('')
  const [uses, setUses] = useState('10')
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setStatus(null)
    setError(null)
    try {
      await admin.createRegistrationCode({ code, uses: Number(uses) })
      setStatus(`注册码 ${code} 已创建（${uses} 次）`)
      setCode('')
    } catch (cause) {
      setError(messageOf(cause, '创建失败'))
    }
  }

  return (
    <Card {...tm('ADM.registration-code-card')}>
      <CardContent className='space-y-3 pt-5'>
        <h2 className='text-sm font-semibold text-(--foreground)'>
          {t('注册码')}
        </h2>
        <form className='flex flex-wrap items-end gap-3' onSubmit={submit}>
          <label className='space-y-1.5 text-sm text-(--foreground-subtle)'>
            <span className='block'>{t('注册码')}</span>
            <Input
              {...tm('ADM.registration-code-input')}
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </label>
          <label className='space-y-1.5 text-sm text-(--foreground-subtle)'>
            <span className='block'>{t('可用次数')}</span>
            <Input
              {...tm('ADM.registration-code-uses-input')}
              className='w-28'
              type='number'
              value={uses}
              onChange={(e) => setUses(e.target.value)}
            />
          </label>
          <Button
            type='submit'
            disabled={!code.trim()}
            {...tm('ADM.registration-code-create-button')}
          >
            {t('创建')}
          </Button>
        </form>
        {status
          ? (
            <p
              {...tm('ADM.registration-code-notice')}
              className='ph-no-capture text-sm text-(--success)'
            >
              {t(status)}
            </p>
          )
          : null}
        {error
          ? (
            <p
              {...tm('ADM.registration-code-error')}
              className='text-sm text-(--accent)'
            >
              {t(error)}
            </p>
          )
          : null}
      </CardContent>
    </Card>
  )
}

export function AdminPage() {
  const t = useTranslate()

  const { elevated } = useAuth()

  return (
    <div className='space-y-6'>
      <h1
        {...tm('ADM.page-title')}
        className='text-2xl font-black tracking-tight text-(--foreground)'
      >
        {t('管理面板')}
      </h1>

      {!elevated
        ? (
          <Card {...tm('ADM.elevation-notice')}>
            <CardContent className='pt-5 text-sm text-(--foreground-subtle)'>
              {t('管理操作需要先提权。前往')}{' '}
              <Link
                {...tm('ADM.elevation-settings-link')}
                to='/settings'
                className='text-(--accent)'
              >
                {t('账户设置')}
              </Link>{' '}
              {t('输入 TOTP 验证码。')}
            </CardContent>
          </Card>
        )
        : (
          <>
            <SlotsCard />
            <RegistrationCodeCard />
          </>
        )}
    </div>
  )
}
