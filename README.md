<p align="center">
  <img src="icons/logo.svg" width="120" alt="QuickLaunch Logo" />
</p>

<h1 align="center">QuickLaunch</h1>

<p align="center">
  A stunning replacement for Chrome's default new tab page — unlimited shortcuts, Google search suggestions, voice search, AI mode, a beautiful glassmorphism UI over an animated WebGL gradient background, and an interactive **3D room** that floats all your shortcuts in space.
</p>

<p align="center">
  <img src="screenshot.png" alt="QuickLaunch New Tab" width="100%" />
</p>

---

## ✨ Features

| Feature | Description |
|---------|-------------|
| 🚀 **Unlimited Shortcuts** | Add as many website shortcuts as you want — no more Chrome's 10-shortcut limit |
| 🔍 **Live Search Suggestions** | Real-time Google autocomplete with rich entity results (images & descriptions) — same endpoint as Google's homepage |
| 🎙️ **Voice Search** | Full-screen voice search overlay with live transcript using the Web Speech API |
| 📷 **Google Lens** | One-click access to Google Lens image search |
| 🤖 **AI Mode** | Jump straight into Google's AI Mode (`udm=50`) with your query pre-filled |
| 🧊 **3D Room** | Launch your shortcuts from an atmospheric WebGL room — orbit, zoom, and click glassmorphism panels to open websites |
| 🌊 **Animated Background** | Real-time WebGL gradient waves with mouse interactivity and parallax |
| 🪟 **Glassmorphism UI** | Frosted glass panels with backdrop blur, layered shadows, and spring-physics animations |
| ✨ **TextPressure Name** | Your name renders with a variable-font pressure effect that morphs as your cursor moves — ported from [React Bits](https://www.reactbits.dev/) |
| 🖱️ **Drag & Drop** | Reorder shortcuts by dragging — changes persist automatically |
| ⚙️ **Settings Page** | Manage shortcuts, import/export as JSON, add via right-click context menu |
| 🎨 **Customizable** | Edit your display name, manage shortcuts, and personalize your experience |

## 📦 Installation

### Load as an Unpacked Extension (Development)

1. **Download** or clone this repository
2. Open Chrome and go to `chrome://extensions/`
3. Enable **Developer mode** (toggle in the top-right corner)
4. Click **Load unpacked** and select the project folder
5. Open a **new tab** — QuickLaunch replaces the default Chrome new tab page

### Install from Chrome Web Store (Coming Soon)

Once published, you'll be able to install directly from the Chrome Web Store with one click.

## 🛠️ Tech Stack

- **Manifest V3** — Chrome extension architecture
- **Vanilla JavaScript** — no frameworks, no build step
- **Three.js** — vendored locally (r160) for the 3D room, with bloom post-processing and OrbitControls
- **WebGL** — animated gradient wave background (ReactBitz-inspired)
- **CSS Glassmorphism** — `backdrop-filter`, layered shadows, custom easing curves
- **Variable Fonts** — Roboto Flex for the TextPressure effect
- **Chrome Storage API** — persistent shortcut & preference storage
- **Google Suggest API** — `client=gws-wiz` endpoint for homepage-accurate suggestions

## 📁 Project Structure

```
chrome extension/
├── manifest.json          # Extension manifest (MV3)
├── newtab.html            # New tab page markup
├── newtab.js              # Main logic: shortcuts, search, voice, TextPressure
├── background.js          # Service worker: context menus, suggestion fallback
├── styles.css             # All styling: glassmorphism, animations, responsive
├── gradient-waves.js      # WebGL animated background renderer
├── options.html           # Settings page markup
├── options.js             # Settings page logic
├── 3droom.html            # 3D room page markup (loading/error screens, UI bar)
├── 3droom.js              # Three.js room: glassmorphism shortcuts, bloom, controls
├── 3droom-fallback.js     # Loading timeout guard if the 3D module fails
├── vendor/three/          # Locally vendored Three.js (build + addons, no CDN needed)
├── screenshot.png         # README screenshot
└── icons/
    ├── logo.svg           # Source vector logo (rocket on gradient circle)
    ├── icon16.png         # 16×16 toolbar icon
    ├── icon48.png         # 48×48 extensions page icon
    └── icon128.png        # 128×128 store icon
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

## 🧊 3D Room

Click the **3D Room** button (footer) to open your shortcuts in an atmospheric, interactive space:

- Panels float in an arc — they **grow out to the left and right** as you add more shortcuts, so the QuickLaunch logo stays in place and never gets covered
- **Drag** to orbit the camera, **scroll** to zoom, and **click** a panel to launch that website
- Glassmorphism-looking panels with favicon thumbnails, an illuminated edge frame, floating motion, and a gentle bloom glow
- Shallow, single-tile fallbacks: if a favicon can't load, a letter tile is shown instead
- Runs fully offline — Three.js (r160) is vendored inside `vendor/three/`, so no CDN is required (and MV3's `script-src 'self'` CSP is respected)
- Back to the new tab with the **← Back** button, or reload the view with **Reset View**

## ⚙️ Customization

- **Edit your name** — Click the pencil icon next to your name. The TextPressure effect reinitializes with the new name instantly.
- **Add shortcuts** — Click the **+** button below the grid, or right-click any webpage and select "Add to QuickLaunch"
- **Reorder** — Drag and drop shortcut tiles to rearrange them (new shortcuts appear in the 3D room automatically)
- **Edit/Delete** — Hover over a shortcut to reveal edit and delete buttons
- **Import/Export** — Use the settings page to back up or restore your shortcuts as JSON

## 📸 Screenshot

The screenshot above shows QuickLaunch in action with:
- The greeting with TextPressure-animated name
- Google search bar with voice, lens, and AI mode buttons
- Shortcut grid with favicons and glassmorphism cards
- The animated WebGL gradient wave background
- The **3D Room** opens your shortcuts in an interactive, floating glassmorphism space

## 📄 License

This project is open source. Feel free to fork, modify, and distribute.

---

<p align="center">
  Built with ✨ by Sparsh Mishra
</p>
