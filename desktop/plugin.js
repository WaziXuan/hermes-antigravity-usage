/**
 * antigravity-usage — Antigravity plan quota in the Hermes Desktop status bar.
 *
 * Status bar text, in the style of VS Code's Codex Usage extension:
 *   Gemini 5h 1% · 4h 57m | Week 1% · 6d 23h
 * one segment per quota window, grouped by Antigravity's model group (Gemini,
 * Claude/GPT, ...). Tint turns yellow at 75% used and red at 90% used.
 * Click → popover with a bar and the exact reset time for every window, a
 * used/remaining toggle and a refresh button.
 *
 * Data: the gateway's `model.options` usage cache (the same one the model
 * picker and `/usage` read). For the `antigravity-oauth` provider that cache
 * is filled by the provider plugin's `agy -p /usage` call, which costs no
 * model turn. This plugin makes no network calls, runs nothing and never
 * touches credentials.
 */
import {
  cn, haptic, host, Popover, PopoverContent, PopoverTrigger, usePluginI18n, useQuery, useValue
} from '@hermes/plugin-sdk'
import { useEffect, useState } from 'react'
import { jsx, jsxs } from 'react/jsx-runtime'

const ID = 'antigravity-usage'
const SHOW_REMAINING_KEY = 'showRemaining'
const WARN_AT = 75 // % used
const ERROR_AT = 90 // % used

let pluginCtx = null

const STRINGS = {
  en: {
    title: 'Antigravity usage — click for details',
    noData: 'no data',
    notSignedIn: 'Antigravity is not signed in. Run `hermes auth add antigravity-oauth`.',
    noProvider: 'antigravity-oauth provider not found. Install hermes-antigravity-oauth.',
    loading: 'Waiting for the first /usage read…',
    used: 'used',
    left: 'left',
    resets: 'Resets',
    unknown: 'unknown',
    showRemaining: 'Show remaining instead of used',
    refresh: 'Refresh',
    refreshing: 'Refreshing…',
    failed: 'Failed to load — click Refresh',
    auto: 'Auto-refreshes every minute · no model turn used'
  },
  zh: {
    title: 'Antigravity 额度 — 点击查看详情',
    noData: '无数据',
    notSignedIn: 'Antigravity 未登录，请运行 `hermes auth add antigravity-oauth`。',
    noProvider: '没有找到 antigravity-oauth provider，请先安装 hermes-antigravity-oauth。',
    loading: '等待第一次 /usage 读取…',
    used: '已用',
    left: '剩余',
    resets: '重置于',
    unknown: '未知',
    showRemaining: '显示剩余而不是已用',
    refresh: '刷新',
    refreshing: '刷新中…',
    failed: '读取失败 — 点刷新重试',
    auto: '每分钟自动刷新 · 不消耗模型额度'
  }
}

// ── data ─────────────────────────────────────────────────────────────────────
function useUsage(sessionId) {
  return useQuery({
    queryKey: ['antigravity-usage-plugin', sessionId || ''],
    queryFn: () =>
      host.request('model.options', sessionId ? { explicit_only: true, session_id: sessionId } : { explicit_only: true }),
    refetchInterval: 60_000,
    staleTime: 30_000
  })
}

function findRow(data) {
  const rows = (data && data.providers) || []
  return rows.find(r => r.slug === 'antigravity-oauth') || rows.find(r => /antigravity/i.test(r.slug || '')) || null
}

function windowsOf(row) {
  const u = row && row.usage
  if (!u) return []
  if (Array.isArray(u.windows)) return u.windows
  if (Array.isArray(u.accounts) && u.accounts.length) return u.accounts[0].windows || []
  return []
}

// "Gemini 5h" → { group: 'Gemini', short: '5h' }; "Claude/GPT 7d" → { group: 'Claude/GPT', short: 'Week' }
function splitLabel(label) {
  const m = String(label || '').match(/^(.*?)\s*\b(5h|7d|1d|24h|weekly|daily|week|day)\b(.*)$/i)
  if (!m) return { group: String(label || 'Quota'), short: '' }
  const kind = m[2].toLowerCase()
  const short = kind === '5h' ? '5h' : /^(7d|weekly|week)$/.test(kind) ? 'Week' : 'Day'
  return { group: m[1].trim() || 'Quota', short: short + (m[3] || '').trim() }
}

