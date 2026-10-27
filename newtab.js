// Default shortcuts data
const DEFAULT_SHORTCUTS = [
    { id: '1', name: 'YouTube', url: 'https://youtube.com' },
    { id: '2', name: 'Netflix', url: 'https://netflix.com' },
    { id: '3', name: 'ChatGPT', url: 'https://chat.openai.com' },
    { id: '4', name: 'Gemini', url: 'https://gemini.google.com' },
    { id: '5', name: 'GitHub', url: 'https://github.com' },
    { id: '6', name: 'LeetCode', url: 'https://leetcode.com' }
];

// State
let shortcuts = [];
let editingId = null;
let userName = 'Sparsh Mishra';
let searchDebounceTimer = null;

// Maximum characters allowed for the editable greeting name — keeps the
// StrokeText wordmark from overflowing the greeting panel.
const MAX_NAME_LENGTH = 22;

// Check whether the Chrome extension storage API is available
function hasChromeStorage() {
    return typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;
}

// ==================== StrokeText ====================
// Vanilla JS port of the React Bits StrokeText component.
// Renders the user's name as SVG glyphs whose outlines draw on with GSAP,
// then a fill floods in (fade or left-to-right wipe).
// Original: https://reactbits.dev

const SVG_NS = 'http://www.w3.org/2000/svg';

const STROKE_TEXT_DEFAULTS = {
    text: 'Draw Attention',
    strokeColor: '#A78BFA',
    fillColor: '#F8FAFC',
    strokeWidth: 1.4,
    drawDuration: 1.6,
    fillDelay: 0.2,
    stagger: 0.05,
    ease: 'power2.out',
    trigger: 'mount',
    fillMode: 'wipe',
    fontSize: 128,
    fontWeight: 800,
    letterSpacing: -4,
    reverse: false,
    className: '',
    style: {},
    onMeasured: null
};

class StrokeText {
    constructor(container, options = {}) {
        this.container = container;
        this.opts = Object.assign({}, STROKE_TEXT_DEFAULTS, options);

        this.characters = this._charsOf(this.opts.text);
        this.dash = Math.max(this.opts.fontSize * 7, 200);
        this.box = null;
        this.timeline = null;
        this.scrollTrigger = null;
        this.removeHover = null;
        this._animationSetUp = false;
        this._destroyed = false;

        this.wipeId = 'stroke-text-wipe-' + Math.random().toString(36).slice(2, 10);

        this.fillEnabled = this.opts.fillMode !== 'none';
        this.useWipe = this.fillEnabled && this.opts.fillMode === 'wipe';
        this.fillDuration = Math.max(0.4, this.opts.drawDuration * 0.5);

        this._buildDom();
        this._waitForFontsThenStart();
    }

    _charsOf(text) {
        return Array.from(String(text ?? '').toUpperCase());
    }

    _buildDom() {
        // Root wrapper
        this.root = document.createElement('span');
        this.root.className = 'stroke-text' +
            (this.opts.trigger === 'hover' ? ' stroke-text--hover' : '') +
            (this.opts.className ? ' ' + this.opts.className : '');
        this.root.setAttribute('role', 'img');
        this.root.setAttribute('aria-label', this.characters.join(''));
        Object.assign(this.root.style, this.opts.style);
        this.root.style.setProperty('--stroke-text-height', `${Math.round(this.opts.fontSize * 1.3)}px`);

        // SVG
        this.svg = document.createElementNS(SVG_NS, 'svg');
        this.svg.setAttribute('class', 'stroke-text__svg');
        this.svg.setAttribute('viewBox', `0 ${-this.opts.fontSize} 600 ${this.opts.fontSize * 1.3}`);
        this.svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
        this.svg.setAttribute('aria-hidden', 'true');

        // Initial inline size so the wordmark never balloons before measurement
        const initialW = Math.max(40, Math.round(this.characters.length * this.opts.fontSize * 0.62 + this.opts.fontSize * 0.2));
        const initialH = Math.round(this.opts.fontSize * 1.3);
        this.svg.style.width = `${initialW}px`;
        this.svg.style.height = `${initialH}px`;

        // Wipe clipPath
        if (this.useWipe) {
            this.defs = document.createElementNS(SVG_NS, 'defs');
            this.clipPath = document.createElementNS(SVG_NS, 'clipPath');
            this.clipPath.setAttribute('id', this.wipeId);
            this.clipPath.setAttribute('clipPathUnits', 'userSpaceOnUse');
            this.wipeRect = document.createElementNS(SVG_NS, 'rect');
            this.wipeRect.setAttribute('x', 0);
            this.wipeRect.setAttribute('y', 0);
            this.wipeRect.setAttribute('width', 0);
            this.wipeRect.setAttribute('height', 0);
            this.clipPath.appendChild(this.wipeRect);
            this.defs.appendChild(this.clipPath);
            this.svg.appendChild(this.defs);
        }

        // Stroke (outline) text layer
        this.strokeText = document.createElementNS(SVG_NS, 'text');
        this.strokeText.setAttribute('class', 'stroke-text__stroke');
        this.strokeText.setAttribute('x', 0);
        this.strokeText.setAttribute('y', 0);
        this.strokeText.setAttribute('fill', 'none');
        this.strokeText.setAttribute('stroke', this.opts.strokeColor);
        this.strokeText.setAttribute('stroke-width', this.opts.strokeWidth);
        this.strokeText.setAttribute('stroke-linejoin', 'round');
        this.strokeText.setAttribute('stroke-linecap', 'round');
        this._applyFontStyle(this.strokeText);

        // Fill text layer
        this.fillText = document.createElementNS(SVG_NS, 'text');
        this.fillText.setAttribute('class', 'stroke-text__fill');
        this.fillText.setAttribute('x', 0);
        this.fillText.setAttribute('y', 0);
        this.fillText.setAttribute('fill', this.opts.fillColor);
        this.fillText.setAttribute('stroke', 'none');
        this._applyFontStyle(this.fillText);

        this._renderCharacters();

        this.svg.appendChild(this.strokeText);
        this.svg.appendChild(this.fillText);
        this.root.appendChild(this.svg);
        this.container.appendChild(this.root);
    }

    _applyFontStyle(node) {
        node.style.fontFamily = "'Roboto Flex', sans-serif";
        node.style.fontSize = `${this.opts.fontSize}px`;
        node.style.fontWeight = this.opts.fontWeight;
        node.style.letterSpacing = `${this.opts.letterSpacing}px`;
        node.style.textTransform = 'uppercase';
    }

