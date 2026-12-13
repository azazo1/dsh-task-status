// azazo1/dsh-task-status 浏览器端 half：对话页输入区上方的后台任务状态条。
// 经 `conversation.input.dock`（list 槽，与 queue/todo/goal 同 strip）注册。
//
// 与原生 dock 共享任务列表和会话权限.
// - 卡片：menu 半透明面 + backdrop 模糊 + elevation 描边，36px 高，恒定不撑高；
// - 单任务：卡片直接显示该任务行（命令 + 时间 + 状态 + 终止）；
// - 多任务：卡片显示运行中计数 + chevron；
// - 展开：连体浮层 portal 到 body，贴在卡片上沿向上生长，会话内容不位移；
// - 命令：悬停出完整命令气泡，等宽、保真空白、可进可滚。
//
// 订阅会话的原生任务列表, 仅在展开详情时共享任务输出流.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { JobView, ObservedJob } from '@deepseek-ai/dsh-api-job-controller/client'
import type {} from '@deepseek-ai/dsh-client-ui-session/client'
import {
  Button, IconChevronDownOutlineRegular, Modal, StateDot,
  type StateDotState,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { Context } from '@deepseek-ai/cordis'
import type { ReactNode } from 'react'
// Context merges: the client scope comes from `@deepseek-ai/cordis`; the
// `slots` service is declared by ui-renderer and `locale` by dsh-client-locale,
// so their client entries must be in this program's type graph.
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-locale/client'
// SlotMap merge: conversation.input.dock (ui-conversation) is declared by its
// contract, and the owner share (InputZone) carries the Session snapshot.
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import { CommandBubble } from './command-bubble'
import { TaskIsland } from './task-island'
import { ensureStyles } from './styles'
import {
  useChatVisibility, useSessionTasks, useTaskOutput,
  type TaskId, type TaskSource, type TaskState,
} from './data'

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap {
    /** Task-status copy. */
    'task-status': TaskStatusKey
  }
}

const NS = 'task-status'
const zh = {
  'status.running': '{count} 个后台任务运行中',
  'task.running': '运行中',
  'task.stopping': '停止中',
  'task.completed': '已完成',
  'task.killed': '已终止',
  'task.failed': '失败',
  'task.cancel': '终止任务',
  'task.cancelFailed': '未能终止任务, 请重试.',
  'time.since': '{time} 起',
  'time.range': '{from} → {to}',
  'detail.label': '详情: {detail}',
  'output.lossy': '... 更早的输出已被保留区丢弃',
  'confirm.title': '确认终止任务?',
  'confirm.description': '终止后任务会收到用户主动终止信号, 未完成的工作可能丢失.',
  'confirm.cancel': '取消',
  'confirm.confirm': '终止任务',
} satisfies Record<string, string>
/** Task-status namespace key union. */
type TaskStatusKey = keyof typeof zh
const en = {
  'status.running': '{count} background task(s) running',
  'task.running': 'Running',
  'task.stopping': 'Stopping',
  'task.completed': 'Completed',
  'task.killed': 'Killed',
  'task.failed': 'Failed',
  'task.cancel': 'Stop task',
  'task.cancelFailed': 'Unable to stop the task. Try again.',
  'time.since': 'since {time}',
  'time.range': '{from} → {to}',
  'detail.label': 'Detail: {detail}',
  'output.lossy': '... earlier output dropped by retention',
  'confirm.title': 'Stop task?',
  'confirm.description': 'The task receives a user cancellation signal and unfinished work may be lost.',
  'confirm.cancel': 'Cancel',
  'confirm.confirm': 'Stop task',
} satisfies Record<string, string>

/** 生命周期状态到官方状态语义 + 文案键。 */
const STATUS_META: Record<TaskState, { state: StateDotState; label: TaskStatusKey }> = {
  running: { state: 'ongoing', label: 'task.running' },
  stopping: { state: 'warning', label: 'task.stopping' },
  completed: { state: 'done', label: 'task.completed' },
  killed: { state: 'warning', label: 'task.killed' },
  failed: { state: 'error', label: 'task.failed' },
}

/** 翻译函数签名（与插件 locale 命名空间绑定）。 */
type Translate = PropsLocale<'task-status'>['t']

/** 秒级时钟文本。 */
function clockText(value: number): string {
  const date = new Date(value)
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

/**
 * 任务的起始/结束时间文案。
 * @param task - wire 任务。
 * @param t - 翻译函数。
 * @returns 运行中为起点时刻，已结束为区间。
 */
function timeText(task: JobView, t: Translate): string {
  const from = clockText(task.startedAt)
  return task.finishedAt === undefined
    ? t('time.since', { time: from })
    : t('time.range', { from, to: clockText(task.finishedAt) })
}

/** 行内终止按钮的图形：实心方块，与官方面板的停止语义一致。 */
function StopIcon(): ReactNode {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" focusable="false">
      <rect x="3" y="3" width="6" height="6" rx="1" fill="currentColor" />
    </svg>
  )
}

