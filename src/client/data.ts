/**
 * 任务数据面：Node half 的三条路由、会话级任务轮询，以及按任务缓存输出 tail。
 *
 * tail 缓存是这次重做的一处关键行为：旧实现每次展开都清空输出并把游标归零，
 * 收起再展开会先空一秒。现在文本与游标按 taskId 留着，收起只是不再显示，
 * 重新展开直接渲染缓存，再从上次的游标继续拉增量。
 */
import { useEffect, useRef, useState } from 'react'

/** 任务列表路由（与 Node half 的 TASKS_PATH 一致）。 */
export const TASKS_PATH = '/plugins/dsh-task-status/tasks'

/** 任务输出读取路由（与 Node half 的 OUTPUT_PATH 一致）。 */
export const OUTPUT_PATH = '/plugins/dsh-task-status/output'

/** 任务终止路由（与 Node half 的 KILL_PATH 一致）。 */
export const KILL_PATH = '/plugins/dsh-task-status/kill'

/** 轮询间隔：活跃任务状态条不需要亚秒刷新。 */
const POLL_MS = 1000

/** 客户端每个任务的尾长上限，防长任务无界增长。 */
const OUTPUT_MAX = 64 * 1024

/** 任务生命周期状态。 */
export type TaskState = 'running' | 'stopping' | 'completed' | 'killed' | 'failed'

/** Node half 返回的 wire 任务视图（owner 为宿主 session id，无主任务不出现）。 */
export interface WireTask {
  id: string
  kind: string
  label: string
  status: TaskState
  detail?: string
  startedAt: number
  finishedAt?: number
  owner?: string
}

/** 一个任务的 tail 缓存条目。 */
interface TailEntry {
  text: string
  cursor: number
  lossy: boolean
}

/** 任务是否仍占用 dock 卡（settled 到达即从列表消失）。 */
export function isActive(task: WireTask): boolean {
  return task.status === 'running' || task.status === 'stopping'
}

/**
 * 会话级任务轮询。
 * @param sessionId - 当前会话 id；路由只回这个会话自己的任务。
 * @returns 该会话的任务列表，每秒刷新一次。
 */
export function useSessionTasks(sessionId: string): WireTask[] {
  const [tasks, setTasks] = useState<WireTask[]>([])
  useEffect(() => {
    let alive = true
    const poll = async (): Promise<void> => {
      try {
        const res = await fetch(`${TASKS_PATH}?sessionId=${encodeURIComponent(sessionId)}`, {
          headers: { accept: 'application/json' },
        })
        if (!res.ok) return
        const data = (await res.json()) as { tasks?: WireTask[] }
        if (alive && Array.isArray(data.tasks)) setTasks(data.tasks)
      } catch {
        // 瞬态网络错误：保持上一帧，下轮重试。
      }
    }
    void poll()
    const timer = setInterval(() => { void poll() }, POLL_MS)
    return () => { alive = false; clearInterval(timer) }
  }, [sessionId])
  return tasks
}

/**
 * 请求由用户发起的任务终止。
 * @param taskId - 目标任务 id。
 * @param sessionId - 调用者会话 id（Node half 的 owner fence）。
 * @returns 路由是否接受。
 */
export async function requestTaskKill(taskId: string, sessionId: string): Promise<boolean> {
  try {
    const res = await fetch(KILL_PATH, {
      method: 'POST',
      headers: { accept: 'application/json', 'content-type': 'application/json' },
      body: JSON.stringify({ id: taskId, sessionId }),
    })
    return res.ok
  } catch {
    return false
  }
}

/**
 * 任务输出 tail。只对当前展开的任务轮询，但文本与游标按 taskId 缓存在 ref 里，
 * 因此收起后再展开不会丢内容，也不会从零重读。
 * @param sessionId - 当前会话 id（官方 owner fence 的 caller）。
 * @param activeId - 当前展开的任务 id；null 时不轮询。
 * @param lossyLabel - 保留区截断时插入的提示文案。
 * @returns 按任务 id 索引的累积输出文本（tail）。
 */
export function useTaskOutputs(sessionId: string, activeId: string | null, lossyLabel: string): Record<string, string> {
  const [texts, setTexts] = useState<Record<string, string>>({})
  const cache = useRef(new Map<string, TailEntry>())
  useEffect(() => {
    if (activeId === null) return
    let alive = true
    const poll = async (): Promise<void> => {
      let entry = cache.current.get(activeId)
      if (entry === undefined) {
        entry = { text: '', cursor: 0, lossy: false }
        cache.current.set(activeId, entry)
      }
      try {
        const query = `id=${encodeURIComponent(activeId)}&sessionId=${encodeURIComponent(sessionId)}&from=${entry.cursor}`
        const res = await fetch(`${OUTPUT_PATH}?${query}`, { headers: { accept: 'application/json' } })
        if (!res.ok) return
        const data = (await res.json()) as { chunks?: { text?: string }[]; next?: number; lossy?: boolean }
        if (!alive || !Array.isArray(data.chunks)) return
        const chunk = data.chunks.map(item => item.text ?? '').join('')
        if (typeof data.next === 'number' && data.next >= entry.cursor) entry.cursor = data.next
        let marker = ''
        if (data.lossy === true && !entry.lossy) {
          entry.lossy = true
          marker = `${lossyLabel}\n`
        }
        if (marker === '' && chunk === '') return
        entry.text = (entry.text + marker + chunk).slice(-OUTPUT_MAX)
        const next = entry.text
        setTexts(prev => ({ ...prev, [activeId]: next }))
      } catch {
        // 瞬态网络错误：保持当前输出，下轮从同一游标重试。
      }
    }
    void poll()
    const timer = setInterval(() => { void poll() }, POLL_MS)
    return () => { alive = false; clearInterval(timer) }
  }, [activeId, sessionId, lossyLabel])
  return texts
}
