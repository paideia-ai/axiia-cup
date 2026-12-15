import { useTranslate } from '../../i18n/language'
import { useState } from 'react'

import { ApiError, auth } from '../../api/client'
import { Button } from '../ui/button'
import { Card, CardContent } from '../ui/card'
import { Input } from '../ui/input'
import { useAuth } from '../../context/auth'
import { useCooldown } from '../../lib/cooldown'
import { messageOf } from '../../lib/use-async'
import { tm } from '../../testmode/mark'

export function BindPhoneCard() {
  const t = useTranslate()

  const { account, bindPhone } = useAuth()
  const cooldown = useCooldown()
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (!account) return null

  const send = async () => {
    setError(null)
    setBusy(true)
    try {
      await auth.sendBindCode({ phone })
      setSent(true)
      cooldown.start()
    } catch (cause) {
      // Retry-After 是服务端为这个号算出的预算，照它走才不会怂恿一次注定
      // 被拒的重发。
      if (cause instanceof ApiError && cause.retryAfter) {
        cooldown.start(cause.retryAfter)
      }
      setError(messageOf(cause, '验证码发送失败'))
    } finally {
      setBusy(false)
    }
  }

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)
    setBusy(true)
    try {
      await bindPhone({ phone, code })
      setPhone('')
      setCode('')
      setSent(false)
    } catch (cause) {
      setError(messageOf(cause, '绑定失败'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card {...tm('K.bind-phone-card')}>
      <CardContent className='space-y-3 pt-5'>
        <h2 className='text-sm font-semibold text-(--foreground)'>
          {t(account.phone ? '更换手机号' : '绑定手机号')}
        </h2>
        <p className='text-xs text-(--foreground-muted)'>
          {t('绑定后可用手机号验证码登录。')}
        </p>
        <form className='space-y-3' onSubmit={submit}>
          <div className='flex gap-2'>
            <Input
              aria-label={t('手机号')}
              autoComplete='tel'
              inputMode='numeric'
              name='phone'
              {...tm('K.bind-phone-input')}
              onChange={(e) => setPhone(e.target.value)}
              placeholder={t('中国大陆手机号')}
              value={phone}
            />
            <Button
              className='shrink-0'
              disabled={busy || cooldown.remaining > 0 || phone.length < 11}
              {...tm('K.bind-send-code-button')}
              onClick={send}
              type='button'
              variant='secondary'
            >
              {t(
                cooldown.remaining > 0
                  ? `${cooldown.remaining}s`
                  : '发送验证码',
              )}
            </Button>
          </div>
          {sent
            ? (
              <Input
                aria-label={t('验证码')}
                autoComplete='one-time-code'
                inputMode='numeric'
                maxLength={6}
                name='code'
                {...tm('K.bind-code-input')}
                onChange={(e) => setCode(e.target.value)}
                placeholder={t('6 位验证码')}
                value={code}
              />
            )
            : null}
          {error
            ? (
              <p className='text-sm text-(--accent)' {...tm('K.bind-error')}>
                {t(error)}
              </p>
            )
            : null}
          <Button
            disabled={busy || !sent || code.length < 6}
            type='submit'
            {...tm('K.bind-submit-button')}
          >
            {t(busy ? '处理中…' : '确认绑定')}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