    _renderCharacters() {
        const rebuild = (parent, attr) => {
            parent.textContent = '';
            this.characters.forEach((char, index) => {
                const tspan = document.createElementNS(SVG_NS, 'tspan');
                tspan.setAttribute(attr, '');
                tspan.textContent = char;
                parent.appendChild(tspan);
            });
        };
        if (this.strokeText) rebuild(this.strokeText, 'data-stroke-char');
        if (this.fillText) rebuild(this.fillText, 'data-fill-char');
    }

    _measure() {
        if (this._destroyed || !this.svg.isConnected) return false;
        let bbox;
        try {
            bbox = this.strokeText.getBBox();
        } catch (err) {
            return false;
        }
        if (!bbox || !bbox.width) return false;

        const pad = Math.max(Number(this.opts.strokeWidth) || 1, this.opts.fontSize * 0.1);
        const next = {
            x: bbox.x - pad,
            y: bbox.y - pad,
            width: bbox.width + pad * 2,
            height: bbox.height + pad * 2
        };

        if (
            this.box &&
            Math.abs(this.box.x - next.x) < 0.5 &&
            Math.abs(this.box.width - next.width) < 0.5 &&
            Math.abs(this.box.y - next.y) < 0.5
        ) {
            return false;
        }
        this.box = next;

        this.svg.setAttribute('viewBox', `${this.box.x} ${this.box.y} ${this.box.width} ${this.box.height}`);
        this.svg.style.width = `${this.box.width}px`;
        this.svg.style.height = `${this.box.height}px`;

        if (this.wipeRect) {
            this.wipeRect.setAttribute('x', this.box.x);
            this.wipeRect.setAttribute('y', this.box.y);
            this.wipeRect.setAttribute('height', this.box.height);
        }

        if (typeof this.opts.onMeasured === 'function') {
            this.opts.onMeasured(this.box);
        }

        return true;
    }

    _targets() {
        const fills = this.fillText ? Array.from(this.fillText.querySelectorAll('[data-fill-char]')) : [];
        return [
            ...Array.from(this.strokeText.querySelectorAll('[data-stroke-char]')),
            ...fills,
            this.wipeRect
        ].filter(Boolean);
    }

    _setStart() {
        const strokes = Array.from(this.strokeText.querySelectorAll('[data-stroke-char]'));
        const fills = Array.from(this.fillText.querySelectorAll('[data-fill-char]'));
        gsap.set(strokes, { strokeDasharray: this.dash, strokeDashoffset: this.dash });
        gsap.set(fills, { opacity: this.useWipe ? 1 : 0 });
        if (this.wipeRect) gsap.set(this.wipeRect, { attr: { width: 0 } });
    }

    _setEnd() {
        const strokes = Array.from(this.strokeText.querySelectorAll('[data-stroke-char]'));
        const fills = Array.from(this.fillText.querySelectorAll('[data-fill-char]'));
        gsap.set(strokes, { strokeDasharray: this.dash, strokeDashoffset: 0 });
        gsap.set(fills, { opacity: this.fillEnabled ? 1 : 0 });
        if (this.wipeRect) gsap.set(this.wipeRect, { attr: { width: this.fillEnabled ? this.box.width : 0 } });
    }

    _buildTimeline() {
        this._setStart();
        const strokes = Array.from(this.strokeText.querySelectorAll('[data-stroke-char]'));
        const fills = Array.from(this.fillText.querySelectorAll('[data-fill-char]'));

        const tl = gsap.timeline({
            paused: true,
            repeat: this.opts.trigger === 'loop' ? -1 : 0,
            repeatDelay: this.opts.trigger === 'loop' ? 0.9 : 0,
            defaults: { overwrite: 'auto' }
        });

        const staggerConfig = this.opts.reverse ? { each: this.opts.stagger, from: 'end' } : this.opts.stagger;

        tl.to(strokes, {
            strokeDashoffset: 0,
            duration: this.opts.drawDuration,
            ease: this.opts.ease,
            stagger: staggerConfig
        }, 0);

        if (this.useWipe && this.wipeRect) {
            tl.to(this.wipeRect, {
                attr: { width: this.box.width },
                duration: this.fillDuration,
                ease: 'power2.inOut'
            }, this.opts.drawDuration + this.opts.fillDelay);
        } else if (this.fillEnabled) {
            tl.to(fills, {
                opacity: 1,
                duration: this.fillDuration,
                ease: 'power2.out',
                stagger: staggerConfig
            }, this.opts.drawDuration + this.opts.fillDelay);
        }

        return tl;
    }

    _setupAnimation() {
        if (this._destroyed || !this.box || typeof gsap === 'undefined') {
            if (typeof gsap !== 'undefined' && this.box) this._setEnd();
            return;
        }

        this._cleanupAnimation();

        const prefersReducedMotion =
            typeof window !== 'undefined' && window.matchMedia &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        if (prefersReducedMotion) {
            this._setEnd();
            return;
        }

        const play = () => {
            this.timeline?.kill();
            this.timeline = this._buildTimeline();
            this.timeline.play(0);
        };

        if (this.opts.trigger === 'hover') {
            this._setEnd();
            this.removeHover = () => this.root.removeEventListener('pointerenter', play);
            this.root.addEventListener('pointerenter', play);
        } else {
            this.timeline = this._buildTimeline();
            if (this.opts.trigger === 'scroll' && typeof ScrollTrigger !== 'undefined') {
                this.scrollTrigger = ScrollTrigger.create({
                    trigger: this.root,
                    start: 'top 82%',
                    once: true,
                    onEnter: () => this.timeline?.play(0)
                });
            } else {
                this.timeline.play(0);
            }
        }
    }

    _waitForFontsThenStart() {
        if (this._destroyed) return;

        // Start the animation exactly once, after the name's font is loaded so
        // the measurement is stable and the draw never restarts mid-play.
        const start = () => {
            if (this._destroyed || this._animationSetUp) return;
            this._measure();
            this._setupAnimation();
            this._animationSetUp = true;
        };

        if (typeof document !== 'undefined' && document.fonts && document.fonts.ready) {
            let settled = false;
            const go = () => {
                if (settled) return;
                settled = true;
                start();
            };
            document.fonts.ready.then(go).catch(go);
            // Hard fallback in case the font promise never settles.
            setTimeout(go, 3500);
        } else {
            start();
        }
    }

