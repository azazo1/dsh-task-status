window.__ModuleLoader__.load({
	id: "dsh-task-status",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let react = require("react");
		let _deepseek_ai_dsh_client_ui_primitives_client = require("@deepseek-ai/dsh-client-ui-primitives/client");
		let react_dom = require("react-dom");
		let react_jsx_runtime = require("react/jsx-runtime");
		//#region src/client/command-bubble.tsx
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
		/** 悬停多久才弹出气泡。 */
		const DWELL_MS = 350;
		/** 指针离开后的宽限期。 */
		const GRACE_MS = 200;
		/** 锚点与气泡之间的空隙。 */
		const GAP = 8;
		/**
		* 给一行命令挂上完整命令气泡。
		* @param props.text - 完整命令行原文 (保留连续空格与制表符)。
		* @param props.className - 锚点容器的类名 (用于在 flex 行里占位)。
		* @param props.children - 锚点内容 (行内被截断的命令)。
		* @returns 锚点与按需挂到 body 上的气泡。
		*/
		function CommandBubble(props) {
			const { text, className, children } = props;
			const anchorRef = (0, react.useRef)(null);
			const bubbleRef = (0, react.useRef)(null);
			const [open, setOpen] = (0, react.useState)(false);
			const [pos, setPos] = (0, react.useState)(null);
			const openTimer = (0, react.useRef)(null);
			const closeTimer = (0, react.useRef)(null);
			const clearOpen = (0, react.useCallback)(() => {
				if (openTimer.current === null) return;
				clearTimeout(openTimer.current);
				openTimer.current = null;
			}, []);
			const clearClose = (0, react.useCallback)(() => {
				if (closeTimer.current === null) return;
				clearTimeout(closeTimer.current);
				closeTimer.current = null;
			}, []);
			const dismiss = (0, react.useCallback)(() => {
				clearOpen();
				clearClose();
				setOpen(false);
				setPos(null);
			}, [clearClose, clearOpen]);
			const armOpen = (0, react.useCallback)(() => {
				clearClose();
				if (open) return;
				clearOpen();
				openTimer.current = setTimeout(() => {
					openTimer.current = null;
					setOpen(true);
				}, DWELL_MS);
			}, [
				clearClose,
				clearOpen,
				open
			]);
			const armClose = (0, react.useCallback)(() => {
				clearOpen();
				clearClose();
				if (!open) return;
				closeTimer.current = setTimeout(() => {
					closeTimer.current = null;
					setOpen(false);
					setPos(null);
				}, GRACE_MS);
			}, [
				clearClose,
				clearOpen,
				open
			]);
			(0, react.useEffect)(() => () => {
				clearOpen();
				clearClose();
			}, [clearClose, clearOpen]);
			(0, react.useEffect)(() => {
				if (!open) return;
				const onKeyDown = (event) => {
					if (event.key === "Escape") dismiss();
				};
				const onScroll = (event) => {
					const target = event.target;
					if (target instanceof Node && bubbleRef.current !== null && bubbleRef.current.contains(target)) return;
					dismiss();
				};
				document.addEventListener("keydown", onKeyDown);
				window.addEventListener("scroll", onScroll, true);
				window.addEventListener("resize", dismiss);
				return () => {
					document.removeEventListener("keydown", onKeyDown);
					window.removeEventListener("scroll", onScroll, true);
					window.removeEventListener("resize", dismiss);
				};
			}, [open, dismiss]);
			(0, react.useLayoutEffect)(() => {
				if (!open) return;
				const el = bubbleRef.current;
				const anchor = anchorRef.current;
				if (el === null || anchor === null) return;
				const box = el.getBoundingClientRect();
				const rect = anchor.getBoundingClientRect();
				const above = rect.top - GAP - box.height;
				const top = above >= 8 ? above : Math.min(rect.bottom + GAP, Math.max(8, window.innerHeight - box.height - 8));
				const left = Math.max(12, Math.min(rect.left, window.innerWidth - box.width - 12));
				setPos({
					left,
					top
				});
			}, [open]);
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				ref: anchorRef,
				className,
				onPointerEnter: armOpen,
				onPointerLeave: armClose,
				children
			}), open && (0, react_dom.createPortal)(/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				ref: bubbleRef,
				className: "dts-bubble",
				role: "tooltip",
				tabIndex: 0,
				style: {
					left: pos?.left ?? 0,
					top: pos?.top ?? 0,
					visibility: pos === null ? "hidden" : "visible"
				},
				onPointerEnter: clearClose,
				onPointerLeave: armClose,
				children: text
			}), document.body)] });
		}
		//#endregion
		//#region src/client/task-island.tsx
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
		/** 浮层高度上限：再高就挡掉太多会话内容。 */
		const MAX_HEIGHT = 320;
		/** 浮层高度下限：上方空间极小时仍保证能看见两三行。 */
		const MIN_HEIGHT = 120;
		/** 浮层与视口边缘的最小距离。 */
		const VIEWPORT_MARGIN = 8;
		/**
		* 渲染贴在锚点卡片上沿的浮层。
		* @param props.anchor - 状态条卡片元素；浮层宽度与它一致，底部与它贴合。
		* @param props.open - 是否打开。
		* @param props.onClose - 点外部或按 Esc 时调用。
		* @param props.children - 浮层内容（任务列表）。
		* @returns 打开时的 portal 浮层，否则 null。
		*/
		function TaskIsland(props) {
			const { anchor, open, onClose, children } = props;
			const ref = (0, react.useRef)(null);
			(0, react.useLayoutEffect)(() => {
				if (!open) return;
				const place = () => {
					const el = ref.current;
					if (el === null || anchor === null) return;
					const rect = anchor.getBoundingClientRect();
					const cap = Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, rect.top - VIEWPORT_MARGIN));
					el.style.maxHeight = `${cap}px`;
					el.style.left = `${rect.left}px`;
					el.style.width = `${rect.width}px`;
					el.style.top = "auto";
					el.style.bottom = `${Math.max(VIEWPORT_MARGIN, window.innerHeight - rect.top)}px`;
				};
				place();
				window.addEventListener("resize", place);
				window.addEventListener("scroll", place, true);
				return () => {
					window.removeEventListener("resize", place);
					window.removeEventListener("scroll", place, true);
				};
			}, [open, anchor]);
			(0, react.useEffect)(() => {
				if (!open) return;
				const onPointerDown = (event) => {
					const target = event.target;
					if (!(target instanceof Node)) return;
					if (ref.current?.contains(target) === true) return;
					if (anchor?.contains(target) === true) return;
					if (target instanceof Element && target.closest("[role=\"dialog\"]") !== null) return;
					onClose();
				};
				const onKeyDown = (event) => {
					if (event.key === "Escape") onClose();
				};
				document.addEventListener("pointerdown", onPointerDown, true);
				document.addEventListener("keydown", onKeyDown);
				return () => {
					document.removeEventListener("pointerdown", onPointerDown, true);
					document.removeEventListener("keydown", onKeyDown);
				};
			}, [
				open,
				anchor,
				onClose
			]);
			if (!open) return null;
			return (0, react_dom.createPortal)(/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				ref,
				className: "dts-island",
				"data-open": "1",
				role: "group",
				children
			}), document.body);
		}
		//#endregion
		//#region src/client/styles.ts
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
		const STYLE_ID = "dsh-task-status-styles";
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
`;
		/**
		* 注入样式表 (幂等)。
		* @returns 卸载时移除本插件注入的那一份样式; 若页面已有同名样式表则返回空清理。
		*/
		function ensureStyles() {
			if (typeof document === "undefined") return () => {};
			if (document.getElementById(STYLE_ID) !== null) return () => {};
			const el = document.createElement("style");
			el.id = STYLE_ID;
			el.textContent = CSS;
			document.head.append(el);
			return () => {
				el.remove();
			};
		}
		//#endregion
		//#region src/client/data.ts
		/** dock 没有当前视图参数. 仅观察同一会话容器, 防止多面板间串用 Chat 状态. */
		function useChatVisibility() {
			const anchor = (0, react.useRef)(null);
			const [visible, setVisible] = (0, react.useState)(false);
			(0, react.useEffect)(() => {
				const region = anchor.current?.closest("[data-conversation-content]");
				if (!region) return;
				const sync = () => setVisible(Array.from(region.querySelectorAll("[data-chat-flow]")).some((flow) => flow.closest("[data-conversation-content]") === region));
				sync();
				const observer = new MutationObserver(sync);
				observer.observe(region, {
					childList: true,
					subtree: true
				});
				return () => observer.disconnect();
			}, []);
			return {
				anchor,
				visible
			};
		}
		function useSessionTasks(source, sessionId) {
			const { useJobs, watchRows } = source;
			const rows = useJobs((state) => state.rows[sessionId]);
			(0, react.useEffect)(() => watchRows(sessionId), [watchRows, sessionId]);
			return (0, react.useMemo)(() => rows?.filter((job) => job.owner === sessionId && (job.status === "running" || job.status === "stopping")) ?? [], [rows, sessionId]);
		}
		/** 宿主负责游标和重连. 收起时释放观察, 再次展开前短暂复用上次快照. */
		function useTaskOutput(source, sessionId, tasks, id) {
			const { useJobs, observe } = source;
			const current = useJobs((state) => id === void 0 ? void 0 : state.observed[id]);
			const cache = (0, react.useRef)(/* @__PURE__ */ new Map());
			(0, react.useEffect)(() => {
				if (id !== void 0) return observe(sessionId, id);
			}, [
				id,
				sessionId,
				observe
			]);
			(0, react.useEffect)(() => {
				for (const key of cache.current.keys()) if (!tasks.some((job) => job.id === key)) cache.current.delete(key);
			}, [tasks]);
			(0, react.useEffect)(() => {
				if (id !== void 0 && current?.text) cache.current.set(id, current);
			}, [id, current]);
			if (id === void 0 || current?.text || current?.error) return current;
			return cache.current.get(id) ?? current;
		}
		//#endregion
		//#region src/client/task-status.tsx
		const NS = "task-status";
		const zh = {
			"status.running": "{count} 个后台任务运行中",
			"task.running": "运行中",
			"task.stopping": "停止中",
			"task.completed": "已完成",
			"task.killed": "已终止",
			"task.failed": "失败",
			"task.cancel": "终止任务",
			"task.cancelFailed": "未能终止任务, 请重试.",
			"time.since": "{time} 起",
			"time.range": "{from} → {to}",
			"detail.label": "详情: {detail}",
			"output.lossy": "... 更早的输出已被保留区丢弃",
			"confirm.title": "确认终止任务?",
			"confirm.description": "终止后任务会收到用户主动终止信号, 未完成的工作可能丢失.",
			"confirm.cancel": "取消",
			"confirm.confirm": "终止任务"
		};
		const en = {
			"status.running": "{count} background task(s) running",
			"task.running": "Running",
			"task.stopping": "Stopping",
			"task.completed": "Completed",
			"task.killed": "Killed",
			"task.failed": "Failed",
			"task.cancel": "Stop task",
			"task.cancelFailed": "Unable to stop the task. Try again.",
			"time.since": "since {time}",
			"time.range": "{from} → {to}",
			"detail.label": "Detail: {detail}",
			"output.lossy": "... earlier output dropped by retention",
			"confirm.title": "Stop task?",
			"confirm.description": "The task receives a user cancellation signal and unfinished work may be lost.",
			"confirm.cancel": "Cancel",
			"confirm.confirm": "Stop task"
		};
		/** 生命周期状态到官方状态语义 + 文案键。 */
		const STATUS_META = {
			running: {
				state: "ongoing",
				label: "task.running"
			},
			stopping: {
				state: "warning",
				label: "task.stopping"
			},
			completed: {
				state: "done",
				label: "task.completed"
			},
			killed: {
				state: "warning",
				label: "task.killed"
			},
			failed: {
				state: "error",
				label: "task.failed"
			}
		};
		/** 秒级时钟文本。 */
		function clockText(value) {
			const date = new Date(value);
			const pad = (n) => String(n).padStart(2, "0");
			return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
		}
		/**
		* 任务的起始/结束时间文案。
		* @param task - wire 任务。
		* @param t - 翻译函数。
		* @returns 运行中为起点时刻，已结束为区间。
		*/
		function timeText(task, t) {
			const from = clockText(task.startedAt);
			return task.finishedAt === void 0 ? t("time.since", { time: from }) : t("time.range", {
				from,
				to: clockText(task.finishedAt)
			});
		}
		/** 行内终止按钮的图形：实心方块，与官方面板的停止语义一致。 */
		function StopIcon() {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
				width: "12",
				height: "12",
				viewBox: "0 0 12 12",
				"aria-hidden": "true",
				focusable: "false",
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("rect", {
					x: "3",
					y: "3",
					width: "6",
					height: "6",
					rx: "1",
					fill: "currentColor"
				})
			});
		}
		/**
		* 展开后的任务详情：detail 文本与实时输出 tail。
		* @param props.task - 被展开的任务。
		* @param props.output - 该任务的累积输出。
		* @param props.t - 翻译函数。
		* @returns 详情块。
		*/
		function TaskDetail(props) {
			const { task, output, t } = props;
			const text = output?.text ?? "";
			const detail = task.progress ?? task.detail;
			const tail = (0, react.useRef)(null);
			const follow = (0, react.useRef)(true);
			(0, react.useLayoutEffect)(() => {
				const el = tail.current;
				if (el && follow.current) el.scrollTop = el.scrollHeight;
			}, [text]);
			if (!detail && !text && !output?.error && !output?.gapBefore) return null;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "dts-detail",
				children: [
					detail && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("detail.label", { detail }) }),
					output?.gapBefore && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("output.lossy") }),
					output?.error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						role: "alert",
						children: output.error
					}),
					text && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "dts-out",
						ref: tail,
						onScroll: ({ currentTarget: el }) => {
							follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 4;
						},
						children: text
					})
				]
			});
		}
		function TaskStatusBar(props) {
			const { anchor, visible } = useChatVisibility();
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				hidden: true,
				ref: anchor
			}), visible && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SessionTasks, { ...props }, props.session.sessionId)] });
		}
		function SessionTasks(props) {
			const { t, session } = props;
			const sessionId = session.sessionId;
			const active = useSessionTasks(props, sessionId);
			const canKill = props.useSessionAccess(sessionId, "job/kill");
			const [open, setOpen] = (0, react.useState)(false);
			const [expanded, setExpanded] = (0, react.useState)(null);
			const [confirming, setConfirming] = (0, react.useState)(null);
			const [cancelling, setCancelling] = (0, react.useState)(null);
			const [cancelFailed, setCancelFailed] = (0, react.useState)(false);
			const [card, setCard] = (0, react.useState)(null);
			const output = useTaskOutput(props, sessionId, active, active.find((job) => job.id === expanded)?.id);
			const confirmationTarget = canKill && active.find((job) => job.id === confirming && job.status === "running");
			const closeIsland = (0, react.useCallback)(() => {
				setOpen(false);
				setExpanded(null);
			}, []);
			const confirmTask = async () => {
				if (!confirmationTarget || cancelling !== null) return;
				setCancelling(confirmationTarget.id);
				try {
					if ((await props.kill(sessionId, confirmationTarget.id)).ok) setConfirming(null);
					else setCancelFailed(true);
				} catch {
					setCancelFailed(true);
				} finally {
					setCancelling(null);
				}
			};
			const toggleOpen = (0, react.useCallback)(() => {
				if (open) {
					setExpanded(null);
					setOpen(false);
					return;
				}
				setOpen(true);
			}, [open]);
			const toggleExpanded = (0, react.useCallback)((taskId) => {
				setExpanded((prev) => prev === taskId ? null : taskId);
			}, []);
			(0, react.useEffect)(() => {
				if (!confirmationTarget) setConfirming(null);
				if (!active.some((job) => job.id === expanded)) setExpanded(null);
				if (active.length === 0) setOpen(false);
			}, [
				active,
				expanded,
				confirmationTarget
			]);
			if (active.length === 0) return null;
			const running = active.filter((task) => task.status === "running").length;
			const single = active.length === 1 ? active[0] : void 0;
			const singleMeta = single === void 0 ? void 0 : STATUS_META[single.status];
			const statusOf = (status) => STATUS_META[status];
			const confirmation = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Modal, {
				open: Boolean(confirmationTarget),
				onClose: () => setConfirming(null),
				title: t("confirm.title"),
				description: cancelFailed ? t("task.cancelFailed") : t("confirm.description"),
				closeLabel: t("confirm.cancel"),
				footer: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
					variant: "outline",
					onClick: () => setConfirming(null),
					children: t("confirm.cancel")
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
					variant: "primary",
					disabled: cancelling !== null,
					onClick: confirmTask,
					children: t("confirm.confirm")
				})] })
			});
			const chevron = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: "dts-chev",
				"aria-hidden": "true",
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconChevronDownOutlineRegular, { size: 14 })
			});
			const head = single === void 0 || singleMeta === void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.StateDot, {
					state: "ongoing",
					size: 10
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: "dts-count",
					children: t("status.running", { count: running })
				}),
				chevron
			] }) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.StateDot, {
					state: singleMeta.state,
					size: 10
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: "dts-cmdwrap",
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "dts-cmd",
						children: single.label
					})
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: "dts-meta",
					children: timeText(single, t)
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: "dts-meta",
					children: t(singleMeta.label)
				}),
				canKill && single.status === "running" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					className: "dts-kill",
					title: t("task.cancel"),
					"aria-label": t("task.cancel"),
					disabled: cancelling === single.id,
					onClick: (event) => {
						event.stopPropagation();
						setCancelFailed(false);
						setConfirming(single.id);
					},
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(StopIcon, {})
				}),
				chevron
			] });
			const rows = active.map((task) => {
				const meta = statusOf(task.status);
				const isExpanded = expanded === task.id;
				return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "dts-row",
					role: "button",
					tabIndex: 0,
					"aria-expanded": isExpanded,
					onClick: () => toggleExpanded(task.id),
					onKeyDown: (event) => {
						if (event.target !== event.currentTarget) return;
						if (event.key !== "Enter" && event.key !== " ") return;
						event.preventDefault();
						toggleExpanded(task.id);
					},
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.StateDot, {
							state: meta.state,
							size: 10
						}),
						isExpanded ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CommandBubble, {
							className: "dts-cmdwrap",
							text: task.label,
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "dts-cmd",
								children: task.label
							})
						}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "dts-cmdwrap",
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "dts-cmd",
								children: task.label
							})
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "dts-meta",
							children: timeText(task, t)
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "dts-meta",
							children: t(meta.label)
						}),
						canKill && task.status === "running" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: "dts-kill",
							title: t("task.cancel"),
							"aria-label": t("task.cancel"),
							disabled: cancelling === task.id,
							onClick: (event) => {
								event.stopPropagation();
								setCancelFailed(false);
								setConfirming(task.id);
							},
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(StopIcon, {})
						})
					]
				}), isExpanded && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(TaskDetail, {
					task,
					output,
					t
				})] }, task.id);
			});
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "dts-card",
					"data-open": open ? "1" : "0",
					ref: setCard,
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "dts-head",
						role: "button",
						tabIndex: 0,
						"aria-expanded": open,
						onClick: toggleOpen,
						onKeyDown: (event) => {
							if (event.target !== event.currentTarget) return;
							if (event.key !== "Enter" && event.key !== " ") return;
							event.preventDefault();
							toggleOpen();
						},
						children: head
					})
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(TaskIsland, {
					anchor: card,
					open,
					onClose: closeIsland,
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "dts-list",
						children: rows
					})
				}),
				confirmation
			] });
		}
		const inject = [
			"slots",
			"locale",
			"jobs",
			"uiSession"
		];
		/**
		* 注册样式、词典与 dock 槽。
		* @param ctx - 客户端插件上下文。
		*/
		function apply(ctx) {
			const jobs = ctx.jobs;
			ctx.effect(() => ensureStyles(), "task-status: styles");
			ctx.effect(() => ctx.locale.register(NS, {
				zh,
				en
			}), "task-status: dictionaries");
			ctx.slots.inject("conversation.input.dock", () => ctx.slots.register({
				name: "conversation.input.dock",
				id: "task-status",
				order: 10,
				locale: NS,
				inject: () => ({
					hooks: { jobs: jobs.state },
					watchRows: jobs.watchRows.bind(jobs),
					observe: jobs.observe.bind(jobs),
					kill: jobs.kill.bind(jobs)
				})
			}, TaskStatusBar));
		}
		//#endregion
		exports.TaskStatusBar = TaskStatusBar;
		exports.apply = apply;
		exports.inject = inject;
		return module.exports;
	}
});
