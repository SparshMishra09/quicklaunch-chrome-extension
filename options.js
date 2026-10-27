// State
let shortcuts = [];
let userName = '';
let autoBackupEnabled = false;
let hasDownloadPermission = false;

// Initialize
document.addEventListener('DOMContentLoaded', async () => {
    await loadShortcuts();
    renderShortcutsList();
    setupEventListeners();
    await initBackupUI();
});

// Load shortcuts from Chrome storage
async function loadShortcuts() {
    return new Promise((resolve) => {
        chrome.storage.local.get(['shortcuts'], (result) => {
            if (result.shortcuts && result.shortcuts.length > 0) {
                shortcuts = result.shortcuts;
            } else {
                // Load defaults if no shortcuts exist
                shortcuts = [
                    { id: '1', name: 'YouTube', url: 'https://youtube.com' },
                    { id: '2', name: 'Netflix', url: 'https://netflix.com' },
                    { id: '3', name: 'ChatGPT', url: 'https://chat.openai.com' },
                    { id: '4', name: 'Gemini', url: 'https://gemini.google.com' },
                    { id: '5', name: 'GitHub', url: 'https://github.com' },
                    { id: '6', name: 'LeetCode', url: 'https://leetcode.com' }
                ];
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

// ---------------------------------------------------------------------------
// Backup & restore
// ---------------------------------------------------------------------------

const BACKUP_KEYS = [
    'autoBackupEnabled',
    'lastBackupAt',
    'lastBackupCount',
    'lastBackupSource',
    'lastBackupError',
    'userName',
    'previousAutoBackup'
];

function getBackupMeta() {
    return new Promise((resolve) => {
        chrome.storage.local.get(BACKUP_KEYS, (meta) => {
            autoBackupEnabled = !!meta.autoBackupEnabled;
            userName = meta.userName || '';
            resolve(meta);
        });
    });
}

function formatBackupDate(timestamp) {
    try {
        return new Date(timestamp).toLocaleString([], {
            dateStyle: 'medium',
            timeStyle: 'short'
        });
    } catch (error) {
        return new Date(timestamp).toLocaleString();
    }
}

async function refreshBackupState() {
    const meta = await getBackupMeta();
    hasDownloadPermission = await chrome.permissions.contains({ permissions: ['downloads'] });
    updateBackupUI(meta);
}

async function initBackupUI() {
    await refreshBackupState();

    const toggle = document.getElementById('autoBackupToggle');
    if (toggle) {
        toggle.addEventListener('click', toggleAutoBackup);
    }

    const restorePreviousBtn = document.getElementById('restorePreviousBtn');
    if (restorePreviousBtn) {
        restorePreviousBtn.addEventListener('click', restorePreviousBackup);
    }

    chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName !== 'local') return;
        if (Object.keys(changes).some((key) => BACKUP_KEYS.includes(key))) {
            refreshBackupState();
        }
    });
}

function updateBackupUI(meta) {
    const status = document.getElementById('backupStatus');
    const note = document.getElementById('backupNote');
    const toggle = document.getElementById('autoBackupToggle');
    const restorePreviousBtn = document.getElementById('restorePreviousBtn');
    const enabled = !!meta.autoBackupEnabled;
    const permissionMissing = enabled && !hasDownloadPermission;

    if (toggle) {
        toggle.textContent = permissionMissing
            ? 'Re-enable automatic backups'
            : (enabled ? 'Disable automatic backups' : 'Enable automatic backups');
        toggle.classList.toggle('is-enabled', enabled && !permissionMissing);
    }

    if (status) {
        let text = 'No backup yet';
        let className = 'backup-status';

        if (permissionMissing) {
            text = 'Download permission needed · click Re-enable';
            className += ' has-error';
        } else if (meta.lastBackupAt) {
            const source = meta.lastBackupSource === 'auto' ? 'Automatic backup' : 'Manual backup';
            const count = meta.lastBackupCount ? ` · ${meta.lastBackupCount} shortcuts` : '';
            text = `${source}: ${formatBackupDate(meta.lastBackupAt)}${count}`;
            className += ' has-backup';
        } else if (enabled) {
            text = 'Automatic backups on · waiting for first change';
            className += ' is-on';
        }

        if (!permissionMissing && meta.lastBackupError) {
            text = meta.lastBackupError;
            className += ' has-error';
        }

        status.textContent = text;
        status.className = className;
    }

    if (note) {
        if (permissionMissing) {
            note.innerHTML = 'Automatic backups need permission. Click <strong>Re-enable automatic backups</strong> and allow Downloads access.';
        } else if (enabled) {
            note.innerHTML = 'Automatic backups are on. A fresh <code>quicklaunch-backup.json</code> is saved to Downloads after you change shortcuts.';
        } else {
            note.innerHTML = 'Turn on automatic backups, or use <strong>Download backup now</strong> after making changes.';
        }
    }

    if (restorePreviousBtn) {
        const hasPrevious = meta.previousAutoBackup &&
            Array.isArray(meta.previousAutoBackup.shortcuts) &&
            meta.previousAutoBackup.shortcuts.length > 0;
        restorePreviousBtn.classList.toggle('hidden', !hasPrevious);
    }
}

async function toggleAutoBackup() {
    if (autoBackupEnabled && hasDownloadPermission) {
        await chrome.storage.local.set({ autoBackupEnabled: false, lastBackupError: '' });
        autoBackupEnabled = false;
        try {
            await chrome.permissions.remove({ permissions: ['downloads'] });
        } catch (error) {
            // The permission may already be gone; disabling backups is enough.
        }
        hasDownloadPermission = false;
        await refreshBackupState();
        return;
    }

    let granted = false;
    try {
        granted = await chrome.permissions.request({ permissions: ['downloads'] });
    } catch (error) {
        alert('Could not enable automatic backups: ' + error.message);
        return;
    }

    if (!granted) {
        alert('Automatic backups need permission to save a file to Downloads. You can still use "Download backup now".');
        await refreshBackupState();
        return;
    }

    await chrome.storage.local.set({ autoBackupEnabled: true, lastBackupError: '' });
    autoBackupEnabled = true;
    hasDownloadPermission = true;

    // Take a backup immediately instead of waiting for the next change.
    chrome.runtime.sendMessage({ action: 'runAutoBackupNow' }, () => {
        if (chrome.runtime.lastError) {
            console.warn('Could not start immediate backup:', chrome.runtime.lastError.message);
        }
    });

    await refreshBackupState();
}

async function restorePreviousBackup() {
    const { previousAutoBackup } = await chrome.storage.local.get('previousAutoBackup');
    if (!previousAutoBackup || !Array.isArray(previousAutoBackup.shortcuts) || !previousAutoBackup.shortcuts.length) {
        alert('No previous backup is available.');
        return;
    }

    const parsedWhen = previousAutoBackup.exportedAt
        ? Date.parse(previousAutoBackup.exportedAt)
        : NaN;
    const when = Number.isNaN(parsedWhen)
        ? 'an earlier session'
        : formatBackupDate(parsedWhen);
    const confirmed = confirm(
        `Restore ${previousAutoBackup.shortcuts.length} shortcuts from the previous backup (${when})?\n\nThis will replace your current list.`
    );
    if (!confirmed) return;

    shortcuts = previousAutoBackup.shortcuts.map((shortcut, index) => ({
        id: String(shortcut.id || Date.now() + index),
        name: shortcut.name,
        url: shortcut.url
    }));

    saveShortcuts();
    if (previousAutoBackup.userName) {
        userName = previousAutoBackup.userName;
        chrome.storage.local.set({ userName });
    }
    renderShortcutsList();
    alert('Previous backup restored.');
}

// Get favicon URL
function getFaviconUrl(url) {
    try {
        const urlObj = new URL(url);
        return `https://www.google.com/s2/favicons?domain=${urlObj.hostname}&sz=64`;
    } catch (e) {
        console.error('Invalid URL:', e);
        return null;
    }
}

// Get fallback icon
function getFallbackIcon(name) {
    return name.charAt(0).toUpperCase();
}

// Render shortcuts list
function renderShortcutsList() {
    const listContainer = document.getElementById('shortcutsList');
    if (!listContainer) return;

    if (shortcuts.length === 0) {
        listContainer.innerHTML = `
            <div class="empty-state">
                <div class="empty-state-icon">🔗</div>
                <div class="empty-state-title">No shortcuts yet</div>
                <div class="empty-state-description">Add your first website shortcut using the form above</div>
            </div>
        `;
        return;
    }

    listContainer.innerHTML = shortcuts.map(shortcut => `
        <div class="shortcut-list-item" data-id="${shortcut.id}">
            <div class="shortcut-list-icon">
                <img src="${getFaviconUrl(shortcut.url)}" alt="${shortcut.name}"
                     class="shortcut-list-favicon">
                <div class="fallback-icon" style="display: none;">
                    ${getFallbackIcon(shortcut.name)}
                </div>
            </div>
            <div class="shortcut-list-info">
                <div class="shortcut-list-name">${shortcut.name}</div>
                <div class="shortcut-list-url">${shortcut.url}</div>
            </div>
            <div class="shortcut-list-actions">
                <button class="icon-btn edit-btn" data-id="${shortcut.id}" title="Edit">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M12 20h9"></path>
                        <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"></path>
                    </svg>
                </button>
                <button class="icon-btn delete delete-btn" data-id="${shortcut.id}" title="Delete">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M3 6h18"></path>
                        <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"></path>
                        <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"></path>
                    </svg>
                </button>
            </div>
        </div>
    `).join('');

    // Add event listeners
    setupShortcutEventListeners();
}

// Setup shortcut event listeners
function setupShortcutEventListeners() {
    // Edit buttons
    document.querySelectorAll('.edit-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const id = btn.dataset.id;
            editShortcut(id);
        });
    });

    // Delete buttons
    document.querySelectorAll('.delete-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const id = btn.dataset.id;
            deleteShortcut(id);
        });
    });

    // Favicon fallback: MV3 CSP blocks inline onerror attributes, so bind the
    // error handler here instead.
    document.querySelectorAll('.shortcut-list-favicon').forEach(img => {
        img.addEventListener('error', () => {
            img.style.display = 'none';
            const fallback = img.nextElementSibling;
            if (fallback) fallback.style.display = 'flex';
        });
    });
}