    updateText(newText) {
        this.opts.text = newText;
        this.characters = this._charsOf(newText);
        this._renderCharacters();
        this.root.setAttribute('aria-label', this.characters.join(''));
        this._measure();
        this._setupAnimation();
    }

    _cleanupAnimation() {
        if (this.removeHover) {
            this.removeHover();
            this.removeHover = null;
        }
        if (this.scrollTrigger) {
            this.scrollTrigger.kill();
            this.scrollTrigger = null;
        }
        if (this.timeline) {
            this.timeline.kill();
            this.timeline = null;
        }
        if (typeof gsap !== 'undefined') {
            gsap.killTweensOf(this._targets());
        }
    }

    destroy() {
        this._destroyed = true;
        this._cleanupAnimation();
        this.root?.remove();
    }
}

// Global StrokeText instance for the user name
let strokeTextInstance = null;

// Search state
let searchState = {
    query: '',           // the original query typed by the user
    suggestions: [],     // array of suggestion strings currently displayed
    selectedIndex: -1    // currently highlighted suggestion (-1 = none)
};
let isKeyboardNavigating = false;   // prevents input handler refetching during keyboard nav
let removedSuggestions = new Set(); // suggestions dismissed by the user this session
let activeRecognition = null;       // active SpeechRecognition instance

// Initialize
document.addEventListener('DOMContentLoaded', async () => {
    await loadShortcuts();
    await loadUserName();
    updateGreeting();
    initStrokeText();
    renderShortcuts();
    setupEventListeners();
    initGradientWaves();
    initNews();
    initBackupBanner();
});

// Load shortcuts from Chrome storage
async function loadShortcuts() {
    if (!hasChromeStorage()) {
        shortcuts = [...DEFAULT_SHORTCUTS];
        return;
    }
    return new Promise((resolve) => {
        chrome.storage.local.get(['shortcuts'], (result) => {
            if (result.shortcuts && result.shortcuts.length > 0) {
                shortcuts = result.shortcuts;
            } else {
                shortcuts = [...DEFAULT_SHORTCUTS];
                saveShortcuts();
            }
            resolve();
        });
    });
}

// Save shortcuts to Chrome storage
function saveShortcuts() {
    chrome.storage.local.set({ shortcuts }, () => {
        console.log('Shortcuts saved');
    });
}

// Load user name from Chrome storage
async function loadUserName() {
    if (!hasChromeStorage()) {
        updateUserNameDisplay();
        return;
    }
    return new Promise((resolve) => {
        chrome.storage.local.get(['userName'], (result) => {
            if (result.userName && result.userName.trim() !== '') {
                userName = result.userName.trim().slice(0, MAX_NAME_LENGTH);
            } else {
                userName = 'Sparsh Mishra';
                saveUserName();
            }
            updateUserNameDisplay();
            resolve();
        });
    });
}

// Save user name to Chrome storage
function saveUserName() {
    chrome.storage.local.set({ userName }, () => {
        console.log('User name saved:', userName);
    });
}

// Show a small reminder until the user enables automatic backups or dismisses it.
function initBackupBanner() {
    if (!hasChromeStorage()) return;

    const banner = document.getElementById('backupBanner');
    if (!banner) return;

    chrome.storage.local.get(['autoBackupEnabled', 'backupBannerDismissed'], (result) => {
        if (result.backupBannerDismissed) return;
        if (!result.autoBackupEnabled) {
            banner.classList.remove('hidden');
            return;
        }
        // If the setting is on but the permission was revoked, prompt again.
        if (!chrome.permissions || !chrome.permissions.contains) return;
        chrome.permissions.contains({ permissions: ['downloads'] }, (granted) => {
            if (!granted) banner.classList.remove('hidden');
        });
    });

    const actionBtn = document.getElementById('backupBannerAction');
    if (actionBtn) {
        actionBtn.addEventListener('click', () => {
            if (chrome.runtime.openOptionsPage) {
                chrome.runtime.openOptionsPage();
            } else {
                window.open(chrome.runtime.getURL('options.html'));
            }
        });
    }

    const dismissBtn = document.getElementById('backupBannerDismiss');
    if (dismissBtn) {
        dismissBtn.addEventListener('click', () => {
            banner.classList.add('hidden');
            chrome.storage.local.set({ backupBannerDismissed: true });
        });
    }

    // Hide the reminder if backups are enabled from another tab.
    if (chrome.storage.onChanged) {
        chrome.storage.onChanged.addListener((changes, areaName) => {
            if (areaName === 'local' && changes.autoBackupEnabled && changes.autoBackupEnabled.newValue) {
                banner.classList.add('hidden');
            }
        });
    }
}

// Greeting word + emoji based on the user's local time of day.
const GREETING_PERIODS = [
    { period: 'morning',   from: 5,  to: 11, text: 'Good Morning',   emoji: '☀️' },
    { period: 'afternoon', from: 12, to: 16, text: 'Good Afternoon', emoji: '⛅' },
    { period: 'evening',   from: 17, to: 20, text: 'Good Evening',   emoji: '🌇' },
    { period: 'night',     from: 21, to: 4,  text: 'Good Night',     emoji: '🌙' }
];

function greetingPeriod(hour) {
    const h = ((hour % 24) + 24) % 24;
    return GREETING_PERIODS.find((p) => {
        if (p.from <= p.to) return h >= p.from && h <= p.to;
        return h >= p.from || h <= p.to;
    }) || GREETING_PERIODS[3];
}

function greetingForHour(hour) {
    return greetingPeriod(hour).text;
}

function updateGreeting(hour = new Date().getHours()) {
    const p = greetingPeriod(hour);
    const msg = document.getElementById('greetingMessage');
    const emoji = document.getElementById('greetingEmoji');
    if (msg) {
        msg.textContent = p.text;
        msg.classList.remove('period-morning', 'period-afternoon', 'period-evening', 'period-night');
        msg.classList.add('period-' + p.period);
    }
    if (emoji) emoji.textContent = p.emoji;
}

// Lock the greeting panel's width to the name row so long AI headlines can never
// widen the panel and push the shortcuts column sideways.
function syncGreetingPanelWidth() {
    const panel = document.querySelector('.greeting-panel');
    const text = document.getElementById('greetingText');
    if (!panel || !text || !text.scrollWidth) return;
    panel.style.width = `${Math.ceil(text.scrollWidth + 50)}px`;
}

