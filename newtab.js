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

// Check whether the Chrome extension storage API is available
function hasChromeStorage() {
    return typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;
}

// ==================== TextPressure ====================
// Vanilla JS port of the React Bits TextPressure component.
// Splits text into character spans and morphs the variable-font axes
// (weight, width, italic) based on cursor proximity — creating a
// "pressure" effect where nearby characters expand and darken.
// Original: https://codepen.io/JuanFuentes/full/rgXKGQ

const TP_dist = (a, b) => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    return Math.sqrt(dx * dx + dy * dy);
};

const TP_getAttr = (distance, maxDist, minVal, maxVal) => {
    const val = maxVal - Math.abs((maxVal * distance) / maxDist);
    return Math.max(minVal, val + minVal);
};

class TextPressure {
    constructor(container, text, options = {}) {
        this.container = container;
        this.text = text;
        this.options = Object.assign({
            fontFamily: 'Roboto Flex',
            width: true,
            weight: true,
            italic: true,
            alpha: false,
            textColor: '#ffffff',
            flex: false,
            stroke: false,
            strokeColor: '#FF0000',
            scale: false
        }, options);

        this.mouse = { x: 0, y: 0 };
        this.cursor = { x: 0, y: 0 };
        this.spans = [];
        this.rafId = null;

        this._onMouseMove = this._onMouseMove.bind(this);
        this._onTouchMove = this._onTouchMove.bind(this);
        this._animate = this._animate.bind(this);
        this._onResize = null;

        this.init();
    }

    init() {
        this.render();
        this._setupListeners();
        this._animate();
    }

    render() {
        this.container.innerHTML = '';
        const chars = this.text.split('');
        this.spans = [];
        chars.forEach((char, i) => {
            const span = document.createElement('span');
            span.textContent = char;
            span.dataset.char = char;
            this.container.appendChild(span);
            this.spans[i] = span;
        });
    }

    _setupListeners() {
        window.addEventListener('mousemove', this._onMouseMove);
        window.addEventListener('touchmove', this._onTouchMove, { passive: true });

        // Initialize mouse position to center of container
        const rect = this.container.getBoundingClientRect();
        this.mouse.x = rect.left + rect.width / 2;
        this.mouse.y = rect.top + rect.height / 2;
        this.cursor.x = this.mouse.x;
        this.cursor.y = this.mouse.y;

        // Debounced resize
        let resizeTimer;
        this._onResize = () => {
            clearTimeout(resizeTimer);
            resizeTimer = setTimeout(() => { /* no-op; fixed font size */ }, 100);
        };
        window.addEventListener('resize', this._onResize);
    }

    _onMouseMove(e) {
        this.cursor.x = e.clientX;
        this.cursor.y = e.clientY;
    }

    _onTouchMove(e) {
        const t = e.touches[0];
        this.cursor.x = t.clientX;
        this.cursor.y = t.clientY;
    }

    _animate() {
        // Smooth mouse interpolation (lerp)
        this.mouse.x += (this.cursor.x - this.mouse.x) / 15;
        this.mouse.y += (this.cursor.y - this.mouse.y) / 15;

        const rect = this.container.getBoundingClientRect();
        const maxDist = rect.width / 2;

        this.spans.forEach(span => {
            if (!span) return;
            const sRect = span.getBoundingClientRect();
            const charCenter = {
                x: sRect.x + sRect.width / 2,
                y: sRect.y + sRect.height / 2
            };
            const d = TP_dist(this.mouse, charCenter);

            const wdth = this.options.width ? Math.floor(TP_getAttr(d, maxDist, 5, 200)) : 100;
            const wght = this.options.weight ? Math.floor(TP_getAttr(d, maxDist, 100, 900)) : 400;
            const italVal = this.options.italic ? TP_getAttr(d, maxDist, 0, 1).toFixed(2) : 0;
            const alphaVal = this.options.alpha ? TP_getAttr(d, maxDist, 0, 1).toFixed(2) : 1;

            const newSettings = `'wght' ${wght}, 'wdth' ${wdth}, 'ital' ${italVal}`;
            if (span.style.fontVariationSettings !== newSettings) {
                span.style.fontVariationSettings = newSettings;
            }
            if (this.options.alpha && span.style.opacity !== alphaVal) {
                span.style.opacity = alphaVal;
            }
        });

        this.rafId = requestAnimationFrame(this._animate);
    }

    updateText(newText) {
        this.text = newText;
        this.render();
    }

    destroy() {
        if (this.rafId) cancelAnimationFrame(this.rafId);
        this.rafId = null;
        window.removeEventListener('mousemove', this._onMouseMove);
        window.removeEventListener('touchmove', this._onTouchMove);
        if (this._onResize) window.removeEventListener('resize', this._onResize);
    }
}

// Global TextPressure instance for the user name
let textPressureInstance = null;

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
    initTextPressure();
    renderShortcuts();
    setupEventListeners();
    initGradientWaves();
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
                userName = result.userName;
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

// Initialize the TextPressure effect on the user's name
function initTextPressure() {
    const container = document.getElementById('textPressureContainer');
    if (!container) return;
    if (textPressureInstance) {
        textPressureInstance.destroy();
    }
    textPressureInstance = new TextPressure(container, userName, {
        fontFamily: 'Roboto Flex',
        textColor: '#ffffff',
        width: true,
        weight: true,
        italic: true,
        alpha: false,
        flex: false
    });
}

// Update the displayed user name
function updateUserNameDisplay() {
    if (textPressureInstance) {
        textPressureInstance.updateText(userName);
    }
}

// Edit name functionality
function setupNameEditing() {
    const editNameBtn = document.getElementById('editNameBtn');
    if (!editNameBtn) return;

    editNameBtn.addEventListener('click', () => {
        const container = document.getElementById('textPressureContainer');
        if (!container) return;

        // Destroy TextPressure so the animation loop stops while editing
        if (textPressureInstance) {
            textPressureInstance.destroy();
            textPressureInstance = null;
        }

        // Replace the container with an input field
        const input = document.createElement('input');
        input.type = 'text';
        input.value = userName;
        input.className = 'name-edit-input';
        input.id = 'textPressureContainer';

        container.replaceWith(input);
        input.focus();
        input.select();

        const saveName = () => {
            const newName = input.value.trim();
            if (newName && newName !== userName) {
                userName = newName;
                saveUserName();
            }

            // Recreate the container and reinitialize TextPressure
            const newContainer = document.createElement('span');
            newContainer.id = 'textPressureContainer';
            newContainer.className = 'text-pressure-container';
            input.replaceWith(newContainer);
            initTextPressure();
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

// Open 3D Room
document.getElementById('open3DRoom')?.addEventListener('click', () => {
    chrome.tabs.create({ url: chrome.runtime.getURL('3droom.html') });
});