// Setup event listeners
function setupEventListeners() {
    // Add site button
    const addBtn = document.getElementById('addSiteBtn');
    if (addBtn) {
        addBtn.addEventListener('click', addShortcut);
    }

    // Import button
    const importBtn = document.getElementById('importBtn');
    const importFile = document.getElementById('importFile');
    if (importBtn && importFile) {
        importBtn.addEventListener('click', () => {
            importFile.click();
        });

        importFile.addEventListener('change', handleImport);
    }

    // Export button
    const exportBtn = document.getElementById('exportBtn');
    if (exportBtn) {
        exportBtn.addEventListener('click', handleExport);
    }

    // Enter key on inputs
    const siteNameInput = document.getElementById('siteName');
    const siteUrlInput = document.getElementById('siteUrl');
    
    if (siteUrlInput) {
        siteUrlInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                addShortcut();
            }
        });
    }
}

// Add shortcut
function addShortcut() {
    const nameInput = document.getElementById('siteName');
    const urlInput = document.getElementById('siteUrl');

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

    const newShortcut = {
        id: Date.now().toString(),
        name,
        url
    };

    shortcuts.push(newShortcut);
    saveShortcuts();
    renderShortcutsList();

    // Clear inputs
    nameInput.value = '';
    urlInput.value = '';
    nameInput.focus();
}

