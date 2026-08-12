/**
 * Fallback error handler for the 3D room.
 *
 * This is a classic (non-module) script that runs independently of the ES
 * module in 3droom.js. If the module fails to load — e.g. an importmap
 * resolution error, a missing vendored file, or a syntax error — the module
 * code never executes and the loading screen would stay forever. This script
 * detects that situation and surfaces a readable error to the user.
 */
(function () {
    'use strict';

    var LOADING_TIMEOUT_MS = 15000;

    window.addEventListener('load', function () {
        setTimeout(function () {
            var loading = document.getElementById('loading');
            if (loading && !loading.classList.contains('hidden')) {
                var error = document.getElementById('error');
                if (error) {
                    var title = document.getElementById('errorTitle');
                    var msg = document.getElementById('errorMessage');
                    if (title) title.textContent = 'Loading Timeout';
                    if (msg) msg.textContent =
                        'The 3D experience took too long to load. This usually means ' +
                        'a required file failed to load. Please reload the tab, and if ' +
                        'the problem persists, check the browser console (F12) for details.';
                    loading.classList.add('hidden');
                    error.classList.remove('hidden');
                }
            }
        }, LOADING_TIMEOUT_MS);
    });
})();
