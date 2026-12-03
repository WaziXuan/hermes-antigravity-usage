# Antigravity Usage — Hermes Desktop plugin

Your Google Antigravity plan quota in the Hermes Desktop status bar, in the style of VS Code's *Codex Usage* extension:

```
Gemini 5h 1% · 3h 33m | Week 0% · 6d 22h
```

![status bar and popover](docs/statusbar.png)

- One segment per quota window (`5h`, `Week`), grouped by Antigravity model group (Gemini, Claude/GPT, …): percent and time until reset.
- The chip turns **yellow at 75 % used** and **red at 90 % used**.
- Click → popover with a bar for every window, the exact reset time, a **used / remaining** toggle (remembered) and a Refresh button.
- Refreshes every minute; the countdown ticks every 30 s.
- UI strings: English, 简体中文.

## Requirements

- Hermes Agent 0.23.5 or newer with the desktop app (tested on 0.23.5, Windows).
- The [`antigravity-oauth`](https://github.com/neerazz/hermes-antigravity-oauth) provider plugin, signed in. This plugin only *displays* the quota that provider reports; it is the same data as `/usage` and `hermes usage --provider antigravity-oauth`.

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

The chip calls the gateway's `model.options` method — the same cached usage the model picker reads — and picks the `antigravity-oauth` row. That cache is filled by the provider plugin's `agy -p /usage` call, which does not use a model turn.

## Disclosure

- No network calls of its own, no subprocesses, no telemetry.
- Never reads, stores or sends credentials.
- Stores one preference (show remaining vs used) in plugin storage.

## Credits

The status-bar segment format follows the VS Code *Codex Usage* extension. The data plumbing (`model.options` query, popover bars) is adapted from [Mirinai307/hermes-plugin-model-usage](https://github.com/Mirinai307/hermes-plugin-model-usage) (MIT).

## License

MIT
