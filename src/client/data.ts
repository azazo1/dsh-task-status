import { useEffect, useMemo, useRef, useState } from 'react'
import type { IJobs, JobView, JobsSnapshot, ObservedJob } from '@deepseek-ai/dsh-api-job-controller/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'

export type TaskState = JobView['status']
export type TaskId = JobView['id']
export interface TaskSource {
  useJobs: <T>(select: (snapshot: JobsSnapshot) => T) => T
  watchRows: IJobs['watchRows']
  observe: IJobs['observe']
  kill: IJobs['kill']
}

/** dock 没有当前视图参数. 仅观察同一会话容器, 防止多面板间串用 Chat 状态. */
export function useChatVisibility() {
  const anchor = useRef<HTMLSpanElement>(null)
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const region = anchor.current?.closest('[data-conversation-content]')
    if (!region) return
    const sync = () => setVisible(Array.from(region.querySelectorAll('[data-chat-flow]'))
      .some(flow => flow.closest('[data-conversation-content]') === region))
    sync()
    const observer = new MutationObserver(sync)
    observer.observe(region, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [])
  return { anchor, visible }
}

export function useSessionTasks(source: TaskSource, sessionId: SessionId) {
  const { useJobs, watchRows } = source
  const rows = useJobs(state => state.rows[sessionId])
  useEffect(() => watchRows(sessionId), [watchRows, sessionId])
  return useMemo(() => rows?.filter(job => job.owner === sessionId &&
    (job.status === 'running' || job.status === 'stopping')) ?? [], [rows, sessionId])
}

/** 宿主负责游标和重连. 收起时释放观察, 再次展开前短暂复用上次快照. */
export function useTaskOutput(source: TaskSource, sessionId: SessionId, tasks: JobView[], id: TaskId | undefined) {
  const { useJobs, observe } = source
  const current = useJobs(state => id === undefined ? undefined : state.observed[id])
  const cache = useRef(new Map<TaskId, ObservedJob>())
  useEffect(() => {
    if (id !== undefined) return observe(sessionId, id)
  }, [id, sessionId, observe])
  useEffect(() => {
    for (const key of cache.current.keys()) {
      if (!tasks.some(job => job.id === key)) cache.current.delete(key)
    }
  }, [tasks])
  useEffect(() => {
    if (id !== undefined && current?.text) cache.current.set(id, current)
  }, [id, current])
  if (id === undefined || current?.text || current?.error) return current
  return cache.current.get(id) ?? current
}
