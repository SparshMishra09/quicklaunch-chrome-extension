// Background service worker for QuickLaunch extension

const AUTO_BACKUP_ALARM = 'quicklaunch-auto-backup';
const AUTO_BACKUP_FILENAME = 'quicklaunch-backup.json';
// Chrome enforces a 30-second minimum for alarms. This coalesces rapid edits
// into one backup, then writes the latest state.
const AUTO_BACKUP_DELAY_MINUTES = 0.5;

const DEFAULT_SHORTCUTS = [
    { name: 'YouTube', url: 'https://youtube.com' },
    { name: 'Netflix', url: 'https://netflix.com' },
    { name: 'ChatGPT', url: 'https://chat.openai.com' },
    { name: 'Gemini', url: 'https://gemini.google.com' },
    { name: 'GitHub', url: 'https://github.com' },
    { name: 'LeetCode', url: 'https://leetcode.com' }
];

function isDefaultShortcutList(shortcuts) {
    if (!Array.isArray(shortcuts) || shortcuts.length !== DEFAULT_SHORTCUTS.length) {
        return false;
    }
    return DEFAULT_SHORTCUTS.every((defaultShortcut) =>
        shortcuts.some((shortcut) =>
            shortcut.name === defaultShortcut.name && shortcut.url === defaultShortcut.url
        )
    );
}

async function scheduleAutoBackup() {
    const { autoBackupEnabled } = await chrome.storage.local.get('autoBackupEnabled');
    if (!autoBackupEnabled) return;

    const existingAlarm = await chrome.alarms.get(AUTO_BACKUP_ALARM);
    if (!existingAlarm) {
        chrome.alarms.create(AUTO_BACKUP_ALARM, { delayInMinutes: AUTO_BACKUP_DELAY_MINUTES });
    }
}

async function runAutoBackup() {
    const { autoBackupEnabled } = await chrome.storage.local.get('autoBackupEnabled');
    if (!autoBackupEnabled) return;

    const hasDownloadPermission = await chrome.permissions.contains({ permissions: ['downloads'] });
    if (!hasDownloadPermission) {
        await chrome.storage.local.set({
            lastBackupError: 'Download permission is not enabled. Open Settings and re-enable automatic backups.'
        });
        return;
    }

    const { shortcuts = [], userName = '' } = await chrome.storage.local.get(['shortcuts', 'userName']);
    if (!Array.isArray(shortcuts) || shortcuts.length === 0) return;

    // Never overwrite a good backup with the six starter shortcuts that are
    // recreated after a fresh install/reinstall.
    if (isDefaultShortcutList(shortcuts)) return;

    const fingerprint = JSON.stringify({ userName, shortcuts });
    const { lastAutoBackupFingerprint = '' } = await chrome.storage.local.get('lastAutoBackupFingerprint');
    if (fingerprint === lastAutoBackupFingerprint) return;

    const payload = {
        version: 1,
        exportedAt: new Date().toISOString(),
        userName,
        shortcuts
    };
    const json = JSON.stringify(payload, null, 2);
    const { lastAutoBackupPayload } = await chrome.storage.local.get('lastAutoBackupPayload');

    try {
        await chrome.downloads.download({
            url: 'data:application/json;charset=utf-8,' + encodeURIComponent(json),
            filename: AUTO_BACKUP_FILENAME,
            conflictAction: 'overwrite',
            saveAs: false
        });

        const updates = {
            lastBackupAt: Date.now(),
            lastBackupCount: shortcuts.length,
            lastBackupSource: 'auto',
            lastBackupError: '',
            lastAutoBackupFingerprint: fingerprint,
            lastAutoBackupPayload: payload
        };

        // Keep one previous version so a mistaken delete/edit can be undone.
        // Only replace it after the new file was written successfully.
        if (lastAutoBackupPayload) {
            updates.previousAutoBackup = lastAutoBackupPayload;
        }

        await chrome.storage.local.set(updates);

        console.log(`QuickLaunch auto-backup saved (${shortcuts.length} shortcuts)`);
    } catch (error) {
        await chrome.storage.local.set({
            lastBackupError: error.message || String(error)
        });
        console.error('QuickLaunch auto-backup failed:', error);
    }
}

// Install event - runs when extension is installed
chrome.runtime.onInstalled.addListener((details) => {
    if (details.reason === 'install') {
        // Set default shortcuts on first install
        chrome.storage.local.set({
            shortcuts: [
                { id: '1', name: 'YouTube', url: 'https://youtube.com' },
                { id: '2', name: 'Netflix', url: 'https://netflix.com' },
                { id: '3', name: 'ChatGPT', url: 'https://chat.openai.com' },
                { id: '4', name: 'Gemini', url: 'https://gemini.google.com' },
                { id: '5', name: 'GitHub', url: 'https://github.com' },
                { id: '6', name: 'LeetCode', url: 'https://leetcode.com' }
            ]
        }, () => {
            console.log('Default shortcuts set');
        });
    }

    // Recreate the context menu. removeAll prevents a duplicate-ID error when
    // the extension is updated or reloaded.
    chrome.contextMenus.removeAll(() => {
        chrome.contextMenus.create({
            id: 'addToQuickLaunch',
            title: 'Add to QuickLaunch',
            contexts: ['page', 'selection', 'image', 'link']
        });
    });
});