// Initialize the StrokeText effect on the user's name
function initStrokeText() {
    const container = document.getElementById('textPressureContainer');
    if (!container) return;
    if (strokeTextInstance) {
        strokeTextInstance.destroy();
    }
    strokeTextInstance = new StrokeText(container, {
        text: userName,
        strokeColor: '#A78BFA',
        fillColor: '#F8FAFC',
        strokeWidth: 2.4,
        drawDuration: 1.8,
        fillDelay: 0.35,
        stagger: 0.05,
        ease: 'power2.out',
        trigger: 'mount',
        fillMode: 'wipe',
        fontSize: 30,
        fontWeight: 800,
        letterSpacing: -0.5,
        onMeasured: syncGreetingPanelWidth
    });
}

// Update the displayed user name
function updateUserNameDisplay() {
    if (strokeTextInstance) {
        strokeTextInstance.updateText(userName);
    }
}

// Edit name functionality
function setupNameEditing() {
    const editNameBtn = document.getElementById('editNameBtn');
    if (!editNameBtn) return;

    editNameBtn.addEventListener('click', () => {
        const container = document.getElementById('textPressureContainer');
        if (!container) return;

        // Destroy StrokeText so the draw animation stops while editing
        if (strokeTextInstance) {
            strokeTextInstance.destroy();
            strokeTextInstance = null;
        }

        // Replace the container with an input field
        const input = document.createElement('input');
        input.type = 'text';
        input.value = userName;
        input.maxLength = MAX_NAME_LENGTH;
        input.className = 'name-edit-input';
        input.id = 'textPressureContainer';

        container.replaceWith(input);
        input.focus();
        input.select();

        const saveName = () => {
            const newName = input.value.trim().slice(0, MAX_NAME_LENGTH);
            if (newName && newName !== userName) {
                userName = newName;
                saveUserName();
            }

            // Recreate the container and reinitialize StrokeText
            const newContainer = document.createElement('span');
            newContainer.id = 'textPressureContainer';
            newContainer.className = 'stroke-text-host';
            input.replaceWith(newContainer);
            initStrokeText();
        };

        input.addEventListener('blur', saveName);
        input.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                input.blur();
            }
        });
    });
}

// Get favicon URL from a website
function getFaviconUrl(url) {
    try {
        const urlObj = new URL(url);
        // Use Google's favicon service for reliable favicons
        return `https://www.google.com/s2/favicons?domain=${urlObj.hostname}&sz=64`;
    } catch (e) {
        console.error('Invalid URL:', e);
        return null;
    }
}

// Get fallback icon (first letter)
function getFallbackIcon(name) {
    return name.charAt(0).toUpperCase();
}

// Render shortcuts grid
function renderShortcuts() {
    const grid = document.getElementById('shortcutsGrid');
    if (!grid) return;

    if (shortcuts.length === 0) {
        grid.innerHTML = `
            <div class="empty-state" style="grid-column: 1 / -1;">
                <div class="empty-state-icon">🔗</div>
                <div class="empty-state-title">No shortcuts yet</div>
                <div class="empty-state-description">Click the + button to add your first website shortcut</div>
            </div>
        `;
        return;
    }

    grid.innerHTML = shortcuts.map(shortcut => `
        <div class="shortcut-item" data-id="${shortcut.id}" draggable="true">
            <div class="shortcut-actions">
                <button class="shortcut-action-btn edit-btn" data-id="${shortcut.id}" title="Edit">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M12 20h9"></path>
                        <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"></path>
                    </svg>
                </button>
                <button class="shortcut-action-btn delete-btn" data-id="${shortcut.id}" title="Delete">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M3 6h18"></path>
                        <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"></path>
                        <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"></path>
                    </svg>
                </button>
            </div>
            <div class="shortcut-icon">
                <img src="${getFaviconUrl(shortcut.url)}" alt="${shortcut.name}">
                <div class="fallback-icon" style="display: none;">
                    ${getFallbackIcon(shortcut.name)}
                </div>
            </div>
            <div class="shortcut-label">${shortcut.name}</div>
        </div>
    `).join('');

    // Add event listeners to shortcuts
    setupShortcutEventListeners();

    // Favicon fallback: MV3 CSP blocks inline onerror attributes, so bind the
    // error handler here instead. Shows the letter fallback if the icon fails.
    grid.querySelectorAll('.shortcut-icon img').forEach(img => {
        img.addEventListener('error', () => {
            img.style.display = 'none';
            const fallback = img.nextElementSibling;
            if (fallback) fallback.style.display = 'flex';
        });
    });

    updateLayout();
}

// Keep the greeting logo visible: once the shortcuts spill into the third row
// the vertically-centred layout would push the logo up under the browser's
// top bar, so we switch to a side-by-side layout (logo on the left).
function updateLayout() {
    const container = document.querySelector('.container');
    const grid = document.getElementById('shortcutsGrid');
    if (!container || !grid) return;

    const items = grid.querySelectorAll('.shortcut-item');
    if (items.length === 0) {
        container.classList.remove('many-shortcuts');
        return;
    }

    // Measure how many shortcut tiles actually fit on one row
    const itemWidth = items[0].offsetWidth;
    const gap = parseFloat(getComputedStyle(grid).gap) || 0;
    const padLeft = parseFloat(getComputedStyle(grid).paddingLeft) || 0;
    const padRight = parseFloat(getComputedStyle(grid).paddingRight) || 0;
    const usable = grid.clientWidth - padLeft - padRight;
    const perRow = Math.max(1, Math.floor((usable + gap) / (itemWidth + gap)));
    const rows = Math.ceil(items.length / perRow);

    container.classList.toggle('many-shortcuts', rows > 2);
}

// Setup event listeners for shortcuts
function setupShortcutEventListeners() {
    // Click to navigate
    document.querySelectorAll('.shortcut-item').forEach(item => {
        item.addEventListener('click', (e) => {
            if (e.target.closest('.shortcut-action-btn')) return;
            
            const id = item.dataset.id;
            const shortcut = shortcuts.find(s => s.id === id);
            if (shortcut) {
                window.location.href = shortcut.url;
            }
        });

        // Drag events
        item.addEventListener('dragstart', handleDragStart);
        item.addEventListener('dragover', handleDragOver);
        item.addEventListener('drop', handleDrop);
        item.addEventListener('dragend', handleDragEnd);
    });

    // Edit button
    document.querySelectorAll('.edit-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const id = btn.dataset.id;
            editShortcut(id);
        });
    });

    // Delete button
    document.querySelectorAll('.delete-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const id = btn.dataset.id;
            deleteShortcut(id);
        });
    });
}

