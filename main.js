// Connect Pro Desktop - Electron main process
// Wraps the Connect Pro web app in a native Windows window
// with custom branding, auto-update, and a Help menu.

const { app, BrowserWindow, Menu, dialog, shell, session } = require('electron');
const { autoUpdater } = require('electron-updater');
const log = require('electron-log');
const path = require('path');

// ----- Configuration -----
const APP_URL = process.env.CONNECT_PRO_URL || 'http://65.20.81.106';
// When you buy your domain, change the default above to e.g.: 'https://connectpro.kruvtech.in'

// ----- Allow microphone / WebRTC on insecure (HTTP) origin -----
// navigator.mediaDevices is normally undefined on HTTP. This Chrome flag tells
// the embedded Chromium to treat our backend URL as a secure context anyway,
// which makes the voice bot work without HTTPS. Once we move to HTTPS, this
// becomes unnecessary but is harmless.
// MUST be called BEFORE app.whenReady().
try {
    const origin = new URL(APP_URL).origin;
    app.commandLine.appendSwitch('unsafely-treat-insecure-origin-as-secure', origin);
    app.commandLine.appendSwitch('disable-features', 'BlockInsecurePrivateNetworkRequests');
} catch (e) {
    // If APP_URL is malformed, fall through — voice may not work but app still loads
    console.warn('Could not parse APP_URL for secure-origin switch:', e);
}

// ----- Logging -----
log.transports.file.level = 'info';
autoUpdater.logger = log;
log.info(`Connect Pro Desktop ${app.getVersion()} starting...`);

// ----- Single instance lock (prevent multiple windows) -----
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
    app.quit();
}

let mainWindow = null;
let updateAvailable = false;

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1280,
        height: 800,
        minWidth: 900,
        minHeight: 600,
        title: 'Connect Pro',
        icon: path.join(__dirname, 'build', 'icon.ico'),
        backgroundColor: '#ffffff',
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
            // Allow mic/camera in webview without HTTPS hassles
            webSecurity: true,
        },
        show: false, // wait until ready-to-show to avoid white flash
    });

    mainWindow.once('ready-to-show', () => {
        mainWindow.show();
    });

    mainWindow.loadURL(APP_URL);

    // Open external links (like ServiceNow URLs) in user's default browser
    mainWindow.webContents.setWindowOpenHandler(({ url }) => {
        // Allow same-origin popups, open external in browser
        try {
            const target = new URL(url);
            const home = new URL(APP_URL);
            if (target.host === home.host) {
                return { action: 'allow' };
            }
        } catch (_) { /* fall through */ }
        shell.openExternal(url);
        return { action: 'deny' };
    });

    mainWindow.on('closed', () => {
        mainWindow = null;
    });
}

// ----- Microphone permissions (auto-grant for our app) -----
function setupPermissions() {
    session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
        // Auto-grant mic/camera so user doesn't see Chrome's permission prompt every time
        if (
            permission === 'media' ||
            permission === 'audioCapture' ||
            permission === 'microphone' ||
            permission === 'camera'
        ) {
            return callback(true);
        }
        callback(false);
    });
}

