// Preload script for Connect Pro Desktop
// Runs in the renderer process before the web page loads.
// We intentionally expose nothing here — the web app should work as-is.
// If you want to expose Node APIs to the renderer, do it here via contextBridge.

const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('ConnectProDesktop', {
    isDesktopApp: true,
    platform: process.platform,
});