// Setup main event listeners
function setupEventListeners() {
    // Add shortcut button
    const addBtn = document.getElementById('addShortcutBtn');
    if (addBtn) {
        addBtn.addEventListener('click', () => {
            openModal();
        });
    }

    // Customise Chrome button
    const customiseBtn = document.getElementById('customiseBtn');
    if (customiseBtn) {
        customiseBtn.addEventListener('click', () => {
            if (chrome.runtime.openOptionsPage) {
                chrome.runtime.openOptionsPage();
            } else {
                window.open(chrome.runtime.getURL('options.html'));
            }
        });
    }

// Search functionality
    const searchInput = document.getElementById('searchInput');
    const searchSuggestions = document.getElementById('searchSuggestions');
    const searchBox = document.getElementById('searchBox');

    if (searchInput) {
        // Input event for suggestions
        searchInput.addEventListener('input', (e) => {
            if (isKeyboardNavigating) return;

            const query = e.target.value.trim();
            clearTimeout(searchDebounceTimer);
            searchState.selectedIndex = -1;

            if (query.length < 1) {
                hideSuggestions();
                return;
            }

            // Debounce — short for snappy autocomplete like Chrome
            searchDebounceTimer = setTimeout(() => {
                fetchSearchSuggestions(query);
            }, 120);
        });

        // Keyboard navigation (ArrowUp / ArrowDown / Enter / Escape)
        searchInput.addEventListener('keydown', (e) => {
            if (!searchSuggestions.classList.contains('active')) {
                if (e.key === 'Enter') {
                    const query = searchInput.value.trim();
                    if (query) performSearch(query);
                }
                return;
            }

            const items = searchSuggestions.querySelectorAll('.suggestion-item');

            if (e.key === 'ArrowDown') {
                e.preventDefault();
                searchState.selectedIndex = Math.min(searchState.selectedIndex + 1, items.length - 1);
                updateSelectedSuggestion(items);
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                searchState.selectedIndex = Math.max(searchState.selectedIndex - 1, -1);
                updateSelectedSuggestion(items);
            } else if (e.key === 'Enter') {
                if (searchState.selectedIndex >= 0 && items[searchState.selectedIndex]) {
                    e.preventDefault();
                    const query = items[searchState.selectedIndex].dataset.query;
                    performSearch(query);
                } else {
                    const query = searchInput.value.trim();
                    hideSuggestions();
                    if (query) performSearch(query);
                }
            } else if (e.key === 'Escape') {
                hideSuggestions();
                searchInput.blur();
            }
        });

        // Close suggestions when clicking outside
        document.addEventListener('click', (e) => {
            if (!e.target.closest('.search-box') && !e.target.closest('.search-suggestions')) {
                hideSuggestions();
            }
        });

        // Re-show suggestions when the input is focused with existing text
        searchInput.addEventListener('focus', () => {
            const query = searchInput.value.trim();
            if (query.length >= 1 && searchState.suggestions.length > 0) {
                searchSuggestions.classList.add('active');
            }
        });
    }

    // Setup name editing
    setupNameEditing();

    // Voice search — full-screen overlay with the Web Speech API
    const voiceSearch = document.getElementById('voiceSearch');
    if (voiceSearch) {
        voiceSearch.addEventListener('click', () => startVoiceSearch());
    }

    // Voice overlay cancel button
    const voiceOverlayCancel = document.getElementById('voiceOverlayCancel');
    if (voiceOverlayCancel) {
        voiceOverlayCancel.addEventListener('click', () => stopVoiceSearch());
    }

    // Lens search — open Google Lens
    const lensSearch = document.getElementById('lensSearch');
    if (lensSearch) {
        lensSearch.addEventListener('click', () => {
            window.location.href = 'https://lens.google.com/';
        });
    }

    // AI Mode — Google AI Mode (conversational AI search)
    const aiMode = document.getElementById('aiMode');
    if (aiMode) {
        aiMode.addEventListener('click', () => {
            const query = searchInput ? searchInput.value.trim() : '';
            if (query) {
                window.location.href = `https://www.google.com/search?q=${encodeURIComponent(query)}&udm=50`;
            } else {
                window.location.href = 'https://www.google.com/search?udm=50';
            }
        });
    }

    // Re-evaluate the layout when the window resizes
    window.addEventListener('resize', updateLayout);
}

// Modal functions
function openModal(shortcutId = null) {
    editingId = shortcutId;
    
    const modal = document.getElementById('shortcutModal');
    const nameInput = document.getElementById('modalSiteName');
    const urlInput = document.getElementById('modalSiteUrl');
    const modalTitle = document.getElementById('modalTitle');
    const confirmBtn = document.getElementById('modalConfirmBtn');

    if (shortcutId) {
        const shortcut = shortcuts.find(s => s.id === shortcutId);
        if (shortcut) {
            modalTitle.textContent = 'Edit Shortcut';
            nameInput.value = shortcut.name;
            urlInput.value = shortcut.url;
            confirmBtn.textContent = 'Save';
        }
    } else {
        modalTitle.textContent = 'Add Shortcut';
        nameInput.value = '';
        urlInput.value = '';
        confirmBtn.textContent = 'Add';
    }

    modal.classList.add('active');
    nameInput.focus();
}

function closeModal() {
    const modal = document.getElementById('shortcutModal');
    modal.classList.remove('active');
    editingId = null;
}

function confirmModal() {
    const nameInput = document.getElementById('modalSiteName');
    const urlInput = document.getElementById('modalSiteUrl');
    
    const name = nameInput.value.trim();
    let url = urlInput.value.trim();

    if (!name || !url) {
        alert('Please fill in both fields');
        return;
    }

    // Ensure URL has protocol
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
        url = 'https://' + url;
    }

    if (editingId) {
        // Edit existing
        const index = shortcuts.findIndex(s => s.id === editingId);
        if (index !== -1) {
            shortcuts[index] = {
                ...shortcuts[index],
                name,
                url
            };
        }
    } else {
        // Add new
        const newShortcut = {
            id: Date.now().toString(),
            name,
            url
        };
        shortcuts.push(newShortcut);
    }

    saveShortcuts();
    renderShortcuts();
    closeModal();
}

// Edit shortcut
function editShortcut(id) {
    openModal(id);
}

// Delete shortcut
function deleteShortcut(id) {
    if (confirm('Are you sure you want to delete this shortcut?')) {
        shortcuts = shortcuts.filter(s => s.id !== id);
        saveShortcuts();
        renderShortcuts();
    }
}

// Drag and drop handlers
let draggedItem = null;

