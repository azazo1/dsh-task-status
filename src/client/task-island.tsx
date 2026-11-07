/**
 * 连体浮层：展开的任务列表贴在状态条卡片上沿，向上生长。
 *
 * 不撑高卡片是这次重做的核心取舍：卡片留在 composer 的常规流里，高度恒定
 * 36px，会话内容不会被顶动；浮层本身 portal 到 body，既不会被 composer 座位
 * 的 transform 裁剪，也不参与布局。
 *
 * 形状上做「连体」：浮层只有上面两角圆，卡片展开时下面两角圆，两段拼成一块
 * 面板——这样点卡片时读到的是「面板从状态条长出来」，而不是一个悬空的框。
 */
import { useEffect, useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import type { ReactNode } from 'react'

/** 浮层高度上限：再高就挡掉太多会话内容。 */
const MAX_HEIGHT = 320

/** 浮层高度下限：上方空间极小时仍保证能看见两三行。 */
const MIN_HEIGHT = 120

/** 浮层与视口边缘的最小距离。 */
const VIEWPORT_MARGIN = 8

/**
 * 渲染贴在锚点卡片上沿的浮层。
 * @param props.anchor - 状态条卡片元素；浮层宽度与它一致，底部与它贴合。
 * @param props.open - 是否打开。
 * @param props.onClose - 点外部或按 Esc 时调用。
 * @param props.children - 浮层内容（任务列表）。
 * @returns 打开时的 portal 浮层，否则 null。
 */
export function TaskIsland(props: { anchor: HTMLElement | null; open: boolean; onClose: () => void; children: ReactNode }): ReactNode {
  const { anchor, open, onClose, children } = props
  const ref = useRef<HTMLDivElement | null>(null)

  // 用 bottom 定位而不是 top: 浮层高度会随内容变化 (展开 tail、任务增减),
  // 钉住底边才能在任何高度下都贴住卡片上沿; 若改用 top, 高度一变底边就悬空。
  useLayoutEffect(() => {
    if (!open) return
    const place = (): void => {
      const el = ref.current
      if (el === null || anchor === null) return
      const rect = anchor.getBoundingClientRect()
      const cap = Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, rect.top - VIEWPORT_MARGIN))
      el.style.maxHeight = `${cap}px`
      el.style.left = `${rect.left}px`
      el.style.width = `${rect.width}px`
      el.style.top = 'auto'
      el.style.bottom = `${Math.max(VIEWPORT_MARGIN, window.innerHeight - rect.top)}px`
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [open, anchor])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent): void => {
      const target = event.target
      if (!(target instanceof Node)) return
      if (ref.current?.contains(target) === true) return
      if (anchor?.contains(target) === true) return
      // 终止确认框自带模态层, 点它不该顺手把浮层收起来。
      if (target instanceof Element && target.closest('[role="dialog"]') !== null) return
      onClose()
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open, anchor, onClose])

  if (!open) return null
  return createPortal(
    <div ref={ref} className="dts-island" data-open="1" role="group">
      {children}
    </div>,
    document.body,
  )
}
