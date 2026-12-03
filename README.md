# Antigravity Usage — Hermes Desktop plugin

Your Google Antigravity plan quota in the Hermes Desktop status bar:

```
Gemini 5h 1% · 3h 33m                       (Auto)
Gemini 5h 1% · 3h 33m | Week 0% · 6d 22h    (Both)
```

![status bar and popover](docs/statusbar.png)

- Per Antigravity model group (Gemini, Claude/GPT, …): percent used and time until reset.
- **Status bar mode** (switch in the popover, remembered):
  - **Auto** (default): shows the 5-hour window, and switches to the weekly window once the weekly window is **75 %+ used and tighter than the 5-hour one** (or used up).
  - **5h** / **Week**: always that window.
  - **Both**: every window, VS Code *Codex Usage* style.
- The chip turns **yellow at 75 % used** and **red at 90 % used** on any window, whichever mode is shown.
- Click → popover with a bar for every window, the exact reset time, the mode switch, a **used / remaining** toggle (remembered) and a Refresh button.
- Refreshes every minute; the countdown ticks every 30 s.
- UI strings: English, 简体中文.

## Requirements

- Hermes Agent 0.23.5 or newer with the desktop app (tested on 0.23.5, Windows).
- An Antigravity provider plugin that reports quota to Hermes, signed in — in practice [`antigravity-oauth`](https://github.com/neerazz/hermes-antigravity-oauth) **0.1.7 or newer**. This plugin only *displays* the quota that provider reports; it is the same data as `/usage` and `hermes usage --provider <provider>`.

## Compatibility

This plugin does not query Google itself. It shows what your Antigravity provider plugin hands to Hermes, so it works only with providers that report quota windows:

| Provider plugin (slug) | Reports quota | Shown here |
|---|---|---|
| `antigravity-oauth` 0.1.7+ (`npx hermes-antigravity-oauth`) | yes | ✅ |
| `antigravity-oauth` from the Hermes catalog (pinned at 0.1.2 as of Dec 2026) | no — added in 0.1.7 | ❌ update with `npx hermes-antigravity-oauth --force` |
| `antigravity-subscription-directsdk` (deprecated) | yes | ✅ |
| `antigravity-acp` / `antigravity-acp-replay` | no | ❌ |
| `antigravity-agy` | no | ❌ |
| Antigravity accounts behind CLIProxyAPI | no (use its `/cpa quota`) | ❌ |

If several Antigravity providers are installed, the chip uses the one the focused chat runs on when it has quota, otherwise the first one that reports quota (`antigravity-oauth` first). When the chosen provider reports nothing, the popover says why.

Only `antigravity-oauth` 0.1.13 has been tested live; the `antigravity-subscription-directsdk` label format (`Gemini (5h)`, `Gemini (Weekly)`) is covered by unit tests (`node --test test/`).

## Install

This is a desktop-only plugin (no Python half). Put `desktop/plugin.js` in Hermes' desktop-plugins folder and restart Hermes Desktop.

**Windows (PowerShell)**

```powershell
$d = "$env:LOCALAPPDATA\hermes\desktop-plugins\antigravity-usage"
New-Item -ItemType Directory -Force $d | Out-Null
Invoke-WebRequest https://raw.githubusercontent.com/WaziXuan/hermes-antigravity-usage/main/desktop/plugin.js -OutFile "$d\plugin.js"
```

**macOS / Linux**

```bash
d="${HERMES_HOME:-$HOME/.hermes}/desktop-plugins/antigravity-usage"
mkdir -p "$d"
curl -fsSL https://raw.githubusercontent.com/WaziXuan/hermes-antigravity-usage/main/desktop/plugin.js -o "$d/plugin.js"
```

A plugin placed straight in `desktop-plugins/` loads enabled. If you install it with `hermes plugins install WaziXuan/hermes-antigravity-usage` instead, Hermes treats it as a package and its desktop half starts **disabled**: turn it on under **Capabilities → Plugins**.

To remove it, delete the `desktop-plugins/antigravity-usage` folder and restart Hermes Desktop.

## How it works

The chip calls the gateway's `model.options` method — the same cached usage the model picker reads — and picks an Antigravity provider row (see Compatibility). For `antigravity-oauth` that cache is filled by the provider plugin's `agy -p /usage` call, which does not use a model turn.

## Disclosure

- No network calls of its own, no subprocesses, no telemetry.
- Never reads, stores or sends credentials.
- Stores two display preferences (status-bar mode, used vs remaining) in plugin storage.

## Credits

The status-bar segment format follows the VS Code *Codex Usage* extension. The data plumbing (`model.options` query, popover bars) is adapted from [Mirinai307/hermes-plugin-model-usage](https://github.com/Mirinai307/hermes-plugin-model-usage) (MIT).

## License

MIT