function handleDragStart(e) {
    draggedItem = this;
    this.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/html', this.innerHTML);
}

function handleDragOver(e) {
    if (e.preventDefault) {
        e.preventDefault();
    }
    e.dataTransfer.dropEffect = 'move';
    
    if (this !== draggedItem) {
        this.classList.add('drag-over');
    }
    return false;
}

function handleDrop(e) {
    if (e.stopPropagation) {
        e.stopPropagation();
    }

    if (draggedItem !== this) {
        const draggedId = draggedItem.dataset.id;
        const targetId = this.dataset.id;
        
        const draggedIndex = shortcuts.findIndex(s => s.id === draggedId);
        const targetIndex = shortcuts.findIndex(s => s.id === targetId);
        
        if (draggedIndex !== -1 && targetIndex !== -1) {
            const [removed] = shortcuts.splice(draggedIndex, 1);
            shortcuts.splice(targetIndex, 0, removed);
            saveShortcuts();
            renderShortcuts();
        }
    }
    
    return false;
}

function handleDragEnd() {
    this.classList.remove('dragging');
    document.querySelectorAll('.shortcut-item').forEach(item => {
        item.classList.remove('drag-over');
    });
}

// Create modal HTML
function createModal() {
    const modal = document.createElement('div');
    modal.id = 'shortcutModal';
    modal.className = 'modal';
    modal.innerHTML = `
        <div class="modal-content">
            <div class="modal-header">
                <h3 id="modalTitle">Add Shortcut</h3>
                <button class="modal-close" id="modalClose">&times;</button>
            </div>
            <input type="text" id="modalSiteName" class="modal-input" placeholder="Website name" required>
            <input type="url" id="modalSiteUrl" class="modal-input" placeholder="Website URL" required>
            <div class="modal-buttons">
                <button class="modal-btn cancel" id="modalCancel">Cancel</button>
                <button class="modal-btn confirm" id="modalConfirmBtn">Add</button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);

    // Modal event listeners
    document.getElementById('modalClose').addEventListener('click', closeModal);
    document.getElementById('modalCancel').addEventListener('click', closeModal);
    document.getElementById('modalConfirmBtn').addEventListener('click', confirmModal);
    
    // Close on backdrop click
    modal.addEventListener('click', (e) => {
        if (e.target === modal) {
            closeModal();
        }
    });

    // Enter key to submit
    document.getElementById('modalSiteUrl').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            confirmModal();
        }
    });
}

// Create modal on load
createModal();

// Perform a Google search in the current tab
function performSearch(query) {
    const q = (query || '').trim();
    if (q) {
        window.location.href = `https://www.google.com/search?q=${encodeURIComponent(q)}`;
    }
}

// Hide the suggestions dropdown and reset selection
function hideSuggestions() {
    const searchSuggestions = document.getElementById('searchSuggestions');
    const searchBox = document.getElementById('searchBox');
    if (searchSuggestions) searchSuggestions.classList.remove('active');
    if (searchBox) searchBox.classList.remove('has-suggestions');
    searchState.selectedIndex = -1;
}

// Escape HTML to prevent injection in suggestion text
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Bold the portion of a suggestion that matches the user's query
function highlightMatch(text, query) {
    if (!query) return escapeHtml(text);
    const idx = text.toLowerCase().indexOf(query.toLowerCase());
    if (idx === -1) return escapeHtml(text);
    return (
        escapeHtml(text.substring(0, idx)) +
        '<strong>' + escapeHtml(text.substring(idx, idx + query.length)) + '</strong>' +
        escapeHtml(text.substring(idx + query.length))
    );
}

// Update which suggestion is visually selected during keyboard navigation
function updateSelectedSuggestion(items) {
    const searchInput = document.getElementById('searchInput');
    items.forEach((item, i) => {
        item.classList.toggle('selected', i === searchState.selectedIndex);
    });

    // Sync the search box text with the selected suggestion (or restore original query)
    isKeyboardNavigating = true;
    if (searchState.selectedIndex === -1) {
        searchInput.value = searchState.query;
    } else if (items[searchState.selectedIndex]) {
        searchInput.value = items[searchState.selectedIndex].dataset.query;
    }
    isKeyboardNavigating = false;

    // Scroll the selected item into view
    if (searchState.selectedIndex >= 0 && items[searchState.selectedIndex]) {
        items[searchState.selectedIndex].scrollIntoView({ block: 'nearest' });
    }
}

// Parse the JSONP response from Google's homepage endpoint (client=gws-wiz).
// The response looks like: window.google.ac.h([[[text,type,subtypes,entityData?],...],{metadata}])
// Returns an array of { text, description, image } objects.
function parseGwsWizResponse(text) {
    // Extract the JSON data inside the window.google.ac.h(...) wrapper
    const match = text.match(/^window\.google\.ac\.h\((.+)\);?\s*$/s);
    if (!match) return [];
    let data;
    try {
        data = JSON.parse(match[1]);
    } catch (e) {
        return [];
    }
    if (!Array.isArray(data) || !Array.isArray(data[0])) return [];

    return data[0].map(item => {
        if (!Array.isArray(item) || typeof item[0] !== 'string') return null;
        const rawText = item[0];
        const plainText = rawText.replace(/<\/?b>/g, '');
        const entityData = item[3];
        return {
            text: plainText,
            description: (entityData && entityData.zi) || null,
            image: (entityData && entityData.zs) || null
        };
    }).filter(Boolean);
}

// Fetch search suggestions from Google.
// Uses the same endpoint as Google's homepage (client=gws-wiz) so results match
// Chrome's default new tab — including rich entity data (images & descriptions).
// Falls back to the background service worker (client=chrome) if that fails.
async function fetchSearchSuggestions(query) {
    searchState.query = query;

    let suggestions = [];

    // --- Primary: Google homepage endpoint (client=gws-wiz) ---
    // This is the exact same endpoint Chrome's new tab page uses, returning
    // rich entity data (thumbnail images, descriptions like "Song by Adele").
    try {
        const lang = (navigator.language || 'en').split('-')[0];
        const url = `https://suggestqueries.google.com/complete/search?client=gws-wiz&q=${encodeURIComponent(query)}&hl=${lang}`;
        const response = await fetch(url);
        if (response.ok) {
            const text = await response.text();
            suggestions = parseGwsWizResponse(text);
        }
    } catch (err) {
        console.warn('gws-wiz suggestion fetch failed, trying background:', err);
    }

    // --- Fallback: background service worker (client=chrome, 15 results) ---
    if (suggestions.length === 0 && typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
        try {
            const response = await chrome.runtime.sendMessage({
                action: 'fetchSuggestions',
                query: query
            });
            if (response && Array.isArray(response.suggestions)) {
                suggestions = response.suggestions.map(s => ({ text: s, description: null, image: null }));
            }
        } catch (err) {
            console.warn('Background suggestion fetch failed:', err);
        }
    }

    // The query changed while we were fetching — discard stale results
    if (searchState.query !== query) return;

    // Always show the user's exact query as the first item (like Chrome does),
    // and filter out anything they've dismissed this session
    const deduped = suggestions.filter(
        (s, i, arr) => s.text.toLowerCase() !== query.toLowerCase()
            && !removedSuggestions.has(s.text.toLowerCase())
            && arr.findIndex(x => x.text.toLowerCase() === s.text.toLowerCase()) === i
    );
    const allSuggestions = [{ text: query, description: null, image: null }, ...deduped];

    if (allSuggestions.length > 0) {
        displaySearchSuggestions(allSuggestions, query);
    } else {
        hideSuggestions();
    }
}