/**
 * 展开后的任务详情：detail 文本与实时输出 tail。
 * @param props.task - 被展开的任务。
 * @param props.output - 该任务的累积输出。
 * @param props.t - 翻译函数。
 * @returns 详情块。
 */
function TaskDetail(props: { task: JobView; output: ObservedJob | undefined; t: Translate }): ReactNode {
  const { task, output, t } = props
  const text = output?.text ?? ''
  const detail = task.progress ?? task.detail
  const tail = useRef<HTMLDivElement>(null)
  const follow = useRef(true)
  useLayoutEffect(() => {
    const el = tail.current
    if (el && follow.current) el.scrollTop = el.scrollHeight
  }, [text])
  if (!detail && !text && !output?.error && !output?.gapBefore) return null
  return (
    <div className="dts-detail">
      {detail && <span>{t('detail.label', { detail })}</span>}
      {output?.gapBefore && <span>{t('output.lossy')}</span>}
      {output?.error && <span role="alert">{output.error}</span>}
      {text && <div className="dts-out" ref={tail} onScroll={({ currentTarget: el }) => {
        follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 4
      }}>{text}</div>}
    </div>
  )
}

type DockProps = PropsRuntime<'conversation.input.dock'> & PropsLocale<'task-status'> & TaskSource

export function TaskStatusBar(props: DockProps): ReactNode {
  const { anchor, visible } = useChatVisibility()
  return <><span hidden ref={anchor} />{visible && <SessionTasks key={props.session.sessionId} {...props} />}</>
}

