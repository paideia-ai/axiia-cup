import { useTranslate } from '../i18n/language'
import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'

import { Button } from '../components/ui/button'
import { Card, CardContent } from '../components/ui/card'
import { Input } from '../components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs'
import { IcpRecord } from '../components/layout/icp-record'
import { PhoneAuthForm } from '../components/auth/phone-form'
import { useAuth } from '../context/auth'
import { loginReturnPath } from '../lib/login-return'
import { authUrl } from '../lib/auth-url'
import { tm } from '../testmode/mark'

export function LoginPage() {
  const t = useTranslate()

  const navigate = useNavigate()
  const location = useLocation()
  const { login } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const returnPath = loginReturnPath(location.search)

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)
    setIsSubmitting(true)
    try {
      await login({ email, password })
      navigate(returnPath, { replace: true })
    } catch (submissionError) {
      setError(
        submissionError instanceof Error ? submissionError.message : '登录失败',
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
            {...tm('B.page-title')}
          >
            {t('登录')}
          </h1>
          <Card {...tm('B.auth-card')}>
            <CardContent className='pt-5'>
              <Tabs defaultValue='email'>
                <TabsList className='mb-4'>
                  <TabsTrigger value='phone'>{t('手机号')}</TabsTrigger>
                  <TabsTrigger value='email'>{t('邮箱')}</TabsTrigger>
                </TabsList>
                <TabsContent value='phone'>
                  <PhoneAuthForm
                    onDone={() => navigate(returnPath, { replace: true })}
                    withInvite={false}
                  />
                </TabsContent>
                <TabsContent value='email'>
                  <form
                    className='space-y-4'
                    onSubmit={handleSubmit}
                    {...tm('B.form')}
                  >
                    <label className='block space-y-1.5 text-sm text-(--foreground-subtle)'>
                      <span>{t('邮箱')}</span>
                      <Input
                        autoComplete='email'
                        name='email'
                        {...tm('B.email-input')}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder='you@example.com'
                        type='email'
                        value={email}
                      />
                    </label>
                    <label className='block space-y-1.5 text-sm text-(--foreground-subtle)'>
                      <span>{t('密码')}</span>
                      <Input
                        autoComplete='current-password'
                        name='password'
                        {...tm('B.password-input')}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder='••••••••'
                        type='password'
                        value={password}
                      />
                    </label>
                    {error
                      ? (
                        <p
                          className='text-sm text-(--accent)'
                          {...tm('B.error')}
                        >
                          {t(error)}
                        </p>
                      )
                      : null}
                    <Button
                      className='w-full'
                      disabled={isSubmitting}
                      type='submit'
                      data-track='login-submit'
                      {...tm('B.submit-button')}
                    >
                      {t(isSubmitting ? '登录中…' : '登录')}
                    </Button>
                  </form>
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>
          <p className='text-center text-sm text-(--foreground-muted)'>
            {t('还没有账户？')}{' '}
            <Link
              to={authUrl('/register', location.search)}
              className='text-(--accent)'
              {...tm('B.register-link')}
            >
              {t('去注册')}
            </Link>
          </p>
        </div>
      </div>
      <IcpRecord className='mt-8' />
    </div>
  )
}