// Render the suggestion items into the dropdown.
// Each suggestion is { text, description, image } — image/description are
// present only for rich entity results (like Chrome's new tab shows).
function displaySearchSuggestions(suggestions, query) {
    const searchSuggestions = document.getElementById('searchSuggestions');
    const searchBox = document.getElementById('searchBox');
    if (!searchSuggestions) return;

    searchState.suggestions = suggestions.map(s => s.text);
    searchState.suggestionObjects = suggestions;
    searchState.query = query;

    const searchIconSvg = `
        <svg class="suggestion-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="11" cy="11" r="8"></circle>
            <path d="m21 21-4.35-4.35"></path>
        </svg>`;
    const removeIconSvg = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
        </svg>`;

    searchSuggestions.innerHTML = suggestions.map((suggestion, index) => {
        const isQueryItem = index === 0;
        const hasImage = !isQueryItem && suggestion.image;

        // Left side: entity thumbnail (if available) or search icon
        const leftContent = hasImage
            ? `<img class="suggestion-image" src="${escapeHtml(suggestion.image)}" alt="">
               <svg class="suggestion-icon" style="display:none;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                   <circle cx="11" cy="11" r="8"></circle>
                   <path d="m21 21-4.35-4.35"></path>
               </svg>`
            : searchIconSvg;

        // Description line (entity info like "Song by Adele")
        const descHtml = suggestion.description
            ? `<div class="suggestion-description">${escapeHtml(suggestion.description)}</div>`
            : '';

        const removeBtn = isQueryItem ? '' : `
            <button class="suggestion-remove" data-index="${index}" title="Remove">
                ${removeIconSvg}
            </button>`;

        return `
            <div class="suggestion-item${isQueryItem ? ' query-item' : ''}${hasImage ? ' rich' : ''}" data-query="${escapeHtml(suggestion.text)}" data-index="${index}">
                ${leftContent}
                <div class="suggestion-content">
                    <div class="suggestion-text">${highlightMatch(suggestion.text, query)}</div>
                    ${descHtml}
                </div>
                ${removeBtn}
            </div>`;
    }).join('');

    searchSuggestions.classList.add('active');
    if (searchBox) searchBox.classList.add('has-suggestions');

    // Favicon/thumbnail fallback: MV3 CSP blocks inline onerror attributes, so
    // bind the error handler here. Falls back to the search icon on failure.
    searchSuggestions.querySelectorAll('.suggestion-image').forEach(img => {
        img.addEventListener('error', () => {
            img.style.display = 'none';
            const icon = img.parentElement.querySelector('.suggestion-icon');
            if (icon) icon.style.display = 'block';
            img.remove();
        });
    });

    // Click to search
    searchSuggestions.querySelectorAll('.suggestion-item').forEach(item => {
        item.addEventListener('click', (e) => {
            // Ignore clicks on the remove button — handled separately
            if (e.target.closest('.suggestion-remove')) return;
            const q = item.dataset.query;
            performSearch(q);
        });
    });

    // Remove (x) button — removes the suggestion from the list
    searchSuggestions.querySelectorAll('.suggestion-remove').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const idx = parseInt(btn.dataset.index, 10);
            const suggestionObj = suggestions[idx];
            if (suggestionObj) removedSuggestions.add(suggestionObj.text.toLowerCase());

            // Remove from state and re-render
            suggestions.splice(idx, 1);
            searchState.suggestions = suggestions.map(s => s.text);
            searchState.suggestionObjects = suggestions;
            if (suggestions.length === 0) {
                hideSuggestions();
            } else {
                displaySearchSuggestions(suggestions, query);
            }
        });
    });
}

// ==================== Voice Search ====================

function startVoiceSearch() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
        alert('Voice search is not supported in your browser. Please use Chrome.');
        return;
    }

    const overlay = document.getElementById('voiceOverlay');
    const statusEl = document.getElementById('voiceOverlayStatus');
    const transcriptEl = document.getElementById('voiceOverlayTranscript');
    if (!overlay) return;

    // Clear any previous state
    transcriptEl.textContent = '';
    statusEl.textContent = 'Listening...';
    overlay.classList.add('active');

    const recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;
    activeRecognition = recognition;

    let finalTranscript = '';

    recognition.onresult = (event) => {
        finalTranscript = '';
        let interimTranscript = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
            const result = event.results[i];
            if (result.isFinal) {
                finalTranscript += result[0].transcript;
            } else {
                interimTranscript += result[0].transcript;
            }
        }
        transcriptEl.textContent = finalTranscript || interimTranscript;
    };

    recognition.onspeechend = () => {
        recognition.stop();
    };

    recognition.onend = () => {
        activeRecognition = null;
        overlay.classList.remove('active');

        const searchInput = document.getElementById('searchInput');
        if (finalTranscript.trim()) {
            if (searchInput) searchInput.value = finalTranscript.trim();
            performSearch(finalTranscript.trim());
        }
    };

    recognition.onerror = (event) => {
        console.error('Speech recognition error:', event.error);
        activeRecognition = null;
        overlay.classList.remove('active');

        if (event.error === 'no-speech') {
            // Silent — just close the overlay
            return;
        }
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
            alert('Microphone access was denied. Please allow microphone access to use voice search.');
        } else {
            alert('Voice search failed: ' + event.error + '. Please try again.');
        }
    };

    try {
        recognition.start();
    } catch (err) {
        console.error('Failed to start recognition:', err);
        overlay.classList.remove('active');
    }
}

function stopVoiceSearch() {
    if (activeRecognition) {
        activeRecognition.stop();
        activeRecognition = null;
    }
    const overlay = document.getElementById('voiceOverlay');
    if (overlay) overlay.classList.remove('active');
}

// Initialize GradientWaves background
function initGradientWaves() {
    const container = document.getElementById('wavesBackground');
    if (container && typeof GradientWaves !== 'undefined') {
        new GradientWaves(container, {
            horizonColor: '#5227FF',
            waveColor: '#FF9FFC',
            crestColor: '#FFFFFF',
            speed: 0.4,
            amplitude: 2.5,
            waveScale: 0.6,
            waveRatio: 0.9,
            swell: 35,
            turbulence: 20,
            tilt: 1.11,
            zoom: 1.0,
            height: 5.5,
            fogDepth: 15,
            detail: 'medium',
            brightness: 1.0,
            opacity: 1.0,
            mouseInteraction: true,
            parallaxStrength: 0.5,
            grain: true,
            grainIntensity: 0.05
        });
    }
}

// ==================== AI News ====================
// Fetches the latest AI industry headlines from a chain of free sources and
// cycles through them inside the greeting panel with a smooth GSAP transition.

const NEWS_SOURCES = [
    { name: 'Google News', type: 'rss', build: () =>
        'https://news.google.com/rss/search?q=artificial+intelligence&hl=en-US&gl=US&ceid=US:en' },
    { name: 'Hacker News', type: 'hn', build: () =>
        'https://hn.algolia.com/api/v1/search_by_date?query=artificial%20intelligence&tags=story&hitsPerPage=20' },
    { name: 'TechCrunch', type: 'rss', build: () =>
        'https://techcrunch.com/category/artificial-intelligence/feed/' },
    { name: 'VentureBeat', type: 'rss', build: () =>
        'https://venturebeat.com/category/ai/feed/' }
];

const NEWS_INTERVAL_MS = 7000;

let newsItems = [];
let newsIndex = 0;
let newsTimer = null;

// Try each source in order until one yields enough items.
async function fetchNews() {
    for (const source of NEWS_SOURCES) {
        try {
            const res = await fetch(source.build(), { cache: 'no-store' });
            if (!res.ok) continue;
            const raw = await res.text();
            const items = source.type === 'rss' ? parseRssNews(raw) : parseHnNews(raw);
            if (items.length >= 5) {
                newsItems = dedupeNews(items);
                return;
            }
        } catch (err) {
            console.warn('News source failed (' + source.name + '):', err);
        }
    }
}

function parseRssNews(xml) {
    const doc = new DOMParser().parseFromString(xml, 'text/xml');
    if (doc.querySelector('parsererror')) return [];
    return Array.from(doc.querySelectorAll('item')).slice(0, 14).map(item => {
        const title = item.querySelector('title')?.textContent?.trim();
        const link = item.querySelector('link')?.textContent?.trim();
        if (!title || !link) return null;
        const source = item.querySelector('source')?.textContent?.trim() || 'AI News';
        const pubDate = item.querySelector('pubDate')?.textContent;
        return { title, url: link, source, time: new Date(pubDate) };
    }).filter(Boolean);
}

function parseHnNews(json) {
    try {
        const data = JSON.parse(json);
        return (data.hits || []).slice(0, 14).map(hit => ({
            title: (hit.title || hit.story_title || '').trim(),
            url: hit.url || `https://news.ycombinator.com/item?id=${hit.objectID}`,
            source: 'Hacker News',
            time: new Date(hit.created_at)
        })).filter(h => h.title);
    } catch (err) {
        return [];
    }
}

