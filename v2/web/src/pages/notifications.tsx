import { useTranslate } from '../i18n/language'
import { PageLoading } from '../components/page-loading'
import { notificationsQuery } from '../lib/navigation-queries'
import { CheckCheck, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'

import { ApiError, notifications } from '../api/client'
import type { NotificationDTO } from '../api/types'
import { Badge } from '../components/ui/badge'
import { Button } from '../components/ui/button'
import { Card, CardContent } from '../components/ui/card'
import { messageOf } from '../lib/use-async'
import { usePageQuery } from '../lib/use-page-query'
import { tm } from '../testmode/mark'
import {
  applyNotificationMutations,
  type NotificationMutations,
} from '../lib/notification-mutations'

// 通知页（B5/G25，mock 通知页样式）：按 kind 分组（PVP/锦标赛 优先于
// PVE/系统）、渲染服务端 title/body（缺席回落本地 kind 文案）、link 深链、
// 全部已读 + 清除（走新端点，老服务器 404 → 就地提示）。铃铛 SSE 与未读
// 徽章行为不变。

// #53 通知 kind 的中文标签（服务端 title 缺席时的回落）。
const KIND_LABEL: Record<string, string> = {
  battle_finished: '对战结束',
  challenged: '被约战',
  automatch_result: '自动匹配结果',
  tournament_round: '锦标赛进程',
  tournament_invite: '锦标赛资格',
  gate_unlocked: '门槛达成',
  entry_version_reminder: '参赛版本提醒',
  announcement: '系统公告',
  achievement_unlocked: '成就达成',
}

// #53 优先级分组：PVP/锦标赛 > PVE/系统；未知 kind 归 PVE/系统。
const PVP_KINDS = new Set([
  'challenged',
  'automatch_result',
  'tournament_round',
  'tournament_invite',
])

function kindLabel(kind: string): string {
  return KIND_LABEL[kind] ?? kind
}

// 深链优先服务端 link（SPA 路径）；老服务器回落 matchID 拼链。
function linkOf(notification: NotificationDTO): string | null {
  if (notification.link) return notification.link
  if (notification.matchID != null) return `/matches/${notification.matchID}`
  return null
}

// 端点缺席（老服务器 404/405，非 JSON 错误体解析为 unknown）→ 功能提示。
function isMissingEndpoint(cause: unknown): boolean {
  return cause instanceof ApiError &&
    (cause.status === 404 || cause.status === 405) &&
    cause.code === 'unknown'
}

// Only the rows present when an action begins are optimistic. Later arrivals
// must stay visible and unread even after “read all” or “clear all”.
const NO_MUTATIONS: NotificationMutations = {
  readIDs: new Set(),
  clearedIDs: new Set(),
}

export function NotificationsPage() {
  const t = useTranslate()

  const { data, error, loading, reload } = usePageQuery(notificationsQuery())
  const [actionError, setActionError] = useState<string | null>(null)
  const [acting, setActing] = useState(false)
  const [mutations, setMutations] = useState<NotificationMutations>(
    NO_MUTATIONS,
  )

  // F3：行内操作走乐观更新——成功路径不再重取整页，列表不卸载，滚动位置
  // 即不丢（scroll.ts 的原则：refetch 不是导航，不该移动页面）。铃铛角标
  // 仍由 SSE /notifications/bell 独立对齐。
  const rows = useMemo<NotificationDTO[]>(
    () => applyNotificationMutations(data?.notifications ?? [], mutations),
    [data, mutations],
  )
  const unread = rows.filter((row) => !row.read).length

  const markRead = async (id: number) => {
    const target = rows.find((row) => row.id === id)
    if (target == null || target.read) return
    // 乐观置已读：先记变更，失败撤销该条并提示、reload() 与服务端对齐。
    setMutations((current) => ({
      ...current,
      readIDs: new Set(current.readIDs).add(id),
    }))
    try {
      await notifications.markRead(id)
    } catch {
      setMutations((current) => {
        const readIDs = new Set(current.readIDs)
        readIDs.delete(id)
        return { ...current, readIDs }
      })
      setActionError('标记失败，请重试')
      reload()
    }
  }

  // 深链点击顺手标已读：即将导航离开，fire-and-forget 即可。
  const follow = (notification: NotificationDTO) => {
    if (!notification.read) {
      void notifications.markRead(notification.id).catch(() => {})
    }
  }

  const readAll = async () => {
    setActing(true)
    setActionError(null)
    // 乐观全读：失败撤销变更、保留端点缺席回退文案并 reload() 对齐。
    const ids = new Set(rows.filter((row) => !row.read).map((row) => row.id))
    setMutations((current) => ({
      ...current,
      readIDs: new Set([...current.readIDs, ...ids]),
    }))
    try {
      await notifications.readAll()
    } catch (cause) {
      setMutations((current) => ({
        ...current,
        readIDs: new Set([...current.readIDs].filter((id) => !ids.has(id))),
      }))
      setActionError(
        isMissingEndpoint(cause)
          ? '服务器版本暂不支持「全部已读」——可逐条标为已读'
          : messageOf(cause, '全部已读失败'),
      )
      reload()
    } finally {
      setActing(false)
    }
  }

  const clearAll = async () => {
    // 清除是破坏性动作：先确认再发。
    if (!globalThis.confirm(t('清空全部通知？此操作不可恢复。'))) return
    setActing(true)
    setActionError(null)
    // 乐观清空：失败撤销变更并 reload() 找回列表。
    const ids = new Set(rows.map((row) => row.id))
    setMutations((current) => ({
      ...current,
      clearedIDs: new Set([...current.clearedIDs, ...ids]),
    }))
    try {
      await notifications.clear()
    } catch (cause) {
      setMutations((current) => ({
        ...current,
        clearedIDs: new Set(
          [...current.clearedIDs].filter((id) => !ids.has(id)),
        ),
      }))
      setActionError(
        isMissingEndpoint(cause)
          ? '服务器版本暂不支持「清除」——稍后再试'
          : messageOf(cause, '清除失败'),
      )
      reload()
    } finally {
      setActing(false)
    }
  }

  const groups = [
    {
      title: 'PVP / 锦标赛',
      items: rows.filter((notification) => PVP_KINDS.has(notification.kind)),
    },
    {
      title: 'PVE / 系统',
      items: rows.filter((notification) => !PVP_KINDS.has(notification.kind)),
    },
  ].filter((group) => group.items.length > 0)

  return (
    <div className={loading ? 'space-y-6' : 'space-y-6 page-content-ready'}>
      {
        /* F3：操作条 sticky（贴在 h-12 顶栏下沿），长列表滚到哪都看得见
        「全部已读 / 清除」；铺页面底色避免下方行卡透出。 */
      }
      <div
        className='sticky top-12 z-10 flex flex-wrap items-center justify-between gap-3 bg-(--background) py-2'
        {...tm('I.action-bar')}
      >
        <div className='flex items-center gap-3'>
          <h1
            className='text-2xl font-black tracking-tight text-(--foreground)'
            {...tm('I.page-title')}
          >
            {t('通知')}
          </h1>
          {unread > 0
            ? (
              <Badge tone='accent' {...tm('I.unread-badge')}>
                {t('{0} 条未读', unread)}
              </Badge>
            )
            : null}
        </div>
        {rows.length > 0
          ? (
            <div className='flex items-center gap-2' {...tm('I.actions')}>
              <Button
                size='sm'
                variant='secondary'
                disabled={acting || unread === 0}
                onClick={() => void readAll()}
                {...tm('I.read-all-button')}
              >
                <CheckCheck className='mr-1.5 h-4 w-4' />
                {t('全部已读')}
              </Button>
              <Button
                size='sm'
                variant='secondary'
                disabled={acting}
                onClick={() =>
                  void clearAll()}
                {...tm('I.clear-button')}
              >
                <Trash2 className='mr-1.5 h-4 w-4' />
                {t('清除')}
              </Button>
            </div>
          )
          : null}
      </div>

      {actionError
        ? (
          <p className='text-sm text-(--accent)' {...tm('I.action-error')}>
            {t(actionError)}
          </p>
        )
        : null}

      {
        /* F3：仅首载显示加载/错误整页文案；一旦拿到过数据，重取期间列表
        保持挂载——文档高度不塌，scrollY 不会被浏览器钳回顶部。 */
      }
      {loading && data == null
        ? <PageLoading variant='list' {...tm('I.loading')} />
        : error && data == null
        ? (
          <p className='text-sm text-(--accent)' {...tm('I.error')}>
            {t(error)}
          </p>
        )
        : groups.length > 0
        ? (
          <div className='space-y-4' {...tm('I.group-list')}>
            {groups.map((group) => (
              <div key={group.title} className='space-y-2' {...tm('I.group')}>
                <p
                  className='text-[11px] font-semibold tracking-[0.14em] text-(--foreground-muted) uppercase'
                  {...tm('I.group-title')}
                >
                  {t(group.title)}
                </p>
                {group.items.map((notification) => (
                  <NotificationRow
                    key={notification.id}
                    notification={notification}
                    onFollow={() => follow(notification)}
                    onMarkRead={() =>
                      void markRead(notification.id)}
                  />
                ))}
              </div>
            ))}
          </div>
        )
        : (
          <p className='text-sm text-(--foreground-subtle)' {...tm('I.empty')}>
            {t('暂无通知。')}
          </p>
        )}
    </div>
  )
}

function NotificationRow({
  notification,
  onFollow,
  onMarkRead,
}: {
  notification: NotificationDTO
  onFollow: () => void
  onMarkRead: () => void
}) {
  const t = useTranslate()

  const link = linkOf(notification)
  const isAchievement = notification.kind === 'achievement_unlocked'
  const body = isAchievement ? notification.body?.trim() : notification.body
  return (
    <Card {...tm('I.notification-row')}>
      <CardContent className='flex items-start justify-between gap-3 py-4'>
        <div className='flex min-w-0 flex-1 items-start gap-3'>
          <span
            className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
              notification.read ? 'bg-(--border)' : 'bg-(--accent)'
            }`}
            {...tm('I.unread-dot')}
          />
          <div className='min-w-0'>
            <div className='flex flex-wrap items-center gap-2'>
              <Badge
                tone={PVP_KINDS.has(notification.kind) ? 'accent' : 'info'}
                {...tm('I.kind-badge')}
              >
                {t(kindLabel(notification.kind))}
              </Badge>
              {
                /* G25：title/body 服务端渲染，客户端只展示；老服务器缺席
                → 只有 kind 徽章与回落链接。 */
              }
              {notification.title
                ? (
                  <span
                    className='ph-no-capture text-sm font-medium text-(--foreground)'
                    {...tm('I.notification-title')}
                  >
                    {t(notification.title)}
                  </span>
                )
                : null}
            </div>
            {body
              ? (
                <p
                  className='ph-no-capture mt-1 text-sm leading-relaxed text-(--foreground-subtle)'
                  {...tm('I.notification-body')}
                >
                  {isAchievement ? `“${t(body)}”` : t(body)}
                </p>
              )
              : null}
            {link
              ? (
                <Link
                  to={link}
                  onClick={onFollow}
                  className='mt-1 inline-block text-xs text-(--accent)'
                  {...tm('I.detail-link')}
                >
                  {t(
                    notification.kind === 'achievement_unlocked'
                      ? '查看成就 →'
                      : notification.link
                      ? '查看详情 →'
                      : `查看对战 #${notification.matchID}`,
                  )}
                </Link>
              )
              : null}
          </div>
        </div>
        {!notification.read
          ? (
            <Button
              size='sm'
              variant='secondary'
              onClick={onMarkRead}
              {...tm('I.mark-read-button')}
            >
              {t('标为已读')}
            </Button>
          )
          : null}
      </CardContent>
    </Card>
  )
}
