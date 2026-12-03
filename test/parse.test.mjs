// Unit tests for the pure helpers in desktop/plugin.js (label parsing and
// provider selection). Run with: node --test test/
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// Load plugin.js with the host imports stubbed out, and expose its helpers.
const src = readFileSync(new URL('../desktop/plugin.js', import.meta.url), 'utf8')
  .replace(/^import[\s\S]*?from '@hermes\/plugin-sdk'\n/m, 'const cn=0,haptic=0,host={state:{}},Popover=0,PopoverContent=0,PopoverTrigger=0,usePluginI18n=0,useQuery=0,useValue=0\n')
  .replace(/^import .* from 'react'\n/m, 'const useEffect=0,useState=0\n')
  .replace(/^import .* from 'react\/jsx-runtime'\n/m, 'const jsx=0,jsxs=0\n')
  .replace('export default {', 'export { splitLabel, groupWindows, findRow, windowsOf, pickWindows, STRINGS }\nexport default {')
const mod = await import('data:text/javascript,' + encodeURIComponent(src))
const { splitLabel, groupWindows, findRow, pickWindows, STRINGS } = mod

test('antigravity-oauth labels', () => {
  assert.deepEqual(splitLabel('Gemini 5h'), { group: 'Gemini', short: '5h' })
  assert.deepEqual(splitLabel('Gemini 7d'), { group: 'Gemini', short: 'Week' })
  assert.deepEqual(splitLabel('Claude/GPT 5h'), { group: 'Claude/GPT', short: '5h' })
  assert.deepEqual(splitLabel('Gemini 7d (argon)'), { group: 'Gemini', short: 'Week (argon)' })
})

test('antigravity-subscription-directsdk labels', () => {
  assert.deepEqual(splitLabel('Gemini (5h)'), { group: 'Gemini', short: '5h' })
  assert.deepEqual(splitLabel('Gemini (Weekly)'), { group: 'Gemini', short: 'Week' })
  assert.deepEqual(splitLabel('Gemini 4 Argon (Weekly)'), { group: 'Gemini 4 Argon', short: 'Week' })
})

test('unknown labels fall back to the whole label as group', () => {
  assert.deepEqual(splitLabel('Monthly credits'), { group: 'Monthly credits', short: '' })
  assert.deepEqual(splitLabel(''), { group: 'Quota', short: '' })
})

test('groupWindows groups by model group and orders 5h before Week', () => {
  const g = groupWindows([
    { label: 'Gemini 7d', used_percent: 1 },
    { label: 'Gemini 5h', used_percent: 2 },
    { label: 'Claude/GPT (Weekly)', used_percent: 3 }
  ])
  assert.deepEqual(g.map(x => x.name), ['Gemini', 'Claude/GPT'])
  assert.deepEqual(g[0].windows.map(w => w.short), ['5h', 'Week'])
})

const win = label => ({ label, used_percent: 1, resets_at: null })

test('findRow prefers the focused chat provider when it has quota', () => {
  const data = {
    provider: 'antigravity-subscription-directsdk',
    providers: [
      { slug: 'antigravity-oauth', authenticated: true, usage: { windows: [win('Gemini 5h')] } },
      { slug: 'antigravity-subscription-directsdk', authenticated: true, usage: { windows: [win('Gemini (5h)')] } }
    ]
  }
  assert.equal(findRow(data).slug, 'antigravity-subscription-directsdk')
})

test('findRow skips a provider without quota for one that has it', () => {
  const data = {
    provider: 'antigravity-agy',
    providers: [
      { slug: 'antigravity-agy', authenticated: true },
      { slug: 'antigravity-oauth', authenticated: true, usage: { windows: [win('Gemini 5h')] } }
    ]
  }
  assert.equal(findRow(data).slug, 'antigravity-oauth')
})

test('findRow falls back to the current provider, then signed-in ones', () => {
  assert.equal(findRow({ provider: 'antigravity-acp', providers: [{ slug: 'antigravity-oauth', authenticated: false }, { slug: 'antigravity-acp', authenticated: true }] }).slug, 'antigravity-acp')
  assert.equal(findRow({ provider: 'openrouter', providers: [{ slug: 'antigravity-agy', authenticated: true }, { slug: 'antigravity-oauth', authenticated: true }] }).slug, 'antigravity-oauth')
  assert.equal(findRow({ providers: [{ slug: 'anthropic' }] }), null)
  assert.equal(findRow({ providers: [] }), null)
})

test('pooled accounts are read from the first account', () => {
  const data = { providers: [{ slug: 'antigravity-oauth', usage: { accounts: [{ windows: [win('Gemini 5h')] }] } }] }
  assert.equal(findRow(data).slug, 'antigravity-oauth')
})

const pair = (five, week) => groupWindows([
  { label: 'Gemini 5h', used_percent: five },
  { label: 'Gemini 7d', used_percent: week }
])[0].windows
const picked = (five, week, mode) => pickWindows(pair(five, week), mode).map(w => w.short)

test('auto shows 5h while the weekly window is fine', () => {
  assert.deepEqual(picked(10, 30, 'auto'), ['5h'])
  assert.deepEqual(picked(90, 80, 'auto'), ['5h']) // 5h is the tighter one
  assert.deepEqual(picked(0, 74, 'auto'), ['5h'])  // below the 75% switch point
})

test('auto switches to Week once weekly is 75%+ and tighter than 5h', () => {
  assert.deepEqual(picked(10, 75, 'auto'), ['Week'])
  assert.deepEqual(picked(50, 92, 'auto'), ['Week'])
  assert.deepEqual(picked(100, 100, 'auto'), ['Week']) // weekly exhausted always wins
})

test('fixed modes and both', () => {
  assert.deepEqual(picked(10, 95, '5h'), ['5h'])
  assert.deepEqual(picked(10, 5, 'week'), ['Week'])
  assert.deepEqual(picked(10, 5, 'both'), ['5h', 'Week'])
})

test('a group with one window shows it in every mode', () => {
  const only = groupWindows([{ label: 'Gemini 7d', used_percent: 3 }])[0].windows
  for (const m of ['auto', '5h', 'week', 'both']) assert.deepEqual(pickWindows(only, m).map(w => w.short), ['Week'])
})

test('both locales define the same keys', () => {
  assert.deepEqual(Object.keys(STRINGS.zh).sort(), Object.keys(STRINGS.en).sort())
})
