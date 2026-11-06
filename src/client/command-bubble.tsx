/**
 * 命令行的悬停气泡。
 *
 * 交互规则 (与官方 Tooltip / HoverCard 的手感对齐):
 * - 悬停 DWELL_MS 才出现, 避免鼠标扫过一行行命令时乱弹;
 * - 指针离开锚点后不立刻关, 留 GRACE_MS 宽限, 让人能跨过 GAP 那段空隙;
 * - 气泡自身可命中: 指针进入气泡即取消关闭, 可以在里面滚动、选中、复制;
 * - 离开气泡后再走同一个宽限才关, Esc 立即关。
 *
 * 气泡 portal 到 document.body: composer 的座位带 `will-change: transform`,
 * 它会让 fixed 后代以自己为包含块并被裁掉——这正是旧实现"有时看不到气泡"
 * 的原因, 所以必须出树。
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { ReactNode } from 'react'

/** 悬停多久才弹出气泡。 */
const DWELL_MS = 350

/** 指针离开后的宽限期。 */
const GRACE_MS = 200

/** 锚点与气泡之间的空隙。 */
const GAP = 8

/**
 * 给一行命令挂上完整命令气泡。
 * @param props.text - 完整命令行原文 (保留连续空格与制表符)。
 * @param props.className - 锚点容器的类名 (用于在 flex 行里占位)。
 * @param props.children - 锚点内容 (行内被截断的命令)。
 * @returns 锚点与按需挂到 body 上的气泡。
 */
export function CommandBubble(props: { text: string; className?: string; children: ReactNode }): ReactNode {
  const { text, className, children } = props
  const anchorRef = useRef<HTMLSpanElement | null>(null)
  const bubbleRef = useRef<HTMLDivElement | null>(null)
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)
  const openTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const clearOpen = useCallback((): void => {
    if (openTimer.current === null) return
    clearTimeout(openTimer.current)
    openTimer.current = null
  }, [])

  const clearClose = useCallback((): void => {
    if (closeTimer.current === null) return
    clearTimeout(closeTimer.current)
    closeTimer.current = null
  }, [])

  const dismiss = useCallback((): void => {
    clearOpen()
    clearClose()
    setOpen(false)
    setPos(null)
  }, [clearClose, clearOpen])

  const armOpen = useCallback((): void => {
    clearClose()
    if (open) return
    clearOpen()
    openTimer.current = setTimeout(() => {
      openTimer.current = null
      setOpen(true)
    }, DWELL_MS)
  }, [clearClose, clearOpen, open])

  const armClose = useCallback((): void => {
    clearOpen()
    clearClose()
    if (!open) return
    closeTimer.current = setTimeout(() => {
      closeTimer.current = null
      setOpen(false)
      setPos(null)
    }, GRACE_MS)
  }, [clearClose, clearOpen, open])

  useEffect(() => () => { clearOpen(); clearClose() }, [clearClose, clearOpen])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') dismiss()
    }
    // 会话滚动时锚点会移动, fixed 气泡不跟随, 直接关掉比错位好;
    // 气泡自己内部的滚动除外。
    const onScroll = (event: Event): void => {
      const target = event.target
      if (target instanceof Node && bubbleRef.current !== null && bubbleRef.current.contains(target)) return
      dismiss()
    }
    document.addEventListener('keydown', onKeyDown)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', dismiss)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', dismiss)
    }
  }, [open, dismiss])

  // 先在 0,0 处量出真实尺寸 (宽度由 max-content 与 max-width 决定), 再决定翻上还是翻下。
  useLayoutEffect(() => {
    if (!open) return
    const el = bubbleRef.current
    const anchor = anchorRef.current
    if (el === null || anchor === null) return
    const box = el.getBoundingClientRect()
    const rect = anchor.getBoundingClientRect()
    const above = rect.top - GAP - box.height
    const top = above >= 8 ? above : Math.min(rect.bottom + GAP, Math.max(8, window.innerHeight - box.height - 8))
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - box.width - 12))
    setPos({ left, top })
  }, [open])

  return (
    <>
      <span
        ref={anchorRef}
        className={className}
        onPointerEnter={armOpen}
        onPointerLeave={armClose}
      >
        {children}
      </span>
      {open && createPortal(
        <div
          ref={bubbleRef}
          className="dts-bubble"
          role="tooltip"
          tabIndex={0}
          style={{
            left: pos?.left ?? 0,
            top: pos?.top ?? 0,
            visibility: pos === null ? 'hidden' : 'visible',
          }}
          onPointerEnter={clearClose}
          onPointerLeave={armClose}
        >
          {text}
        </div>,
        document.body,
      )}
    </>
  )
}