const ORDER = { '5h': 0, Day: 1, Week: 2 }

function groupWindows(windows) {
  const groups = []
  const byName = {}
  for (const w of windows) {
    const { group, short } = splitLabel(w.label)
    if (!byName[group]) groups.push((byName[group] = { name: group, windows: [] }))
    byName[group].windows.push({ ...w, short })
  }
  for (const g of groups) g.windows.sort((a, b) => (ORDER[a.short] ?? 9) - (ORDER[b.short] ?? 9))
  return groups
}

const usedPct = w => Math.max(0, Math.min(100, Number(w.used_percent || 0)))

// ── formatting (same rules as vscode-codex-usage) ───────────────────────────
function formatDuration(totalSeconds) {
  if (!Number.isFinite(totalSeconds)) return '?'
  if (totalSeconds <= 0) return '0m'
  const d = Math.floor(totalSeconds / 86400)
  const h = Math.floor((totalSeconds % 86400) / 3600)
  const m = Math.floor((totalSeconds % 3600) / 60)
  if (d > 0) return `${d}d ${h}h`
  if (h > 0) return `${h}h ${m}m`
  return `${m}m`
}

const secondsUntil = iso => (iso ? (new Date(iso).getTime() - Date.now()) / 1000 : NaN)
const shownPct = (w, remaining) => Math.round(remaining ? 100 - usedPct(w) : usedPct(w))

function segment(w, remaining) {
  return `${w.short || w.label} ${shownPct(w, remaining)}% · ${formatDuration(secondsUntil(w.resets_at))}`
}

function color(used) {
  if (used >= ERROR_AT) return 'var(--ui-red,#f14c4c)'
  if (used >= WARN_AT) return 'var(--ui-yellow,#cca700)'
  return 'var(--ui-accent,#0078d4)'
}

function chipStyle(maxUsed) {
  if (maxUsed >= ERROR_AT) return { background: 'color-mix(in srgb, var(--ui-red,#f14c4c) 28%, transparent)' }
  if (maxUsed >= WARN_AT) return { background: 'color-mix(in srgb, var(--ui-yellow,#cca700) 28%, transparent)' }
  return undefined
}

