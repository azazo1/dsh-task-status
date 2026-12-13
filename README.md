<p align="center"><a href="README.zh.md">中文</a> | English</p>

<h1 align="center">task-status</h1>

<p align="center">Background task status bar: task-progress UI above the chat input area — running count + expandable details + live output tail</p>

<p align="center">
  <img src="https://badgen.net/badge/license/MIT/green" alt="license">
</p>

A background-task status bar above the chat input box with a running-task count, expandable details and a 10-line live output area. The `conversation.input.dock` slot shares the native DSH job controller with the session panel.

## Preview

![task-status (real run screenshot: task rows + expanded output tail)](docs/preview/task-status.png)

## Features

**UI** (chat-page dock slot):

| Feature | Description |
|---|---|
| Status bar | Dock card above the chat input box: `⚙ N background tasks running` |
| Expandable details | Click a task row to expand: status / duration / details + output tail |
| Command hover | Hovering a task row label pops a bubble with the full command line, repeated spaces / tabs / newlines kept verbatim (no whitespace collapsing) |
| Live tail | Subscribes to the selected task while expanded, without consuming `task_output` or interrupting scrollback |
| Manual stop | Click the stop icon on a running task, confirm in the native DSH dialog, and the agent sees the user-cancellation reason in the next job result |
| Scrolling area | Output area capped at 10 lines (160px); overflow becomes a scrollbar (tail keeps the end, scrollable to review) |
| Chat page only | Automatically hidden on non-Chat views (trajectory / taskboard, etc.) |

The bar uses `jobs.watchRows` for this session's running and stopping jobs. `jobs.observe` streams output only while a task is expanded. The native controller handles reconnection, retention gaps and user cancellation. Only peers with `job/kill` access see the stop button. The plugin exposes no custom HTTP routes.

## Installation

**Recommended: one-line install from a git source** (build artifacts are committed; a git source doesn't trigger a build):

Web installs into the `web` profile:

```shell
dsh plugin --profile web add azazo1/dsh-task-status
```

Restart `dsh web` afterwards and refresh the browser once.

Desktop installs into the `desktop` profile. That profile is owned exclusively by the Electron app and `dsh plugin` refuses `--profile desktop`, so use the in-app plugin manager: enter the package name or local directory matching the command above at the install entry on the plugins page. Restart the app afterwards and refresh the window once.

Requires DSH `^0.3.0-rc.1` and React 19. Development dependencies pin DSH to `0.3.0-rc.1`.

The `web` and `desktop` profiles run the same Web application; the desktop build only starts an extra Host subprocess and marks `<html>` with the platform, so one package serves both and needs no separate build.

After installing, you can disable or enable the plugin in the Plugins panel on the settings page.

## Usage

Run a background task and the status bar appears (e.g. the model-side `bash` tool with `run_in_background: true`):

```
⚙ 1 background task running
  ● bash-1  for i in $(seq 1 20)…   started 21:30:15   running
```

Click a task row to expand → the output tail scrolls live (a scrollbar appears once it exceeds 10 lines). The status bar disappears automatically when the task finishes.

## Development

```sh
pnpm install
pnpm run build      # tsdown: Node half (lib/index.mjs) + client bundle (lib/client.js)
```

- Data: `src/client/data.ts` (session and output subscriptions)
- client: `src/client/task-status.tsx` (dock-slot status bar)

## License

MIT License (example plugin in the DSH ecosystem).