// ----- Custom application menu (with Help) -----
function buildMenu() {
    const template = [
        {
            label: '&File',
            submenu: [
                {
                    label: 'Reload',
                    accelerator: 'CmdOrCtrl+R',
                    click: () => mainWindow && mainWindow.reload(),
                },
                { type: 'separator' },
                {
                    label: 'Quit',
                    accelerator: 'CmdOrCtrl+Q',
                    click: () => app.quit(),
                },
            ],
        },
        {
            label: '&Edit',
            submenu: [
                { role: 'undo' },
                { role: 'redo' },
                { type: 'separator' },
                { role: 'cut' },
                { role: 'copy' },
                { role: 'paste' },
                { role: 'selectAll' },
            ],
        },
        {
            label: '&View',
            submenu: [
                { role: 'resetZoom' },
                { role: 'zoomIn' },
                { role: 'zoomOut' },
                { type: 'separator' },
                { role: 'togglefullscreen' },
                { type: 'separator' },
                {
                    label: 'Toggle Developer Tools',
                    accelerator: 'CmdOrCtrl+Shift+I',
                    click: () => {
                        if (mainWindow) {
                            mainWindow.webContents.toggleDevTools();
                        }
                    },
                },
            ],
        },
        {
            label: '&Help',
            submenu: [
                {
                    label: 'Check for Updates...',
                    click: () => checkForUpdatesManually(),
                },
                { type: 'separator' },
                {
                    label: 'Visit Connect Pro Website',
                    click: () => shell.openExternal('https://kruvtech.in'),
                },
                {
                    label: 'Report a Problem',
                    click: () => shell.openExternal('mailto:admin@kruvtech.in?subject=Connect Pro Issue'),
                },
                { type: 'separator' },
                {
                    label: 'About Connect Pro',
                    click: () => showAboutDialog(),
                },
            ],
        },
    ];

    Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function showAboutDialog() {
    dialog.showMessageBox(mainWindow, {
        type: 'info',
        title: 'About Connect Pro',
        message: 'Connect Pro',
        detail:
            `Version: ${app.getVersion()}\n` +
            `An AI-powered IT support assistant\n\n` +
            `Built by KRUV Tech\n` +
            `https://kruvtech.in\n\n` +
            `Copyright © 2026 KRUV Tech`,
        buttons: ['OK'],
        icon: path.join(__dirname, 'build', 'icon.png'),
    });
}

// ----- Auto-update logic -----
let manualCheckInProgress = false;

function setupAutoUpdater() {
    // Check automatically on startup (silent) — and again every hour
    autoUpdater.autoDownload = true;        // download new version in background
    autoUpdater.autoInstallOnAppQuit = true; // install when user closes the app

    autoUpdater.on('checking-for-update', () => {
        log.info('Checking for updates...');
    });

    autoUpdater.on('update-available', (info) => {
        log.info(`Update available: ${info.version}`);
        updateAvailable = true;
        if (manualCheckInProgress) {
            manualCheckInProgress = false;
            dialog.showMessageBox(mainWindow, {
                type: 'info',
                title: 'Update Available',
                message: `A new version of Connect Pro is available!`,
                detail:
                    `Current version: ${app.getVersion()}\n` +
                    `New version: ${info.version}\n\n` +
                    `The update is being downloaded in the background.\n` +
                    `It will be installed automatically when you close Connect Pro.`,
                buttons: ['OK'],
                icon: path.join(__dirname, 'build', 'icon.png'),
            });
        }
    });

    autoUpdater.on('update-not-available', (info) => {
        log.info('No updates available.');
        if (manualCheckInProgress) {
            manualCheckInProgress = false;
            dialog.showMessageBox(mainWindow, {
                type: 'info',
                title: 'Up to Date',
                message: `Connect Pro is up to date.`,
                detail: `You're running the latest version: ${app.getVersion()}`,
                buttons: ['OK'],
                icon: path.join(__dirname, 'build', 'icon.png'),
            });
        }
    });

    autoUpdater.on('update-downloaded', (info) => {
        log.info(`Update downloaded: ${info.version}`);
        // Will be installed on quit (autoInstallOnAppQuit = true)
    });

    autoUpdater.on('error', (err) => {
        log.error('Auto-update error:', err);
        if (manualCheckInProgress) {
            manualCheckInProgress = false;
            dialog.showMessageBox(mainWindow, {
                type: 'warning',
                title: 'Update Check Failed',
                message: 'Could not check for updates.',
                detail:
                    `Please check your internet connection and try again.\n\n` +
                    `Error: ${err.message || err}`,
                buttons: ['OK'],
                icon: path.join(__dirname, 'build', 'icon.png'),
            });
        }
    });

    // Silent check on startup
    setTimeout(() => {
        autoUpdater.checkForUpdates().catch((e) => log.error('Startup update check failed:', e));
    }, 5000);

    // And every hour while running
    setInterval(() => {
        autoUpdater.checkForUpdates().catch((e) => log.error('Periodic update check failed:', e));
    }, 60 * 60 * 1000);
}

function checkForUpdatesManually() {
    manualCheckInProgress = true;
    autoUpdater.checkForUpdates().catch((err) => {
        log.error('Manual update check failed:', err);
        manualCheckInProgress = false;
        dialog.showMessageBox(mainWindow, {
            type: 'warning',
            title: 'Update Check Failed',
            message: 'Could not check for updates.',
            detail: `Please check your internet connection.\n\nError: ${err.message || err}`,
            buttons: ['OK'],
        });
    });
}

// ----- App lifecycle -----
app.on('second-instance', () => {
    // If user tries to open a second instance, focus the existing window
    if (mainWindow) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.focus();
    }
});

app.whenReady().then(() => {
    setupPermissions();
    buildMenu();
    createWindow();
    setupAutoUpdater();

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});
