/**
 * 卡片、连体浮层与命令气泡的样式表。官方 dock 家族 (TodoPanel / QueueDock /
 * GoalBar) 把视觉写在各自的 CSS module 里, 外部插件拿不到那些类名, 所以这里
 * 注入一份前缀为 `dts-` 的样式表: 只用官方 token, 不覆盖任何宿主选择器。
 *
 * 需要样式表而不是内联样式的三个原因:
 * - `:hover` / `:focus-visible` 无法用内联样式表达;
 * - `backdrop-filter` 与 `box-shadow` 组成的浮层质感要和官方面板一致;
 * - 展开/收起与气泡出现需要过渡动画。
 */

/** 注入用的 style 元素 id: 同一页面重复挂载时只保留一份。 */
const STYLE_ID = 'dsh-task-status-styles'

/** 前缀隔离的样式表。token 全部带官方变量与兜底值。 */
const CSS = `
.dts-card {
  box-sizing: border-box;
  display: flex;
  flex: none;
  flex-direction: column;
  width: calc(100% - 2 * var(--dsh-composer-side-clearance, 16px) - 4 * var(--dsh-composer-dock-inset, 8px));
  max-width: calc(var(--dsh-composer-card-max-width, 780px) - 4 * var(--dsh-composer-dock-inset, 8px));
  margin: 0 auto;
  overflow: hidden;
  border: 0;
  border-radius: var(--dsw-radius-lg, 16px);
  background: var(--dsw-specific-menu, rgba(48, 49, 54, 0.64));
  -webkit-backdrop-filter: var(--dsw-menu-backdrop-filter, blur(40px) saturate(150%));
  backdrop-filter: var(--dsw-menu-backdrop-filter, blur(40px) saturate(150%));
  box-shadow: var(--dsw-elevation-panel, 0 0 0 0.5px rgba(255, 255, 255, 0.06));
  color: var(--dsw-alias-label-primary, #f9fafb);
  font-family: var(--dsw-font-family, system-ui);
  font-size: 13px;
}
.dts-card[data-open='1'] {
  border-radius: 0 0 var(--dsw-radius-lg, 16px) var(--dsw-radius-lg, 16px);
}

.dts-head {
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  height: 36px;
  padding: 4px 12px;
  border: 0;
  border-radius: var(--dsw-radius-md, 12px);
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
@media (hover: hover) {
  .dts-head:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(255, 255, 255, 0.08)); }
}
.dts-head:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, #4d6bfe);
  outline-offset: -2px;
}

.dts-count {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  font-size: 13px;
  font-weight: 500;
  line-height: 24px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dts-cmdwrap {
  display: flex;
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
}
.dts-cmd {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  font-size: 13px;
  line-height: 20px;
  color: var(--dsw-alias-label-secondary, #cfd3d6);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dts-meta {
  flex: none;
  font-size: 12px;
  color: var(--dsw-alias-label-caption, #81858c);
  white-space: nowrap;
}

.dts-chev {
  display: grid;
  flex: none;
  width: 14px;
  height: 14px;
  place-items: center;
  color: var(--dsw-alias-label-tertiary, #adb2b8);
  transition: transform 150ms cubic-bezier(0.4, 0, 0.2, 1);
}
.dts-card[data-open='1'] .dts-chev,
.dts-island[data-open='1'] .dts-chev { transform: rotate(180deg); }

.dts-kill {
  display: grid;
  flex: none;
  width: 28px;
  height: 28px;
  padding: 0;
  place-items: center;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--dsw-alias-label-tertiary, #adb2b8);
  cursor: pointer;
}
@media (hover: hover) {
  .dts-kill:hover {
    background: var(--dsw-alias-interactive-bg-hover, rgba(255, 255, 255, 0.08));
    color: var(--dsw-alias-label-secondary, #cfd3d6);
  }
}
.dts-kill:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, #4d6bfe);
  outline-offset: -2px;
}
.dts-kill:disabled {
  cursor: wait;
  opacity: 0.45;
}

.dts-island {
  position: fixed;
  z-index: 40;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border-radius: var(--dsw-radius-lg, 16px) var(--dsw-radius-lg, 16px) 0 0;
  background: var(--dsw-specific-menu, rgba(48, 49, 54, 0.64));
  -webkit-backdrop-filter: var(--dsw-menu-backdrop-filter, blur(40px) saturate(150%));
  backdrop-filter: var(--dsw-menu-backdrop-filter, blur(40px) saturate(150%));
  box-shadow: var(--dsw-elevation-panel, 0 0 0 0.5px rgba(255, 255, 255, 0.06));
  color: var(--dsw-alias-label-primary, #f9fafb);
  font-family: var(--dsw-font-family, system-ui);
  font-size: 13px;
  animation: dts-island-in 120ms cubic-bezier(0.4, 0, 0.2, 1);
}
@keyframes dts-island-in {
  from { opacity: 0; transform: translateY(4px); }
}
@media (prefers-reduced-motion: reduce) {
  .dts-island { animation: none; }
}

.dts-list {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 2px 0;
  scrollbar-width: thin;
}

.dts-row {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 36px;
  padding: 4px 5px 4px 12px;
  border-radius: var(--dsw-radius-md, 12px);
  cursor: pointer;
}
@media (hover: hover) {
  .dts-row:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(255, 255, 255, 0.08)); }
}
.dts-row + .dts-row { box-shadow: inset 0 1px 0 var(--dsw-alias-border-l1, rgba(255, 255, 255, 0.06)); }

.dts-detail {
  padding: 0 12px 8px 34px;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-tertiary, #adb2b8);
}

.dts-out {
  margin-top: 6px;
  padding: 6px 8px;
  max-height: 160px;
  overflow: auto;
  overscroll-behavior: contain;
  border-radius: 8px;
  background: var(--dsw-alias-markdown-code-block, rgba(0, 0, 0, 0.3));
  color: var(--dsw-alias-label-secondary, #cfd3d6);
  font-family: var(--dsh-code-font-family, ui-monospace, monospace);
  font-size: 11px;
  line-height: 16px;
  white-space: pre-wrap;
  word-break: break-word;
  scrollbar-width: thin;
}

.dts-bubble {
  position: fixed;
  z-index: 1100;
  box-sizing: border-box;
  width: max-content;
  max-width: min(640px, calc(100vw - 24px));
  max-height: 166px;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 3px 7px;
  border-radius: var(--dsw-radius-sm, 8px);
  background: var(--dsw-alias-tooltip-bg, #43454a);
  color: var(--dsw-static-neutral-bluish-00, #ffffff);
  font-family: var(--dsh-code-font-family, ui-monospace, monospace);
  font-size: 13px;
  line-height: 20px;
  white-space: pre-wrap;
  overflow-wrap: break-word;
  scrollbar-width: thin;
  animation: dts-bubble-in 110ms ease;
}
@keyframes dts-bubble-in {
  from { opacity: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .dts-bubble { animation: none; }
}
`

/**
 * 注入样式表 (幂等)。
 * @returns 卸载时移除本插件注入的那一份样式; 若页面已有同名样式表则返回空清理。
 */
export function ensureStyles(): () => void {
  if (typeof document === 'undefined') return () => {}
  if (document.getElementById(STYLE_ID) !== null) return () => {}
  const el = document.createElement('style')
  el.id = STYLE_ID
  el.textContent = CSS
  document.head.append(el)
  return () => { el.remove() }
}
