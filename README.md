# GlanceLink — Instant Floating Link Previewer

> Trigger with `Alt+Hover`, `Alt+Click`, or `Shift+Hover` on any link to preview the page in a sleek floating card—with automatic Reader Fallback & Split-Peek dock.

**Manifest V3 (`v1.0.0`)** · Local-First · Zero Login · Zero Tracking

![GlanceLink Preview](docs/preview.png)

## What It Can Do (Screenshots)

| 1. Trigger Settings | 2. Floating Shadow DOM Peek |
| :---: | :---: |
| ![1. Trigger Settings](docs/01-overview.png)<br>_Configure Alt+Hover / Alt+Click triggers and reader mode._ | ![2. Floating Shadow DOM Peek](docs/02-action.png)<br>_Previews destination page without opening a new tab._ |

| 3. Docked Split Reader | 4. Reader & Site Mute Controls |
| :---: | :---: |
| ![3. Docked Split Reader](docs/03-controls.png)<br>_Press D to dock the peek card alongside the current page._ | ![4. Reader & Site Mute Controls](docs/04-result.png)<br>_Toggle reader extraction and per-site exclusions cleanly._ |

## Overview
Preview any link in a floating glass card with Reader Fallback and Split-Peek docking. Built using `Toolbar Action Popup, Content Script Page Integration, Background Service Worker` with `chrome.storage.local` persistence and zero external dependencies.

## Features
- Shadow DOM isolated floating preview window (zero host CSS conflict)
- Configurable trigger modes (`Alt+Hover`, `Alt+Click`, `Shift+Hover`), card theme, and Reader font size
- Automatic Reader-Fallback with Open Graph metadata & entity decoding when sites block iframes via `X-Frame-Options`/CSP
- 1-click Split-Peek Right Dock to read side-by-side without opening tabs
- Muted Domains manager with 1-click unmute, Clear All, and Reset Defaults
- Keyboard flow: `Esc` closes, `D` docks, `R` flips Reader view, `C` copies URL, `Enter` opens in tab

## Reset & Data Controls
Dedicated recovery and reset actions are built into the UI so you can clear state cleanly at any point:

- `Clear All`
- `Reset Defaults`

## Permissions & Privacy
**Permissions declared in `manifest.json`:** `storage, activeTab, tabs, scripting`

- **`storage`**: Persists user preferences, rules, and local data inside `chrome.storage` without external servers.
- **`activeTab`**: Grants temporary access to the currently active tab solely upon explicit toolbar or shortcut invocation.
- **`tabs`**: Reads/manages open browser tabs, URLs, or titles only when performing user-initiated tab actions.
- **`scripting`**: Injects local styles or reader/helper scripts into pages when requested.

- **Host access (`<all_urls>`)**: Used solely for local DOM integration without sending page data off-device.

All data stays inside your browser profile. See [PRIVACY.md](PRIVACY.md).

## Install Locally (Developer Mode)
1. Clone or download this repository:
   ```bash
   git clone https://github.com/parthwagh9999/glancelink.git
   ```
2. Open Chrome and go to `chrome://extensions`.
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the cloned `glancelink` folder.

## Project Structure
```text
glancelink/
.gitignore
LICENSE.md
PRIVACY.md
README.md
background.js
manifest.json
content/
  peek_card.js
docs/
  preview.png
  01-overview.png
  02-action.png
  03-controls.png
  04-result.png
icons/
  icon128.png
  icon16.png
  icon48.png
popup/
  popup.css
  popup.html
  popup.js
```

## License
Source-Available for **Personal, Non-Commercial Use Only**. See [LICENSE.md](LICENSE.md).
