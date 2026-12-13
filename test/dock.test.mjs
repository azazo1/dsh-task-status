import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { JSDOM } from 'jsdom'
import React, { act, createElement as h, useSyncExternalStore } from 'react'
import * as jsx from 'react/jsx-runtime'
import * as ReactDOM from 'react-dom'

test('原生任务流按会话和视图订阅, 展开输出, 权限和确认控制终止, 结束后释放', async t => {
  const { window } = new JSDOM('<section data-conversation-content><div id="root"></div></section><div data-chat-flow></div>')
  const { document, MutationObserver, Node, Element } = window
  Object.assign(globalThis, { window, document, IS_REACT_ACT_ENVIRONMENT: true })
  const { createRoot } = await import('react-dom/client')
  const root = createRoot(document.querySelector('#root'))
  const effects = []
  t.after(async () => {
    await act(async () => root.unmount())
    for (const dispose of effects) dispose?.()
    window.close()
    delete globalThis.document
    delete globalThis.window
    delete globalThis.IS_REACT_ACT_ENVIRONMENT
  })
  let plugin, dock, options
  const modules = {
    react: React, 'react-dom': ReactDOM, 'react/jsx-runtime': jsx,
    '@deepseek-ai/dsh-client-ui-primitives/client': {
      StateDot: () => null, IconChevronDownOutlineRegular: () => null,
      Modal: ({ open, footer }) => open ? h('div', { role: 'dialog' }, footer) : null,
      Button: ({ variant, onClick, children }) => h('button', { 'data-variant': variant, onClick }, children),
    },
  }
  window.__ModuleLoader__ = { load: ({ factory }) => { plugin = factory(name => modules[name]) } }
  vm.runInNewContext(readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8'), {
    window, document, console, Node, Element, MutationObserver, setTimeout, clearTimeout,
  })
  const job = { id: 'bash-a1', label: 'a  b', status: 'running', owner: 's1', startedAt: 42 }
  let snapshot = { rows: { s1: [job, { ...job, id: 'unowned', owner: undefined }] }, observed: {} }
  const listeners = new Set(), watching = new Set(), observing = new Set(), kills = []
  const jobs = {
    state: { getSnapshot: () => snapshot, subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn) } },
    watchRows(id) { watching.add(id); return () => watching.delete(id) },
    observe(owner, id) { observing.add(`${owner}/${id}`); return () => observing.delete(`${owner}/${id}`) },
    async kill(...args) { kills.push(args); return { ok: true } },
  }
  plugin.apply({
    jobs, locale: { register() {} }, effect: fn => effects.push(fn()),
    slots: { inject: (_, fn) => fn(), register(opts, component) { options = opts; dock = component } },
  })
  assert.equal(options.name, 'conversation.input.dock')
  const { hooks, ...actions } = options.inject()
  const render = (sessionId, canKill) => act(async () => root.render(h(dock, {
    ...actions, session: { sessionId }, t: id => id, useSessionAccess: () => canKill,
    useJobs: select => useSyncExternalStore(hooks.jobs.subscribe, () => select(hooks.jobs.getSnapshot())),
  })))
  const query = selector => document.querySelector(selector)
  const click = selector => act(async () => query(selector).click())
  const update = next => act(async () => {
    snapshot = { ...snapshot, ...next }
    for (const listener of listeners) listener()
  })
  await render('s1', false)
  assert.equal(watching.size, 0)
  const chat = document.createElement('div')
  chat.setAttribute('data-chat-flow', '')
  await act(async () => query('section').prepend(chat))
  assert.deepEqual([...watching], ['s1'])
  assert.equal(query('.dts-kill'), null)
  await click('.dts-head')
  assert.equal(document.querySelectorAll('.dts-row').length, 1)
  await click('.dts-row')
  assert.deepEqual([...observing], ['s1/bash-a1'])
  await update({ observed: { [job.id]: { text: '  a\n  b\n', gapBefore: true } } })
  assert.equal(query('.dts-out').textContent, '  a\n  b\n')
  await update({ rows: { s1: [job, { ...job, id: 'bash-a2' }] } })
  assert.ok(query('.dts-count'))
  assert.equal(document.querySelectorAll('.dts-row').length, 2)
  await click('.dts-list > div:last-child .dts-row')
  assert.deepEqual([...observing], ['s1/bash-a2'])
  assert.equal(query('.dts-out'), null)
  await update({ rows: { s1: [job] } })
  assert.equal(observing.size, 0)
  await click('.dts-head')
  assert.equal(observing.size, 0)
  await render('s1', true)
  await click('.dts-kill')
  assert.equal(kills.length, 0)
  await click('[data-variant="primary"]')
  assert.deepEqual(kills, [['s1', job.id]])
  await update({ rows: { s1: [{ ...job, status: 'stopping' }] } })
  assert.equal(query('.dts-kill'), null)
  assert.ok(query('.dts-head'))
  await update({ rows: { s1: [{ ...job, status: 'completed' }] } })
  assert.equal(query('.dts-head'), null)
  await render('s2', true)
  assert.deepEqual([...watching], ['s2'])
  await act(async () => chat.remove())
  assert.equal(watching.size, 0)
  assert.equal(listeners.size, 0)
})