// Edit shortcut
function editShortcut(id) {
    const shortcut = shortcuts.find(s => s.id === id);
    if (!shortcut) return;

    const newName = prompt('Enter new name:', shortcut.name);
    if (newName === null) return; // User cancelled

    const newUrl = prompt('Enter new URL:', shortcut.url);
    if (newUrl === null) return; // User cancelled

    if (!newName.trim() || !newUrl.trim()) {
        alert('Please fill in both fields');
        return;
    }

    let url = newUrl.trim();
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
        url = 'https://' + url;
    }

    const index = shortcuts.findIndex(s => s.id === id);
    if (index !== -1) {
        shortcuts[index] = {
            ...shortcuts[index],
            name: newName.trim(),
            url
        };
        saveShortcuts();
        renderShortcutsList();
    }
}

// Delete shortcut
function deleteShortcut(id) {
    if (confirm('Are you sure you want to delete this shortcut?')) {
        shortcuts = shortcuts.filter(s => s.id !== id);
        saveShortcuts();
        renderShortcutsList();
    }
}

// Handle import
function handleImport(e) {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
        // Reset the picker immediately so the same file can be selected again
        // after a validation error.
        e.target.value = '';
        try {
            const parsed = JSON.parse(event.target.result);
            const imported = Array.isArray(parsed)
                ? parsed
                : (parsed && Array.isArray(parsed.shortcuts) ? parsed.shortcuts : null);

            if (!imported) {
                alert('Invalid file format. Expected a QuickLaunch backup file.');
                return;
            }

            const cleaned = imported
                .filter((shortcut) => shortcut &&
                    typeof shortcut.name === 'string' && shortcut.name.trim() &&
                    typeof shortcut.url === 'string' && shortcut.url.trim())
                .map((shortcut, index) => ({
                    id: String(shortcut.id || Date.now() + index),
                    name: shortcut.name.trim(),
                    url: shortcut.url.trim()
                }));

            if (!cleaned.length) {
                alert('This backup does not contain any valid shortcuts.');
                return;
            }

            if (confirm(`This will replace all ${shortcuts.length} existing shortcuts with ${cleaned.length} imported shortcuts. Continue?`)) {
                shortcuts = cleaned;
                saveShortcuts();

                if (!Array.isArray(parsed) && typeof parsed.userName === 'string' && parsed.userName.trim()) {
                    userName = parsed.userName.trim().slice(0, 22);
                    chrome.storage.local.set({ userName });
                }

                renderShortcutsList();
                alert('Shortcuts imported successfully!');
            }
        } catch (error) {
            alert('Error parsing JSON file: ' + error.message);
        }
    };
    reader.readAsText(file);
}

// Handle export
function handleExport() {
    if (shortcuts.length === 0) {
        alert('No shortcuts to export');
        return;
    }

    const payload = {
        version: 1,
        exportedAt: new Date().toISOString(),
        userName,
        shortcuts
    };

    const dataStr = JSON.stringify(payload, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(dataBlob);
    const dateStamp = new Date().toISOString().slice(0, 10);

    const link = document.createElement('a');
    link.href = url;
    link.download = `quicklaunch-backup-${dateStamp}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    chrome.storage.local.set({
        lastBackupAt: Date.now(),
        lastBackupCount: shortcuts.length,
        lastBackupSource: 'manual',
        lastBackupError: ''
    });

    alert('Backup downloaded. Keep it somewhere safe outside Chrome.');
}