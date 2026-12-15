import { useTranslate } from '../i18n/language'
import { Archive, Award, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'

import { auth } from '../api/client'
import { Badge } from '../components/ui/badge'
import { Button } from '../components/ui/button'
import { Card, CardContent } from '../components/ui/card'
import { Input } from '../components/ui/input'
import { BindPhoneCard } from '../components/auth/bind-phone-card'
import { SoundControls } from '../components/sound-controls'
import { useAuth } from '../context/auth'
import { accountRejectCopy } from '../lib/reject-copy'
import { messageOf } from '../lib/use-async'
import { tm } from '../testmode/mark'

export function SettingsPage() {
  const t = useTranslate()

  const { account, elevated, elevate, updateProfile } = useAuth()

  // ── 个人资料：昵称就地编辑 ────────────────────────────────────────────────
  const [editingName, setEditingName] = useState(false)
  const [nameDraft, setNameDraft] = useState('')
  const [nameBusy, setNameBusy] = useState(false)
  const [nameError, setNameError] = useState<string | null>(null)
  const [nameSaved, setNameSaved] = useState(false)

  // ── 修改密码 ────────────────────────────────────────────────────────────
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [passwordBusy, setPasswordBusy] = useState(false)
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [passwordDone, setPasswordDone] = useState(false)

  // ── 管理员提权 ──────────────────────────────────────────────────────────
  const [code, setCode] = useState('')
  const [elevateError, setElevateError] = useState<string | null>(null)
  const [elevateBusy, setElevateBusy] = useState(false)

  if (!account) return null

  const trimmedDraft = nameDraft.trim()

  const startEditName = () => {
    setNameDraft(account.displayName)
    setNameError(null)
    setNameSaved(false)
    setEditingName(true)
  }

  const cancelEditName = () => {
    setEditingName(false)
    setNameError(null)
  }

  const submitName = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!trimmedDraft || trimmedDraft === account.displayName) return
    setNameError(null)
    setNameBusy(true)
    try {
      await updateProfile({ displayName: trimmedDraft })
      setEditingName(false)
      setNameSaved(true)
    } catch (cause) {
      setNameError(accountRejectCopy(cause, '保存失败'))
    } finally {
      setNameBusy(false)
    }
  }

  const submitPassword = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setPasswordDone(false)
    // 客户端先挡两类必错提交；其余（当前密码错、节流）留给服务端裁决。
    if (newPassword !== confirmPassword) {
      setPasswordError('两次输入的新密码不一致')
      return
    }
    if (newPassword.length < 8) {
      setPasswordError('新密码至少 8 位')
      return
    }
    setPasswordError(null)
    setPasswordBusy(true)
    try {
      await auth.changePassword({ current: currentPassword, new: newPassword })
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setPasswordDone(true)
    } catch (cause) {
      setPasswordError(accountRejectCopy(cause, '修改失败'))
    } finally {
      setPasswordBusy(false)
    }
  }

  const submitElevate = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setElevateError(null)
    setElevateBusy(true)
    try {
      await elevate(code)
      setCode('')
    } catch (cause) {
      setElevateError(messageOf(cause, '提权失败'))
    } finally {
      setElevateBusy(false)
    }
  }

  return (
    <div className='max-w-xl space-y-6'>
      <h1
        className='text-2xl font-black tracking-tight text-(--foreground)'
        {...tm('K.page-title')}
      >
        {t('账户')}
      </h1>

      <Card {...tm('K.profile-card')}>
        <CardContent className='space-y-3 pt-5 text-sm'>
          <h2 className='text-sm font-semibold text-(--foreground)'>
            {t('个人资料')}
          </h2>
          <div
            className='flex items-center justify-between gap-3'
            {...tm('K.nickname-row')}
          >
            <span className='shrink-0 text-(--foreground-muted)'>
              {t('昵称')}
            </span>
            {editingName
              ? (
                <form
                  className='flex flex-1 items-center justify-end gap-2'
                  onSubmit={submitName}
                  {...tm('K.nickname-form')}
                >
                  <Input
                    aria-label={t('昵称')}
                    className='h-8 max-w-48'
                    maxLength={50}
                    onChange={(e) => setNameDraft(e.target.value)}
                    value={nameDraft}
                    {...tm('K.nickname-input')}
                  />
                  <Button
                    disabled={nameBusy ||
                      !trimmedDraft ||
                      trimmedDraft === account.displayName}
                    size='sm'
                    type='submit'
                    {...tm('K.nickname-save-button')}
                  >
                    {t(nameBusy ? '保存中…' : '保存')}
                  </Button>
                  <Button
                    onClick={cancelEditName}
                    size='sm'
                    type='button'
                    variant='ghost'
                    {...tm('K.nickname-cancel-button')}
                  >
                    {t('取消')}
                  </Button>
                </form>
              )
              : (
                <span className='flex items-center gap-2'>
                  <span
                    className='ph-no-capture text-(--foreground)'
                    {...tm('K.nickname-value')}
                  >
                    {account.displayName}
                  </span>
                  {nameSaved
                    ? (
                      <span
                        className='text-xs text-(--success)'
                        {...tm('K.nickname-saved-notice')}
                      >
                        {t('已保存')}
                      </span>
                    )
                    : null}
                  <Button
                    onClick={startEditName}
                    size='sm'
                    type='button'
                    variant='ghost'
                    {...tm('K.nickname-edit-button')}
                  >
                    {t('编辑')}
                  </Button>
                </span>
              )}
          </div>
          {nameError
            ? (
              <p
                className='text-right text-sm text-(--accent)'
                {...tm('K.nickname-error')}
              >
                {t(nameError)}
              </p>
            )
            : null}
          <div className='flex justify-between' {...tm('K.email-row')}>
            <span className='text-(--foreground-muted)'>{t('邮箱')}</span>
            <span className='ph-no-capture text-(--foreground)'>
              {account.email ?? '—'}
            </span>
          </div>
          <div className='flex justify-between' {...tm('K.phone-row')}>
            <span className='text-(--foreground-muted)'>{t('手机号')}</span>
            <span className='ph-no-capture text-(--foreground)'>
              {account.phone ?? '—'}
            </span>
          </div>
          <div className='flex justify-between' {...tm('K.role-row')}>
            <span className='text-(--foreground-muted)'>{t('角色')}</span>
            <span>
              {account.isAdmin
                ? (
                  <Badge tone='warning' {...tm('K.role-badge')}>
                    {t('管理员')}
                  </Badge>
                )
                : <Badge tone='info' {...tm('K.role-badge')}>{t('选手')}
                </Badge>}
            </span>
          </div>
        </CardContent>
      </Card>

      <Card>
        <Link
          to='/settings/archived-agents'
          className='flex min-h-20 items-center gap-3 rounded-xl p-5 transition hover:bg-white/4 focus-visible:outline-2 focus-visible:outline-(--accent)'
        >
          <Archive
            aria-hidden='true'
            className='h-5 w-5 shrink-0 text-(--foreground-muted)'
          />
          <div className='flex-1'>
            <h2 className='text-sm font-semibold'>{t('已归档的智能体')}</h2>
            <p className='mt-1 text-sm text-(--foreground-subtle)'>
              {t('查看和恢复已隐藏的智能体')}
            </p>
          </div>
          <ChevronRight
            aria-hidden='true'
            className='h-4 w-4 shrink-0 text-(--foreground-subtle)'
          />
        </Link>
      </Card>

      <Card>
        <Link
          to='/settings/achievements'
          className='flex min-h-20 items-center gap-3 rounded-xl p-5 transition hover:bg-white/4 focus-visible:outline-2 focus-visible:outline-(--accent)'
        >
          <Award
            aria-hidden='true'
            className='h-5 w-5 shrink-0 text-(--foreground-muted)'
          />
          <div className='flex-1'>
            <h2 className='text-sm font-semibold'>{t('成就中心')}</h2>
            <p className='mt-1 text-sm text-(--foreground-subtle)'>
              {t('收藏每一次值得记住的突破')}
            </p>
          </div>
          <ChevronRight
            aria-hidden='true'
            className='h-4 w-4 shrink-0 text-(--foreground-subtle)'
          />
        </Link>
      </Card>

      <BindPhoneCard />

      <Card>
        <CardContent className='pt-5'>
          <SoundControls />
        </CardContent>
      </Card>

      <Card {...tm('K.password-card')}>
        <CardContent className='space-y-3 pt-5'>
          <h2 className='text-sm font-semibold text-(--foreground)'>
            {t('修改密码')}
          </h2>
          <form
            className='space-y-4'
            onSubmit={submitPassword}
            {...tm('K.password-form')}
          >
            <label className='block space-y-1.5 text-sm text-(--foreground-subtle)'>
              <span>{t('当前密码')}</span>
              <Input
                autoComplete='current-password'
                name='current-password'
                onChange={(e) => setCurrentPassword(e.target.value)}
                type='password'
                value={currentPassword}
                {...tm('K.current-password-input')}
              />
            </label>
            <label className='block space-y-1.5 text-sm text-(--foreground-subtle)'>
              <span>{t('新密码')}</span>
              <Input
                autoComplete='new-password'
                name='new-password'
                onChange={(e) => setNewPassword(e.target.value)}
                type='password'
                value={newPassword}
                {...tm('K.new-password-input')}
              />
            </label>
            <label className='block space-y-1.5 text-sm text-(--foreground-subtle)'>
              <span>{t('确认新密码')}</span>
              <Input
                autoComplete='new-password'
                name='confirm-password'
                onChange={(e) => setConfirmPassword(e.target.value)}
                type='password'
                value={confirmPassword}
                {...tm('K.confirm-password-input')}
              />
            </label>
            {passwordError
              ? (
                <p
                  className='text-sm text-(--accent)'
                  {...tm('K.password-error')}
                >
                  {t(passwordError)}
                </p>
              )
              : null}
            {passwordDone
              ? (
                <p
                  className='text-sm text-(--success)'
                  {...tm('K.password-done-notice')}
                >
                  {t('密码已修改，其他设备已退出登录')}
                </p>
              )
              : null}
            <Button
              disabled={passwordBusy ||
                !currentPassword ||
                !newPassword ||
                !confirmPassword}
              type='submit'
              {...tm('K.password-submit-button')}
            >
              {t(passwordBusy ? '提交中…' : '修改密码')}
            </Button>
          </form>
        </CardContent>
      </Card>

      {account.isAdmin
        ? (
          <Card {...tm('K.elevate-card')}>
            <CardContent className='space-y-3 pt-5'>
              <div className='flex items-center justify-between'>
                <h2 className='text-sm font-semibold text-(--foreground)'>
                  {t('管理员提权')}
                </h2>
                {elevated
                  ? (
                    <Badge tone='success' {...tm('K.elevate-status-badge')}>
                      {t('已提权')}
                    </Badge>
                  )
                  : (
                    <Badge tone='accent' {...tm('K.elevate-status-badge')}>
                      {t('未提权')}
                    </Badge>
                  )}
              </div>
              {elevated
                ? (
                  <p className='text-sm text-(--foreground-subtle)'>
                    {t('当前会话已提权。')}
                    <Link
                      to='/admin'
                      className='text-(--accent)'
                      {...tm('K.admin-link')}
                    >
                      {t('进入管理面板')}
                    </Link>
                  </p>
                )
                : (
                  <form
                    className='flex items-end gap-3'
                    onSubmit={submitElevate}
                    {...tm('K.elevate-form')}
                  >
                    <label className='flex-1 space-y-1.5 text-sm text-(--foreground-subtle)'>
                      <span>{t('TOTP 验证码 / 恢复码')}</span>
                      <Input
                        value={code}
                        onChange={(e) => setCode(e.target.value)}
                        placeholder='123456'
                        inputMode='numeric'
                        {...tm('K.totp-input')}
                      />
                    </label>
                    <Button
                      type='submit'
                      disabled={elevateBusy || !code.trim()}
                      {...tm('K.elevate-button')}
                    >
                      {t(elevateBusy ? '验证中…' : '提权')}
                    </Button>
                  </form>
                )}
              {elevateError
                ? (
                  <p
                    className='text-sm text-(--accent)'
                    {...tm('K.elevate-error')}
                  >
                    {t(elevateError)}
                  </p>
                )
                : null}
            </CardContent>
          </Card>
        )
        : null}
    </div>
  )
}