// Recreate a pending backup whenever shortcuts or the display name change.
chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local') return;
    if (changes.shortcuts || changes.userName) {
        scheduleAutoBackup().catch((error) => {
            console.warn('QuickLaunch could not schedule an auto-backup:', error);
        });
    }
});

chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === AUTO_BACKUP_ALARM) {
        runAutoBackup().catch((error) => {
            console.error('QuickLaunch auto-backup failed:', error);
        });
    }
});

// Handle context menu clicks
chrome.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId === 'addToQuickLaunch') {
        // Get the URL to add
        let url = info.linkUrl || info.pageUrl;
        let title = tab.title;

        // If it's a selection, use selection text as title
        if (info.selectionText) {
            title = info.selectionText.substring(0, 50);
        }

        // Send message to options page or open options with pre-filled data
        chrome.storage.local.get(['shortcuts'], (result) => {
            const shortcuts = result.shortcuts || [];
            
            const newShortcut = {
                id: Date.now().toString(),
                name: title || 'New Shortcut',
                url: url
            };

            shortcuts.push(newShortcut);
            chrome.storage.local.set({ shortcuts }, () => {
                // Show notification
                chrome.notifications.create({
                    type: 'basic',
                    iconUrl: 'icons/icon48.png',
                    title: 'QuickLaunch',
                    message: `"${newShortcut.name}" has been added to your shortcuts!`,
                    priority: 2
                });
            });
        });
    }
});

// Handle messages from popup or content scripts
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'getShortcuts') {
        chrome.storage.local.get(['shortcuts'], (result) => {
            sendResponse({ shortcuts: result.shortcuts || [] });
        });
        return true; // Indicates async response
    }

    if (request.action === 'addShortcut') {
        chrome.storage.local.get(['shortcuts'], (result) => {
            const shortcuts = result.shortcuts || [];
            shortcuts.push(request.shortcut);
            chrome.storage.local.set({ shortcuts }, () => {
                sendResponse({ success: true });
            });
        });
        return true;
    }

    if (request.action === 'updateShortcut') {
        chrome.storage.local.get(['shortcuts'], (result) => {
            const shortcuts = result.shortcuts || [];
            const index = shortcuts.findIndex(s => s.id === request.shortcut.id);
            if (index !== -1) {
                shortcuts[index] = request.shortcut;
                chrome.storage.local.set({ shortcuts }, () => {
                    sendResponse({ success: true });
                });
            }
        });
        return true;
    }

    if (request.action === 'deleteShortcut') {
        chrome.storage.local.get(['shortcuts'], (result) => {
            const shortcuts = result.shortcuts || [];
            const filtered = shortcuts.filter(s => s.id !== request.id);
            chrome.storage.local.set({ shortcuts: filtered }, () => {
                sendResponse({ success: true });
            });
        });
        return true;
    }

    if (request.action === 'reorderShortcuts') {
        chrome.storage.local.set({ shortcuts: request.shortcuts }, () => {
            sendResponse({ success: true });
        });
        return true;
    }

    // Run an immediate backup after the user enables automatic backups.
    if (request.action === 'runAutoBackupNow') {
        runAutoBackup()
            .then(() => sendResponse({ success: true }))
            .catch((error) => sendResponse({ success: false, error: error.message }));
        return true;
    }

    // Fetch search suggestions from Google (client=chrome = 15 results, matches omnibox)
    if (request.action === 'fetchSuggestions') {
        const query = request.query;
        const url = `https://suggestqueries.google.com/complete/search?client=chrome&q=${encodeURIComponent(query)}&hl=en`;
        
        fetch(url)
            .then(response => response.json())
            .then(data => {
                if (data && data[1]) {
                    sendResponse({ suggestions: data[1] });
                } else {
                    sendResponse({ suggestions: [] });
                }
            })
            .catch(error => {
                console.error('Error fetching suggestions:', error);
                sendResponse({ suggestions: [] });
            });
        return true; // Indicates async response
    }
});

// Handle extension icon click
chrome.action.onClicked.addListener((tab) => {
    // Open options page when extension icon is clicked
    if (chrome.runtime.openOptionsPage) {
        chrome.runtime.openOptionsPage();
    } else {
        chrome.tabs.create({ url: chrome.runtime.getURL('options.html') });
    }
});

console.log('QuickLaunch background service worker loaded');
