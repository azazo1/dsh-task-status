<p align="center">中文 | <a href="README.md">English</a></p>

<h1 align="center">task-status</h1>

<p align="center">后台任务状态条：对话页输入区上方的任务进度 UI——运行中计数 + 展开详情 + 实时输出 tail</p>

<p align="center">
  <img src="https://badgen.net/badge/license/MIT/green" alt="license">
</p>

对话输入框上方显示运行中任务计数, 点击可展开任务详情和 10 行实时输出. 通过 `conversation.input.dock` 槽注册, 与 DSH 原生会话面板共用任务服务.

## 效果

![task-status（真实运行截图：任务行 + 展开输出 tail）](docs/preview/task-status.png)

## 能力

**UI**（对话页 dock 槽）：

| 功能 | 说明 |
|---|---|
| 状态条 | 对话页输入框上方 dock 卡片：`⚙ N 个后台任务运行中` |
| 展开详情 | 点击任务行展开：状态/耗时/详情 + 输出 tail |
| 命令悬停 | 悬停任务行标签弹出气泡显示完整命令行, 原样保留连续空格/制表符/换行 (不做空白合并) |
| 实时输出 | 展开后订阅任务输出, 仅当滚动条位于底部时自动跟随. 不消费 `task_output` 的游标 |
| 手动终止 | 点击运行中任务右侧的终止按钮, 在 DSH 原生确认框中确认后终止, agent 会在下次任务结果中看到用户主动终止原因 |
| 滚动区 | 输出区 max 10 行 (160px), 超出变滚动条 (tail 保尾可回看) |
| 仅对话页 | 非 Chat 视图（trajectory/taskboard 等）自动隐藏 |

通过 `jobs.watchRows` 订阅当前会话拥有的运行中和停止中任务, 展开详情才使用 `jobs.observe` 订阅输出. 重连和截断提示使用原生控制器的信息. 只有具备 `job/kill` 权限时才显示终止按钮, 用户确认后调用 `jobs.kill`. 插件不再提供自建 HTTP 路由.

## 安装

**推荐：git 源一行安装**（构建产物已入库，git 源不触发构建）：

Web 端装进 `web` profile:

```shell
dsh plugin --profile web add azazo1/dsh-task-status
```

装完重启 `dsh web`, 浏览器里刷新一次页面.

桌面端装进 `desktop` profile. 它由 Electron 应用独占管理, `dsh plugin` 会拒绝 `--profile desktop`, 所以要用应用内的插件管理器: 在插件页的安装入口填上面命令里对应的包名或本地目录. 装上后重启应用, 窗口刷新一次.

要求 DSH `^0.3.0-rc.1` 和 React 19, 开发依赖固定为 DSH `0.3.0-rc.1`.

web 与 desktop 两个 profile 跑的是同一套 Web 应用, 桌面端只是多起一个 Host 子进程并给 `<html>` 打上平台标记, 所以同一份包在两边通用, 不需要分别构建.

装完后可在设置页 Plugins 面板停用或启用.

## 使用

跑一个后台任务即可看到状态条（如模型侧 `bash` 工具 `run_in_background: true`）：

```
⚙ 1 个后台任务运行中
  ● bash-1  for i in $(seq 1 20)…   21:30:15 起   运行中
```

点击任务行展开 → 输出 tail 实时滚动（超过 10 行滚动条）。任务结束后状态条自动消失。

## 开发

```sh
pnpm install
pnpm run build      # tsdown：Node half (lib/index.mjs) + client bundle (lib/client.js)
```

- 数据: `src/client/data.ts` (会话任务及输出订阅)
- client：`src/client/task-status.tsx`（dock 槽状态条）

## 许可

MIT License（DSH 生态示例插件）。