function SessionTasks(props: DockProps): ReactNode {
  const { t, session } = props
  const sessionId = session.sessionId
  const active = useSessionTasks(props, sessionId)
  const canKill = props.useSessionAccess(sessionId, 'job/kill')
  const [open, setOpen] = useState(false)
  const [expanded, setExpanded] = useState<TaskId | null>(null)
  const [confirming, setConfirming] = useState<TaskId | null>(null)
  const [cancelling, setCancelling] = useState<TaskId | null>(null)
  const [cancelFailed, setCancelFailed] = useState(false)
  const [card, setCard] = useState<HTMLDivElement | null>(null)
  const output = useTaskOutput(props, sessionId, active, active.find(job => job.id === expanded)?.id)
  const confirmationTarget = canKill && active.find(job => job.id === confirming && job.status === 'running')

  const closeIsland = useCallback((): void => {
    setOpen(false)
    setExpanded(null)
  }, [])

  const confirmTask = async (): Promise<void> => {
    if (!confirmationTarget || cancelling !== null) return
    setCancelling(confirmationTarget.id)
    try {
      const result = await props.kill(sessionId, confirmationTarget.id)
      if (result.ok) setConfirming(null)
      else setCancelFailed(true)
    } catch {
      setCancelFailed(true)
    } finally {
      setCancelling(null)
    }
  }

  const toggleOpen = useCallback((): void => {
    // 收起时清掉展开行：下次打开回到「全收起」，但输出缓存仍在，点开不会空。
    if (open) {
      setExpanded(null)
      setOpen(false)
      return
    }
    setOpen(true)
  }, [open])

  const toggleExpanded = useCallback((taskId: TaskId): void => {
    setExpanded((prev: TaskId | null) => (prev === taskId ? null : taskId))
  }, [])

  useEffect(() => {
    if (!confirmationTarget) setConfirming(null)
    if (!active.some(job => job.id === expanded)) setExpanded(null)
    if (active.length === 0) setOpen(false)
  }, [active, expanded, confirmationTarget])

  if (active.length === 0) return null

  const running = active.filter(task => task.status === 'running').length
  const single = active.length === 1 ? active[0] : undefined
  const singleMeta = single === undefined ? undefined : STATUS_META[single.status]
  const statusOf = (status: TaskState): { state: StateDotState; label: TaskStatusKey } => STATUS_META[status]

  const confirmation = (
    <Modal
      open={Boolean(confirmationTarget)}
      onClose={() => setConfirming(null)}
      title={t('confirm.title')}
      description={cancelFailed ? t('task.cancelFailed') : t('confirm.description')}
      closeLabel={t('confirm.cancel')}
      footer={
        <>
          <Button variant="outline" onClick={() => setConfirming(null)}>
            {t('confirm.cancel')}
          </Button>
          <Button variant="primary" disabled={cancelling !== null} onClick={confirmTask}>
            {t('confirm.confirm')}
          </Button>
        </>
      }
    />
  )

  const chevron = (
    <span className="dts-chev" aria-hidden="true">
      <IconChevronDownOutlineRegular size={14} />
    </span>
  )

  // 气泡只在展开后的任务行里出现: 收起态的卡片保持轻, 不放悬停预览。
  const head = single === undefined || singleMeta === undefined
    ? (
      <>
        <StateDot state="ongoing" size={10} />
        <span className="dts-count">{t('status.running', { count: running })}</span>
        {chevron}
      </>
    )
    : (
      <>
        <StateDot state={singleMeta.state} size={10} />
        <span className="dts-cmdwrap">
          <span className="dts-cmd">{single.label}</span>
        </span>
        <span className="dts-meta">{timeText(single, t)}</span>
        <span className="dts-meta">{t(singleMeta.label)}</span>
        {canKill && single.status === 'running' && (
          <button
            type="button"
            className="dts-kill"
            title={t('task.cancel')}
            aria-label={t('task.cancel')}
            disabled={cancelling === single.id}
            onClick={(event) => {
              event.stopPropagation()
              setCancelFailed(false)
              setConfirming(single.id)
            }}
          >
            <StopIcon />
          </button>
        )}
        {chevron}
      </>
    )

  const rows = active.map((task) => {
    const meta = statusOf(task.status)
    const isExpanded = expanded === task.id
    return (
      <div key={task.id}>
        <div
          className="dts-row"
          role="button"
          tabIndex={0}
          aria-expanded={isExpanded}
          onClick={() => toggleExpanded(task.id)}
          onKeyDown={(event) => {
            if (event.target !== event.currentTarget) return
            if (event.key !== 'Enter' && event.key !== ' ') return
            event.preventDefault()
            toggleExpanded(task.id)
          }}
        >
          <StateDot state={meta.state} size={10} />
          {/* 只有内侧已展开 detail 的那一行才带完整命令气泡; 未展开的行保持轻。 */}
          {isExpanded
            ? (
              <CommandBubble className="dts-cmdwrap" text={task.label}>
                <span className="dts-cmd">{task.label}</span>
              </CommandBubble>
            )
            : (
              <span className="dts-cmdwrap">
                <span className="dts-cmd">{task.label}</span>
              </span>
            )}
          <span className="dts-meta">{timeText(task, t)}</span>
          <span className="dts-meta">{t(meta.label)}</span>
          {canKill && task.status === 'running' && (
            <button
              type="button"
              className="dts-kill"
              title={t('task.cancel')}
              aria-label={t('task.cancel')}
              disabled={cancelling === task.id}
              onClick={(event) => {
                event.stopPropagation()
                setCancelFailed(false)
                setConfirming(task.id)
              }}
            >
              <StopIcon />
            </button>
          )}
        </div>
        {isExpanded && <TaskDetail task={task} output={output} t={t} />}
      </div>
    )
  })

  return (
    <>
      <div className="dts-card" data-open={open ? '1' : '0'} ref={setCard}>
        <div
          className="dts-head"
          role="button"
          tabIndex={0}
          aria-expanded={open}
          onClick={toggleOpen}
          onKeyDown={(event) => {
            if (event.target !== event.currentTarget) return
            if (event.key !== 'Enter' && event.key !== ' ') return
            event.preventDefault()
            toggleOpen()
          }}
        >
          {head}
        </div>
      </div>
      <TaskIsland anchor={card} open={open} onClose={closeIsland}>
        <div className="dts-list">{rows}</div>
      </TaskIsland>
      {confirmation}
    </>
  )
}

export const inject = ['slots', 'locale', 'jobs', 'uiSession']

/**
 * 注册样式、词典与 dock 槽。
 * @param ctx - 客户端插件上下文。
 */
export function apply(ctx: Context): void {
  const jobs = ctx.jobs
  ctx.effect(() => ensureStyles(), 'task-status: styles')
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'task-status: dictionaries')
  // 0806 slots 契约：注册走 ctx.slots.inject（等待槽声明、随声明坍缩自动移除）。
  ctx.slots.inject('conversation.input.dock', () =>
    ctx.slots.register({
      name: 'conversation.input.dock',
      id: 'task-status',
      order: 10,
      locale: NS,
      inject: () => ({
        hooks: { jobs: jobs.state },
        watchRows: jobs.watchRows.bind(jobs),
        observe: jobs.observe.bind(jobs),
        kill: jobs.kill.bind(jobs),
      }),
    }, TaskStatusBar))
}
