<p align="center">
  <img src="icons/logo.svg" width="120" alt="QuickLaunch Logo" />
</p>

<h1 align="center">QuickLaunch</h1>

<p align="center">
  A stunning replacement for Chrome's default new tab page — unlimited shortcuts, live Google search suggestions, voice search, AI mode, a rotating AI news feed, a time-of-day greeting, a beautiful glassmorphism UI over an animated WebGL gradient background, and an interactive <strong>3D room</strong> that floats all your shortcuts in space.
</p>

<p align="center">
  <img src="screenshot.png" alt="QuickLaunch New Tab" width="100%" />
</p>

---

## ✨ Features

| Feature | Description |
|---------|-------------|
| 🚀 **Unlimited Shortcuts** | Add as many website shortcuts as you want — no more Chrome's 10-shortcut limit |
| 📰 **Live AI News** | A rotating news card in the greeting panel keeps you updated with the latest AI news (falls back through Hacker News, TechCrunch, and VentureBeat if a source is unreachable) |
| 👋 **Time-of-Day Greeting** | "Good Morning / Afternoon / Evening / Night" with a time-appropriate emoji (☀️ ⛅ 🌇 🌙) and a matching gradient — based on your local time |
| ✍️ **Animated Name** | Your name renders as a hand-drawn outline that strokes on and wipes to a solid fill — ported from [React Bits](https://reactbits.dev/text-animations/stroke-text) |
| 🔍 **Live Search Suggestions** | Real-time Google autocomplete with rich entity results (images & descriptions) — same endpoint as Google's homepage |
| 🎙️ **Voice Search** | Full-screen voice search overlay with live transcript using the Web Speech API |
| 📷 **Google Lens** | One-click access to Google Lens image search |
| 🤖 **AI Mode** | Jump straight into Google's AI Mode (`udm=50`) with your query pre-filled |
| 🧊 **3D Room** | Launch your shortcuts from an atmospheric WebGL room — orbit, zoom, and click glassmorphism panels to open websites |
| 🌊 **Animated Background** | Real-time WebGL gradient waves with mouse interactivity and parallax |
| 🪟 **Glassmorphism UI** | Frosted glass panels with backdrop blur, layered shadows, and spring-physics animations |
| 🖱️ **Drag & Drop** | Reorder shortcuts by dragging — changes persist automatically |
| 🛟 **Automatic Backups** | Optional one-click backups to `quicklaunch-backup.json` in Downloads, with restore and a one-step “undo” for accidental edits |
| ⚙️ **Settings Page** | Manage shortcuts, back up/restore, import/export JSON, add via right-click context menu |
| 🎨 **Customizable** | Edit your display name, manage shortcuts, and personalize your experience |

## 📦 Installation (Free — no Chrome Web Store needed)

> QuickLaunch is a free, open-source extension loaded directly into Chrome. Since it isn't published to the Chrome Web Store, you install it once manually — this takes about 2 minutes and requires no payment.

### Step-by-step for non-technical users

1. **Download the project as a ZIP**
   - Go to the repository page on GitHub and click the green **Code** button → **Download ZIP**.
   - *(Or, if you have Git: run `git clone https://github.com/SparshMishra09/quicklaunch-chrome-extension.git`)*

2. **Extract the ZIP**
   - Right-click the downloaded file → **Extract All…**.
   - Remember the folder where you extracted it — **do not delete it**, Chrome needs it while the extension is installed.

3. **Open the extensions page**
   - In Chrome, paste this into the address bar and press Enter: `chrome://extensions/`

4. **Enable Developer mode**
   - Toggle **Developer mode** in the top-right corner of the page.

5. **Load the extension**
   - Click **Load unpacked** (top-left).
   - Select the **`chrome extension`** folder you extracted (the one containing `manifest.json`).

6. **Open a new tab** — QuickLaunch replaces Chrome's default new tab page. Done! 🎉

> **Works in Edge too** — the same steps apply in Microsoft Edge (`edge://extensions/`).

> **Before you add your own shortcuts:** open **Settings → Backup & Restore** and turn on **automatic backups** (or click **Download backup now**). Chrome deletes extension storage when the extension is removed, so a backup file is what lets you recover. See [Backups & recovery](#-backups--recovery) below.

### Updating to a new version

Since you're loading it unpacked, updates are manual (it won't auto-update):

1. Download the new ZIP and extract it over the old folder (or clone/fetch with Git).
2. Go to `chrome://extensions/` and click the **↻ Reload** icon on the QuickLaunch card.
3. Open a new tab to see the changes.

### Uninstalling

Just click **Remove** on the QuickLaunch card in `chrome://extensions/`. Chrome deletes the extension's local storage when it is removed, so **download a backup first** if you may reinstall:

- **Settings → Backup & Restore → Download backup now**

If automatic backups were already enabled, the latest `quicklaunch-backup.json` is sitting in your Downloads folder — but a manual backup right before uninstalling is still a good habit.

## 🛟 Backups & recovery

> **Important:** Chrome deletes an extension's local storage when the extension is removed. This is Chrome behavior, and no extension can prevent it from inside the browser. QuickLaunch makes it easy to keep a copy of your shortcuts outside Chrome and restore them in a few clicks.

### Automatic backups (recommended)

1. Open **QuickLaunch Settings** (right-click the toolbar icon → **Options**, or open the settings page from the extension card).
2. In **Backup & Restore** at the top, click **Enable automatic backups**.
3. Chrome asks for permission to save files to your Downloads folder — click **Allow**. This optional permission is only requested when you turn backups on.
4. That's it. About 30 seconds after you add, edit, delete, reorder, or import shortcuts, QuickLaunch saves `quicklaunch-backup.json` to your **Downloads** folder.

The automatic backup:

- Overwrites the same `quicklaunch-backup.json` file with your latest shortcuts, so it doesn't fill Downloads with copies.
- Is skipped while your list is still the six starter shortcuts, so reinstalling can't replace a good backup with the defaults.
- Keeps the previous version inside the extension, so **Restore previous auto-backup** can undo an accidental delete or edit (until the extension is removed).
- Is plain JSON containing your shortcut names, URLs, and display name — keep it private.

### Manual backup

Open **Settings → Backup & Restore → Download backup now**. This downloads a dated file such as `quicklaunch-backup-2026-10-27.json`. Do this before uninstalling, moving the extension folder, or switching Chrome profiles.

### Restore your shortcuts

1. Reinstall/load QuickLaunch.
2. Open **Settings**. **Restore from backup file** is at the top, under **Backup & Restore**.
3. Choose `quicklaunch-backup.json` (or a dated manual backup).
4. Confirm replacing the current list.
5. Refresh the new tab. Your shortcuts and display name are back.

QuickLaunch accepts both the current backup format and the older plain-array JSON files.

### Why did my shortcuts disappear?

- **The extension was removed or Chrome reset it** — Chrome wipes extension storage on removal. Restore from your backup file.
- **The extension folder was moved or re-downloaded to a different path** — an unpacked extension's ID is derived from its folder path, so Chrome treats it as a new extension with empty storage. Keep the folder in the same place, or export first and import after moving.
- **The Chrome profile was reset or recreated** — restore from your backup file.

> **Before uninstalling, moving the extension folder, or switching profiles:** click **Download backup now**. It takes two seconds and is the difference between losing your setup and restoring it.

## 🛠️ How to Use

| Action | How |
|--------|-----|
| Add a shortcut | Click the **+** button (bottom-left), or right-click any webpage → **Add to QuickLaunch** |
| Edit / delete a shortcut | Hover over a tile → use the ✏️ / 🗑️ buttons |
| Reorder shortcuts | Drag and drop tiles — the order saves automatically |
| Edit your name | Click the pencil icon next to your name (max 22 characters) |
| Search the web | Click the search bar and type — suggestions appear live. Enter to search |
| Voice search | Click the 🎙️ microphone icon and speak |
| Image search | Click the 📷 camera icon to open Google Lens |
| AI Mode | Click the ✨ AI button to open Google's AI search with your query pre-filled |
| 3D Room | Click the **3D Room** button in the footer — drag to orbit, scroll to zoom, click a panel to open a site |
| Back up / restore shortcuts | Open **Options** (right-click the toolbar icon → Options) → **Backup & Restore** → enable automatic backups, **Download backup now**, or **Restore from backup file** |
| News feed | The greeting panel shows a live AI news headline that rotates every few seconds |

## 🛠️ Tech Stack

- **Manifest V3** — Chrome extension architecture
- **Vanilla JavaScript** — no frameworks, no build step
- **Three.js** — vendored locally (r160) for the 3D room, with bloom post-processing and OrbitControls
- **GSAP + ScrollTrigger** — vendored locally for the StrokeText draw/fill animation and news transitions
- **WebGL** — animated gradient wave background
- **CSS Glassmorphism** — `backdrop-filter`, layered shadows, custom easing curves
- **Variable & Display Fonts** — Roboto Flex (name wordmark) and Cormorant Garamond (greeting)
- **Chrome Storage API** — persistent shortcut & preference storage
- **Chrome Downloads API (optional)** — automatic JSON backups to the Downloads folder, requested only when the user enables backups
- **Chrome Alarms API** — coalesces rapid shortcut edits into a single backup write
- **Google Suggest API** — `client=gws-wiz` endpoint for homepage-accurate suggestions
- **News APIs** — Google News RSS + Hacker News Algolia + TechCrunch/VentureBeat RSS fallback chain

## 📁 Project Structure

```
chrome extension/
├── manifest.json          # Extension manifest (MV3)
├── newtab.html            # New tab page markup
├── newtab.js              # Main logic: shortcuts, search, voice, greeting, news, StrokeText
├── background.js          # Service worker: context menus, suggestion fallback, auto-backups
├── styles.css             # All styling: glassmorphism, animations, responsive
├── gradient-waves.js      # WebGL animated background renderer
├── options.html           # Settings page markup
├── options.js             # Settings page logic
├── 3droom.html            # 3D room page markup (loading/error screens, UI bar)
├── 3droom.js              # Three.js room: glassmorphism shortcuts, bloom, controls
├── 3droom-fallback.js     # Loading timeout guard if the 3D module fails
├── vendor/gsap/           # Vendored GSAP (gsap.min.js, ScrollTrigger.min.js)
├── vendor/three/          # Locally vendored Three.js (build + addons, no CDN needed)
├── DOCUMENTATION.md       # In-depth technical documentation
├── TESTING.md             # Manual test checklist
├── screenshot.png         # README screenshot
└── icons/
    ├── logo.svg           # Source vector logo (rocket on gradient circle)
    ├── icon16.png         # 16×16 toolbar icon
    ├── icon48.png         # 48×48 extensions page icon
    └── icon128.png        # 128×128 icon
```

## 🔍 How Search Suggestions Work

QuickLaunch uses the **same Google endpoint as Chrome's default new tab** (`client=gws-wiz`), so you get identical suggestions — including rich entity cards with thumbnail images and descriptions (e.g. "Song by Adele", "Fictional character").

- **Primary fetch** runs directly from the new tab page (the manifest's `host_permissions` allows cross-origin requests to `suggestqueries.google.com`)
- **Fallback** routes through the background service worker using `client=chrome` (15 results) if the direct fetch fails
- Suggestions include keyboard navigation (↑/↓/Enter/Esc), text highlighting, and dismissible items

## 🎙️ Voice Search

Click the microphone icon to open a full-screen voice search overlay:
- Pulsing mic animation with a dark blurred backdrop
- **Live interim transcript** displayed as you speak
- Automatically searches when you finish speaking
- Graceful error handling for denied microphone permissions

## 🤖 AI Mode

The AI Mode button opens Google's AI search (`udm=50`) — a conversational AI interface. If you have text in the search bar, it carries your query into AI Mode automatically.

## 📰 AI News Panel

The greeting panel shows a live AI news headline that updates every few seconds:
- Sources are tried in order: **Google News** → **Hacker News** → **TechCrunch** → **VentureBeat**
- The card has a fixed size, so headlines never shift your shortcuts around
- Click a headline to open the full story in a new tab

## 🧊 3D Room

Click the **3D Room** button (footer) to open your shortcuts in an atmospheric, interactive space:

- Panels float in an arc — they **grow out to the left and right** as you add more shortcuts, so the QuickLaunch logo stays in place and never gets covered
- **Drag** to orbit the camera, **scroll** to zoom, and **click** a panel to launch that website
- Glassmorphism-looking panels with favicon thumbnails, an illuminated edge frame, floating motion, and a gentle bloom glow
- Shallow, single-tile fallbacks: if a favicon can't load, a letter tile is shown instead
- Runs fully offline — Three.js (r160) is vendored inside `vendor/three/`, so no CDN is required (and MV3's `script-src 'self'` CSP is respected)
- Back to the new tab with the **← Back** button, or reload the view with **Reset View**

## ⚙️ Customization

- **Edit your name** — Click the pencil icon next to your name (max 22 characters). The StrokeText animation re-runs with the new name instantly.
- **Add shortcuts** — Click the **+** button (bottom-left), or right-click any webpage and select "Add to QuickLaunch"
- **Reorder** — Drag and drop shortcut tiles to rearrange them (new shortcuts appear in the 3D room automatically)
- **Edit/Delete** — Hover over a shortcut to reveal edit and delete buttons
- **Backup/Restore** — Open Settings → **Backup & Restore** to enable automatic backups, download a dated backup, or restore a JSON file

## ❓ Troubleshooting

| Problem | Fix |
|---------|-----|
| The extension doesn't appear after loading | Make sure you selected the **folder** that contains `manifest.json`, and that you have **Developer mode** enabled |
| I deleted the extracted folder and it stopped working | Chrome needs that folder while the extension runs — re-extract the ZIP to the same location, then click **Reload** on the extensions page |
| Shortcuts / name are gone after a restart | Shortcuts are saved in Chrome's local storage, which Chrome deletes if the extension is **removed** or its folder is moved (a new folder path means a new extension ID). Restore from **Settings → Backup & Restore → Restore from backup file**. Enable automatic backups to prevent this |
| Automatic backup isn't appearing in Downloads | Make sure you allowed the downloads permission when enabling backups. If Chrome is set to ask where to save each file, use **Download backup now** instead |
| I moved the extension folder and my shortcuts vanished | Unpacked extension IDs follow the folder path. Export a backup, load the extension from the new path, then import the backup |
| News card says "Could not load AI news" | You may be offline, or all news sources are unreachable — it retries automatically. The card needs an internet connection |
| The 3D room is black / doesn't load | Your device may not support WebGL — the new tab page itself still works normally |

## 📸 Screenshot

The screenshot above shows QuickLaunch in action with:
- The time-of-day greeting with the StrokeText-animated name
- The live AI news panel
- Google search bar with voice, lens, and AI mode buttons
- Shortcut grid with favicons and glassmorphism cards
- The animated WebGL gradient wave background

## 📄 License

This project is open source. Feel free to fork, modify, and distribute.

---

<p align="center">
  Built with ✨ by Sparsh Mishra
</p>