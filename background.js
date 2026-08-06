// Background service worker for QuickLaunch extension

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

    // Create context menu item
    chrome.contextMenus.create({
        id: 'addToQuickLaunch',
        title: 'Add to QuickLaunch',
        contexts: ['page', 'selection', 'image', 'link']
    });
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