# Connect Pro Desktop

Windows desktop wrapper for the Connect Pro web app, built with Electron.

The .exe is a thin native window that loads `http://65.20.81.106` (or your domain when set up). All bot logic, SOPs, and the database live on the Vultr server — the desktop app is just a custom-branded viewer.

---

## First-time setup (you only do this once)

```powershell
# 1. Install Node dependencies
cd D:\VESA\connectpro_desktop
npm install

# 2. Generate the Windows icon from the KRUV logo
pip install Pillow --break-system-packages
python convert_icon.py
```

You should now have `build/icon.ico` and `build/icon.png`.

---

## Run in development (no installer, just launches the app)

```powershell
npm start
```

This opens Connect Pro in an Electron window. Useful for testing changes.

---

## Build the installer (.exe)

```powershell
npm run dist
```

After ~1-2 minutes, look in `dist/`:
- `ConnectPro-Setup-1.0.0.exe` — the installer you share via WhatsApp / Drive / Gmail
- `latest.yml` — used by auto-updater
- `ConnectPro-Setup-1.0.0.exe.blockmap` — used by auto-updater

The installer:
- Adds **Connect Pro** to Start Menu under "KRUV Tech"
- Creates a desktop shortcut
- Uses the KRUV logo as the app icon
- Allows the user to choose install location

> ⚠️ Without code signing, Windows SmartScreen shows a warning the first time. Users click **"More info" → "Run anyway"**.

---

## Releasing updates

The app checks GitHub Releases for new versions. To publish an update:

1. Bump version in `package.json` (e.g., `1.0.0` → `1.0.1`)
2. Set a GitHub Personal Access Token with `repo` scope as an env var:
   ```powershell
   $env:GH_TOKEN = "ghp_yourTokenHere"
   ```
3. Build + publish:
   ```powershell
   npm run publish
   ```

This uploads the new installer to https://github.com/JeyanthBalaji/connect-pro-desktop/releases. Existing app installs will detect it automatically.

**First time only:** Create a public repo at `https://github.com/JeyanthBalaji/connect-pro-desktop` so the auto-update endpoint exists.

---

## How auto-update works

```
User opens Connect Pro
    ↓
App silently checks GitHub Releases (5s after start, then hourly)
    ↓
If a new release exists → downloads installer in background
    ↓
User closes Connect Pro → installer runs automatically
    ↓
Next launch → new version!
```

User can also click **Help → Check for Updates** to trigger a manual check.

---

## What about the database?

The desktop app is a frontend wrapper. The database (PostgreSQL) lives on Vultr and is never touched by app updates. Zero risk to data when releasing new versions.

---

## Configuration

- **Default app URL**: `http://65.20.81.106`
- **To point at a different URL** (e.g., once you have HTTPS):
  - Edit `APP_URL` in `main.js`
  - OR set env var `CONNECT_PRO_URL=https://connectpro.kruvtech.in` before launching

---

## Files in this project

| File | Purpose |
|------|---------|
| `package.json` | Electron + electron-builder config |
| `main.js` | Main process: creates window, menu, auto-updater |
| `preload.js` | Bridge script (minimal — no Node APIs exposed) |
| `convert_icon.py` | Generates `build/icon.ico` from KRUV logo PNG |
| `build/icon.ico` | Windows app icon (multi-resolution) |
| `build/icon.png` | App icon for About dialog |
| `dist/` | Build output — installer + auto-update metadata |