function dedupeNews(items) {
    const seen = new Set();
    return items.filter(item => {
        const key = item.title.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
}

function timeAgo(date) {
    if (!date || isNaN(date.getTime())) return '';
    const s = Math.floor((Date.now() - date.getTime()) / 1000);
    if (s < 60) return 'just now';
    const m = Math.floor(s / 60);
    if (m < 60) return m + 'm ago';
    const h = Math.floor(m / 60);
    if (h < 24) return h + 'h ago';
    const d = Math.floor(h / 24);
    return d + 'd ago';
}

function setNews(item) {
    const headline = document.getElementById('newsHeadline');
    const meta = document.getElementById('newsMeta');
    const sourceLabel = document.getElementById('newsSourceLabel');
    if (headline) {
        headline.textContent = item.title;
        headline.href = item.url;
        headline.title = item.title;
    }
    if (meta) meta.textContent = timeAgo(item.time);
    if (sourceLabel) sourceLabel.textContent = item.source;
}

// Crossfade between the current headline and the next one.
function rotateNews() {
    if (newsItems.length === 0) return;
    const headline = document.getElementById('newsHeadline');
    const meta = document.getElementById('newsMeta');
    const next = newsItems[newsIndex % newsItems.length];
    newsIndex += 1;

    if (!headline) return;

    const fadeOut = () => {
        if (typeof gsap !== 'undefined') {
            gsap.to([headline, meta], {
                opacity: 0,
                y: -8,
                duration: 0.28,
                ease: 'power2.in',
                onComplete: () => {
                    setNews(next);
                    gsap.fromTo([headline, meta], { opacity: 0, y: 10 }, {
                        opacity: 1,
                        y: 0,
                        duration: 0.34,
                        ease: 'power2.out'
                    });
                }
            });
        } else {
            setNews(next);
        }
    };

    // First transition: fade in the freshly-loaded headline.
    if (!headline.dataset.ready) {
        headline.dataset.ready = '1';
        setNews(next);
        if (typeof gsap !== 'undefined') {
            gsap.fromTo([headline, meta], { opacity: 0, y: 10 }, {
                opacity: 1, y: 0, duration: 0.4, ease: 'power2.out'
            });
        }
        return;
    }
    fadeOut();
}

async function initNews() {
    await fetchNews();
    const headline = document.getElementById('newsHeadline');
    const meta = document.getElementById('newsMeta');

    if (newsItems.length === 0) {
        if (headline) headline.textContent = 'Could not load AI news right now.';
        if (meta) meta.textContent = 'Try again on the next new tab.';
        return;
    }

    rotateNews();
    newsTimer = setInterval(rotateNews, NEWS_INTERVAL_MS);
}

// Open 3D Room
document.getElementById('open3DRoom')?.addEventListener('click', () => {
    chrome.tabs.create({ url: chrome.runtime.getURL('3droom.html') });
});