// Small generic "rising arc" glyph (not a vendor logo).
function Glyph() {
  return jsxs('svg', {
    width: 12, height: 12, viewBox: '0 0 16 16', style: { flex: 'none' }, 'aria-hidden': true,
    children: [
      jsx('path', { d: 'M2 13 C 5 3, 11 3, 14 13', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' }, 'a'),
      jsx('circle', { cx: 8, cy: 5.6, r: 1.6, fill: 'currentColor' }, 'b')
    ]
  })
}

// ── UI ───────────────────────────────────────────────────────────────────────
function Bar({ w, remaining, t }) {
  const used = usedPct(w)
  const pct = shownPct(w, remaining)
  const reset = w.resets_at ? new Date(w.resets_at).toLocaleString() : t('unknown')
  return jsxs('div', {
    className: 'flex flex-col gap-0.5',
    children: [
      jsxs('div', {
        className: 'flex items-baseline justify-between gap-2 text-[0.6875rem]',
        children: [
          jsx('span', { className: 'font-medium', children: w.label }),
          jsx('span', {
            className: 'tabular-nums', style: { color: color(used) },
            children: `${pct}% ${remaining ? t('left') : t('used')}`
          })
        ]
      }),
      jsx('div', {
        className: 'h-1.5 w-full overflow-hidden rounded-full bg-(--ui-stroke-secondary)',
        children: jsx('div', {
          className: 'h-full rounded-full',
          style: { width: `${pct}%`, background: color(used), transition: 'width 400ms ease' }
        })
      }),
      jsx('div', {
        className: 'text-[0.625rem] text-(--ui-text-quaternary)',
        children: `${t('resets')} ${reset} (${formatDuration(secondsUntil(w.resets_at))})`
      })
    ]
  })
}

const muted = text => jsx('div', { className: 'text-[0.6875rem] text-(--ui-text-quaternary)', children: text })

function Chip() {
  const t = usePluginI18n(ID)
  const sessionId = useValue(host.state.focusedSessionId)
  const q = useUsage(sessionId)
  const [remaining, setRemaining] = useState(() => !!(pluginCtx && pluginCtx.storage.get(SHOW_REMAINING_KEY, false)))
  const [, tick] = useState(0)

  // Re-render every 30 s so the reset countdown keeps moving between fetches.
  useEffect(() => {
    const id = setInterval(() => tick(n => n + 1), 30_000)
    return () => clearInterval(id)
  }, [])

  const row = findRow(q.data)
  const groups = groupWindows(windowsOf(row))
  const all = groups.flatMap(g => g.windows)
  const maxUsed = all.reduce((m, w) => Math.max(m, usedPct(w)), 0)

  let text
  if (!all.length) text = `Antigravity —`
  else text = groups.map(g => `${g.name} ${g.windows.map(w => segment(w, remaining)).join(' | ')}`).join('   ')

  let status = null
  if (q.data && !row) status = t('noProvider')
  else if (row && row.authenticated === false) status = t('notSignedIn')
  else if (row && !all.length) status = t('loading')

  const toggle = () => {
    const next = !remaining
    setRemaining(next)
    try { pluginCtx && pluginCtx.storage.set(SHOW_REMAINING_KEY, next) } catch (_) {}
  }

  return jsxs(Popover, {
    children: [
      jsx(PopoverTrigger, {
        asChild: true,
        children: jsxs('button', {
          type: 'button',
          title: t('title'),
          onClick: () => haptic('tap'),
          style: chipStyle(maxUsed),
          className: cn(
            'inline-flex h-full items-center gap-1 px-1.5 text-[0.6875rem] tabular-nums whitespace-nowrap transition-colors',
            'text-(--ui-text-tertiary) hover:bg-(--chrome-action-hover) hover:text-foreground'
          ),
          children: [jsx(Glyph, {}, 'g'), jsx('span', { children: text }, 't')]
        })
      }),
      jsx(PopoverContent, {
        side: 'top',
        align: 'end',
        className: 'w-72',
        children: jsxs('div', {
          className: 'flex flex-col gap-3 p-1',
          children: [
            jsx('div', { className: 'text-xs font-semibold', children: 'Antigravity' }),
            status ? muted(status) : null,
            ...groups.map(g =>
              jsxs('div', {
                className: 'flex flex-col gap-1.5',
                children: g.windows.map((w, i) => jsx(Bar, { w, remaining, t }, i))
              }, g.name)
            ),
            jsxs('div', {
              className: 'flex items-center justify-between gap-2 border-t border-(--ui-stroke-secondary) pt-2 text-[0.6875rem]',
              children: [
                jsxs('label', {
                  className: 'flex cursor-pointer items-center gap-1.5 text-(--ui-text-secondary)',
                  children: [
                    jsx('input', { type: 'checkbox', checked: remaining, onChange: toggle }, 'c'),
                    t('showRemaining')
                  ]
                }),
                jsx('button', {
                  type: 'button',
                  className: 'text-(--ui-accent) hover:underline',
                  onClick: () => q.refetch(),
                  children: t('refresh')
                })
              ]
            }),
            muted(q.isFetching ? t('refreshing') : q.isError ? t('failed') : t('auto'))
          ]
        })
      })
    ]
  })
}

export default {
  id: ID,
  name: 'Antigravity Usage',
  register(ctx) {
    pluginCtx = ctx
    ctx.i18n.register(STRINGS)
    ctx.register({ id: 'chip', area: 'statusBar.right', order: 110, render: () => jsx(Chip, {}) })
  }
}
