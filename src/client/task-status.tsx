// azazo1/dsh-task-status 浏览器端 half：对话页输入区上方的后台任务状态条。
// 经 `conversation.input.dock`（list 槽，与 queue/todo/goal 同 strip）注册。
//
// 形态（对齐 dsh 0.2.2 的官方 dock 家族）：
// - 卡片：menu 半透明面 + backdrop 模糊 + elevation 描边，36px 高，恒定不撑高；
// - 单任务：卡片直接显示该任务行（命令 + 时间 + 状态 + 终止）；
// - 多任务：卡片显示运行中计数 + chevron；
// - 展开：连体浮层 portal 到 body，贴在卡片上沿向上生长，会话内容不位移；
// - 命令：悬停出完整命令气泡，等宽、保真空白、可进可滚。
//
// 数据不依赖官方推送帧：Node half 注册只读任务路由（官方 `jobs.list`），
// 本组件每 1s 轮询当前会话（任务投影的 `owner` 等于 sessionId）的活跃任务。
//
// 仅对话页显示：对话流列 `[data-chat-flow=""]` 只存在于 Chat 视图，组件用
// MutationObserver 检测其存在性，切到 trajectory/taskboard 等视图时隐藏。
import { useCallback, useEffect, useState } from 'react'
import {
  Button, IconChevronDownOutlineRegular, Modal, StateDot,
  type StateDotState,
} from '@deepseek-ai/dsh-client-ui-primitives'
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
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import { CommandBubble } from './command-bubble'
import { TaskIsland } from './task-island'
import { ensureStyles } from './styles'
import {
  isActive, requestTaskKill, useSessionTasks, useTaskOutputs,
  type TaskState, type WireTask,
} from './data'

declare module '@deepseek-ai/dsh-client-ui-slots' {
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
function timeText(task: WireTask, t: Translate): string {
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
function TaskDetail(props: { task: WireTask; output: string; t: Translate }): ReactNode {
  const { task, output, t } = props
  const text = output.trim()
  const detail = task.detail?.trim() ?? ''
  // 空详情与空输出都不渲染: 一个空的 detail 块会白白撑高浮层。
  if (detail === '' && text === '') return null
  return (
    <div className="dts-detail">
      {detail !== '' && <span>{t('detail.label', { detail })}</span>}
      {text !== '' && <div className="dts-out">{text}</div>}
    </div>
  )
}

/**
 * 对话页输入区上方的后台任务状态条：仅 Chat 视图显示，轮询该会话任务。
 * @param props - dock 槽运行时 props（含 session）与 locale 座位。
 * @returns 状态条卡片与打开时的连体浮层。
 */
export function TaskStatusBar(
  props: PropsRuntime<'conversation.input.dock'> & PropsLocale<'task-status'>,
): ReactNode {
  const { t, session } = props
  const sessionId = session.sessionId
  const tasks = useSessionTasks(sessionId)
  const [inChat, setInChat] = useState(false)
  const [open, setOpen] = useState(false)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [confirming, setConfirming] = useState<string | null>(null)
  const [cancelling, setCancelling] = useState<string | null>(null)
  const [card, setCard] = useState<HTMLDivElement | null>(null)
  const outputs = useTaskOutputs(sessionId, expanded, t('output.lossy'))

  const closeIsland = useCallback((): void => {
    setOpen(false)
    setExpanded(null)
  }, [])

  const cancelTask = useCallback(async (taskId: string): Promise<void> => {
    if (cancelling !== null) return
    setCancelling(taskId)
    await requestTaskKill(taskId, sessionId)
    setCancelling(null)
  }, [cancelling, sessionId])

  const confirmTask = useCallback((): void => {
    const taskId = confirming
    setConfirming(null)
    if (taskId !== null) void cancelTask(taskId)
  }, [cancelTask, confirming])

  const toggleOpen = useCallback((): void => {
    // 收起时清掉展开行：下次打开回到「全收起」，但输出缓存仍在，点开不会空。
    if (open) {
      setExpanded(null)
      setOpen(false)
      return
    }
    setOpen(true)
  }, [open])

  const toggleExpanded = useCallback((taskId: string): void => {
    setExpanded(prev => (prev === taskId ? null : taskId))
  }, [])

  // 对话页探针：flow 列存在性（navbar 同信号）。body 级 observer 只跑
  // querySelector，回调轻量；view 切换（flow 移除/重建）都触发。
  useEffect(() => {
    const check = (): void => {
      setInChat(document.querySelector('[data-chat-flow=""]') !== null)
    }
    check()
    const observer = new MutationObserver(check)
    observer.observe(document.body, { childList: true, subtree: true })
    return () => { observer.disconnect() }
  }, [])

  const active = tasks.filter(isActive)
  // 任务全部结束：收起浮层，免得留下一个空面板。
  useEffect(() => {
    if (active.length === 0) {
      setOpen(false)
      setExpanded(null)
    }
  }, [active.length])

  if (!inChat || active.length === 0) return null

  const running = active.filter(task => task.status === 'running').length
  const single = active.length === 1 ? active[0] : undefined
  const singleMeta = single === undefined ? undefined : STATUS_META[single.status]
  const statusOf = (status: TaskState): { state: StateDotState; label: TaskStatusKey } => STATUS_META[status]

  const confirmation = (
    <Modal
      open={confirming !== null}
      onClose={() => setConfirming(null)}
      title={t('confirm.title')}
      description={t('confirm.description')}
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
        {single.status === 'running' && (
          <button
            type="button"
            className="dts-kill"
            title={t('task.cancel')}
            aria-label={t('task.cancel')}
            disabled={cancelling === single.id}
            onClick={(event) => {
              event.stopPropagation()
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
          {task.status === 'running' && (
            <button
              type="button"
              className="dts-kill"
              title={t('task.cancel')}
              aria-label={t('task.cancel')}
              disabled={cancelling === task.id}
              onClick={(event) => {
                event.stopPropagation()
                setConfirming(task.id)
              }}
            >
              <StopIcon />
            </button>
          )}
        </div>
        {isExpanded && <TaskDetail task={task} output={outputs[task.id] ?? ''} t={t} />}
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

/** 需要此插件声明的服务：slots + locale。 */
export const inject = ['slots', 'locale']

/**
 * 注册样式、词典与 dock 槽。
 * @param ctx - 客户端插件上下文。
 */
export function apply(ctx: Context): void {
  ctx.effect(() => ensureStyles(), 'task-status: styles')
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'task-status: dictionaries')
  // 0806 slots 契约：注册走 ctx.slots.inject（等待槽声明、随声明坍缩自动移除）。
  ctx.slots.inject('conversation.input.dock', () =>
    ctx.slots.register({
      name: 'conversation.input.dock',
      id: 'task-status',
      order: 10,
      locale: NS,
    }, TaskStatusBar))
}
