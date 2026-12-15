import { useTranslate } from '../../i18n/language'
import { useState } from 'react'

import { ApiError, auth } from '../../api/client'
import type { MeResponse } from '../../api/types'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { useAuth } from '../../context/auth'
import { track } from '../../lib/analytics'
import { useCooldown } from '../../lib/cooldown'
import { messageOf } from '../../lib/use-async'
import { tm } from '../../testmode/mark'

type Props = {
  onDone: (me: MeResponse, wasRegistered: boolean) => void
  // 注册页要注册码与昵称；登录页只要号码与验证码。
  withInvite: boolean
  initialInviteCode?: string
}

export function PhoneAuthForm({
  onDone,
  withInvite,
  initialInviteCode = '',
}: Props) {
  const t = useTranslate()

  const { verifyPhone } = useAuth()
  const cooldown = useCooldown()
  const [phone, setPhone] = useState('')
  const [inviteCode, setInviteCode] = useState(() =>
    withInvite ? initialInviteCode : ''
  )
  const [displayName, setDisplayName] = useState('')
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(false)
  const [needsName, setNeedsName] = useState(withInvite)
  const [wasRegistered, setWasRegistered] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isBusy, setIsBusy] = useState(false)

  // 登录页不带注册码，服务端对未注册号码的 403 invalid_code 只可能是「没有账户」。
  const unregistered = (cause: unknown) =>
    !withInvite && cause instanceof ApiError && cause.code === 'invalid_code'

  const send = async () => {
    setError(null)
    setIsBusy(true)
    try {
      const outcome = await auth.sendPhoneCode({
        phone,
        inviteCode: inviteCode || null,
      })
      setNeedsName(!outcome.registered)
      setWasRegistered(outcome.registered)
      setSent(true)
      cooldown.start()
    } catch (cause) {
      // Retry-After 是服务端为这个号算出的预算；照它起倒计时，才不会怂恿一次
      // 注定被拒的重发。
      if (cause instanceof ApiError && cause.retryAfter) {
        cooldown.start(cause.retryAfter)
      }
      setError(
        unregistered(cause)
          ? '该手机号尚未注册，请先去注册'
          : messageOf(cause, '验证码发送失败'),
      )
    } finally {
      setIsBusy(false)
    }
  }

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)
    setIsBusy(true)
    try {
      const me = await verifyPhone({
        phone,
        code,
        displayName: needsName ? displayName : null,
      })
      // One verify either signs in or opens the account; sendPhoneCode said which.
      track(wasRegistered ? 'logged_in' : 'signed_up', { method: 'phone' })
      onDone(me, wasRegistered)
    } catch (cause) {
      setError(messageOf(cause, '验证失败'))
    } finally {
      setIsBusy(false)
    }
  }

  return (
    <form className='space-y-4' onSubmit={submit} {...tm('B.phone-form')}>
      {withInvite
        ? (
          <label className='block space-y-1.5 text-sm text-(--foreground-subtle)'>
            <span>{t('注册码')}</span>
            <Input
              name='inviteCode'
              {...tm('B.phone-invite-input')}
              onChange={(e) => setInviteCode(e.target.value)}
              placeholder={t('邀请注册码')}
              value={inviteCode}
            />
            <span className='text-xs text-(--foreground-muted)'>
              {t('从群聊或活动页面获取')}
            </span>
          </label>
        )
        : null}
      <label className='block space-y-1.5 text-sm text-(--foreground-subtle)'>
        <span>{t('手机号')}</span>
        <div className='flex gap-2'>
          <Input
            autoComplete='tel'
            inputMode='numeric'
            name='phone'
            {...tm('B.phone-input')}
            onChange={(e) => setPhone(e.target.value)}
            placeholder={t('中国大陆手机号')}
            value={phone}
          />
          <Button
            className='shrink-0'
            disabled={isBusy || cooldown.remaining > 0 || phone.length < 11}
            onClick={send}
            type='button'
            variant='secondary'
            {...tm('B.send-code-button')}
          >
            {t(
              cooldown.remaining > 0 ? `${cooldown.remaining}s` : '发送验证码',
            )}
          </Button>
        </div>
      </label>
      {sent
        ? (
          <>
            <label className='block space-y-1.5 text-sm text-(--foreground-subtle)'>
              <span>{t('验证码')}</span>
              <Input
                autoComplete='one-time-code'
                inputMode='numeric'
                maxLength={6}
                name='code'
                {...tm('B.sms-code-input')}
                onChange={(e) => setCode(e.target.value)}
                placeholder={t('6 位数字')}
                value={code}
              />
            </label>
            {needsName
              ? (
                <label className='block space-y-1.5 text-sm text-(--foreground-subtle)'>
                  <span>{t('昵称')}</span>
                  <Input
                    name='displayName'
                    {...tm('B.phone-name-input')}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder={t('你的名字')}
                    value={displayName}
                  />
                </label>
              )
              : null}
          </>
        )
        : null}
      {error
        ? (
          <p className='text-sm text-(--accent)' {...tm('B.phone-error')}>
            {t(error)}
          </p>
        )
        : null}
      <Button
        className='w-full'
        disabled={isBusy || !sent || code.length < 6}
        type='submit'
        data-track={needsName ? 'phone-signup-submit' : 'phone-login-submit'}
        {...tm('B.phone-submit-button')}
      >
        {t(isBusy ? '处理中…' : needsName ? '创建账户' : '登录')}
      </Button>
    </form>
  )
}
