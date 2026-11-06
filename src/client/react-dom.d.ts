/**
 * react-dom 的最小类型声明。
 *
 * 本插件只用到 `createPortal`：气泡与浮层必须渲染到 `document.body`，
 * 否则会被 composer 座位的 `will-change: transform` 裁掉。运行时 react-dom
 * 由宿主客户端的模块表提供（`dsh.client.inject` 里已登记），但本仓库没有装
 * `@types/react-dom`，这里只声明实际使用的签名，避免为一个函数引入类型依赖。
 */
declare module 'react-dom' {
  import type { ReactNode } from 'react'

  /**
   * 把子节点渲染到指定容器。
   * @param children - 渲染内容。
   * @param container - 目标容器。
   * @param key - 可选 key。
   * @returns 可与原树一起渲染的 portal 节点。
   */
  export function createPortal(children: ReactNode, container: Element | DocumentFragment, key?: string | number): ReactNode
}
