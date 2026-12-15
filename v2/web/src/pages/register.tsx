import { useTranslate } from '../i18n/language'
import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'

import { Button } from '../components/ui/button'
import { Card, CardContent } from '../components/ui/card'
import { Input } from '../components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs'
import { IcpRecord } from '../components/layout/icp-record'
import { PhoneAuthForm } from '../components/auth/phone-form'
import type { MeResponse } from '../api/types'
import { useAuth } from '../context/auth'
import { tm } from '../testmode/mark'
import { loginReturnPath, registrationReturnPath } from '../lib/login-return'
import { authUrl, inviteFromSearch } from '../lib/auth-url'

export function RegisterPage() {
  const t = useTranslate()

  const navigate = useNavigate()
  const location = useLocation()
  const invite = inviteFromSearch(location.search)
  const { signup } = useAuth()
  const [code, setCode] = useState(() => invite)
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Only newly created accounts use first-battle onboarding. An existing
  // phone account may arrive here via a deep link and must keep its safe next.
  const landNewAccount = (me: MeResponse) => {
    navigate(
      registrationReturnPath(location.search, me.firstBattleDone === true),
      { replace: true },
    )
  }
  const landPhone = (me: MeResponse, wasRegistered: boolean) => {
    if (wasRegistered) {
      navigate(loginReturnPath(location.search), { replace: true })
    } else {
      landNewAccount(me)
    }
  }

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)
    setIsSubmitting(true)
    try {
      landNewAccount(
        await signup({
          code,
          displayName,
          email: email || null,
          password,
          phone: null,
        }),
      )
    } catch (submissionError) {
      setError(
        submissionError instanceof Error ? submissionError.message : '注册失败',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className='flex min-h-dvh flex-col px-4 py-6 sm:py-12'>
      <div className='flex flex-1 items-center justify-center'>
        <div className='w-full max-w-sm space-y-5'>
          <h1
            className='flex justify-center text-3xl font-black tracking-tight text-(--foreground)'
            {...tm('C.page-title')}
          >
            {t('注册')}
          </h1>
          <Card {...tm('C.auth-card')}>
            <CardContent className='pt-5'>
              <Tabs defaultValue='email'>
                <TabsList className='mb-4'>
                  <TabsTrigger value='phone'>{t('手机号')}</TabsTrigger>
                  <TabsTrigger value='email'>{t('邮箱')}</TabsTrigger>
                </TabsList>
                <TabsContent value='phone'>
                  <PhoneAuthForm
                    onDone={landPhone}
                    withInvite
                    initialInviteCode={invite}
                  />
                </TabsContent>
                <TabsContent value='email'>
                  <form
                    className='space-y-4'
                    onSubmit={handleSubmit}
                    {...tm('C.form')}
                  >
                    <label className='block space-y-1.5 text-sm text-(--foreground-subtle)'>
                      <span>{t('注册码')}</span>
                      <Input
                        name='code'
                        {...tm('C.code-input')}
                        onChange={(e) => setCode(e.target.value)}
                        placeholder={t('邀请注册码')}
                        value={code}
                      />
                      <span
                        className='text-xs text-(--foreground-muted)'
                        {...tm('C.code-hint')}
                      >
                        {t('从群聊或活动页面获取')}
                      </span>
                    </label>
                    <label className='block space-y-1.5 text-sm text-(--foreground-subtle)'>
                      <span>{t('昵称')}</span>
                      <Input
                        name='displayName'
                        {...tm('C.display-name-input')}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder={t('你的名字')}
                        value={displayName}
                      />
                    </label>
                    <label className='block space-y-1.5 text-sm text-(--foreground-subtle)'>
                      <span>{t('邮箱')}</span>
                      <Input
                        autoComplete='email'
                        name='email'
                        {...tm('C.email-input')}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder='you@example.com'
                        type='email'
                        value={email}
                      />
                    </label>
                    <label className='block space-y-1.5 text-sm text-(--foreground-subtle)'>
                      <span>{t('密码')}</span>
                      <Input
                        autoComplete='new-password'
                        name='password'
                        {...tm('C.password-input')}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={t('至少 8 位')}
                        type='password'
                        value={password}
                      />
                    </label>
                    {error
                      ? (
                        <p
                          className='text-sm text-(--accent)'
                          {...tm('C.error')}
                        >
                          {t(error)}
                        </p>
                      )
                      : null}
                    <Button
                      className='w-full'
                      disabled={isSubmitting}
                      type='submit'
                      data-track='signup-submit'
                      {...tm('C.submit-button')}
                    >
                      {t(isSubmitting ? '注册中…' : '创建账户')}
                    </Button>
                  </form>
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>
          <p className='text-center text-sm text-(--foreground-muted)'>
            {t('已有账户？')}{' '}
            <Link
              to={authUrl('/login', location.search)}
              className='text-(--accent)'
              {...tm('C.login-link')}
            >
              {t('去登录')}
            </Link>
          </p>
        </div>
      </div>
      <IcpRecord className='mt-8' />
    </div>
  )
}
