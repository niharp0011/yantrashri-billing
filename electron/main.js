const electron = require('electron');
const { app, BrowserWindow, Menu, ipcMain, shell, session } = electron;
const path = require('path');
const fs = require('fs');
const net = require('net');
const http = require('http');
const { spawn } = require('child_process');

let mainWindow = null;
let splashWindow = null;
let serverProcess = null;
let activePort = 3050;
let logFilePath = path.join(process.env.APPDATA || '', 'yantrashri-pos', 'yantrashri-debug.log');

try {
  fs.mkdirSync(path.dirname(logFilePath), { recursive: true });
} catch (e) {}

function debugLog(...args) {
  const line = `[${new Date().toISOString()}] ${args.map((a) => (typeof a === 'object' ? (a && a.stack ? a.stack : JSON.stringify(a)) : a)).join(' ')}\n`;
  try {
    if (logFilePath) {
      fs.appendFileSync(logFilePath, line);
    }
  } catch (e) {
    // ignore
  }
  console.log(...args);
}

debugLog('[Electron main.js] Script evaluating... process.argv =', process.argv, 'isPackaged =', app.isPackaged);

// Global exception interceptors
process.on('uncaughtException', (err) => {
  debugLog('[Uncaught Exception]', err.message, err.stack);
});

process.on('unhandledRejection', (reason) => {
  debugLog('[Unhandled Rejection]', reason);
});

app.on('before-quit', () => debugLog('[App Event] before-quit'));
app.on('will-quit', () => debugLog('[App Event] will-quit'));
app.on('quit', (_e, exitCode) => debugLog(`[App Event] quit with code ${exitCode}`));

/**
 * Explicitly parses and loads environment variables from candidate .env locations.
 * Ensures SMTP credentials, JWT secret, and database configurations are available
 * before the Next.js standalone process starts.
 */
function loadEnvFile() {
  const candidateEnvPaths = [
    path.join(process.resourcesPath || '', '.env'),
    path.join(process.resourcesPath || '', 'standalone', '.env'),
    path.join(__dirname, '..', '.env'),
    path.join(process.cwd(), '.env'),
  ];

  const loadedVars = {};

  for (const envPath of candidateEnvPaths) {
    if (fs.existsSync(envPath)) {
      try {
        const content = fs.readFileSync(envPath, 'utf8');
        const lines = content.split(/\r?\n/);
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith('#')) continue;
          const eqIdx = trimmed.indexOf('=');
          if (eqIdx > 0) {
            const key = trimmed.substring(0, eqIdx).trim();
            let val = trimmed.substring(eqIdx + 1).trim();
            if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
              val = val.slice(1, -1);
            }
            if (key) {
              loadedVars[key] = val;
              if (process.env[key] === undefined) {
                process.env[key] = val;
              }
            }
          }
        }
        debugLog(`[Electron] Successfully loaded environment variables from: ${envPath}`);
        break;
      } catch (err) {
        debugLog(`[Electron] Failed to parse .env from ${envPath}:`, err.message);
      }
    }
  }
  return loadedVars;
}

// Initial environment loading on startup
loadEnvFile();

/**
 * Checks if a port is in use; finds an available port.
 */
function getAvailablePort(preferredPort = 3050) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.unref();
    server.on('error', () => {
      // Preferred port busy, ask OS for an open port
      const freeServer = net.createServer();
      freeServer.unref();
      freeServer.listen(0, '127.0.0.1', () => {
        const port = freeServer.address().port;
        freeServer.close(() => resolve(port));
      });
    });
    server.listen(preferredPort, '127.0.0.1', () => {
      server.close(() => resolve(preferredPort));
    });
  });
}

/**
 * Ensures writable SQLite database exists in Electron's userData folder.
 */
function ensureUserDataDatabase() {
  const userDataPath = app.getPath('userData');
  const dbDir = path.join(userDataPath, 'database');
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }

  const dbPath = path.join(dbDir, 'dev.db');
  if (!fs.existsSync(dbPath)) {
    const candidateTemplates = [
      path.join(process.resourcesPath || '', 'prisma', 'dev.db'),
      path.join(process.resourcesPath || '', 'standalone', 'prisma', 'dev.db'),
      path.join(__dirname, '..', 'prisma', 'dev.db'),
      path.join(__dirname, '..', 'prisma', 'prisma', 'dev.db'),
    ];

    let copied = false;
    for (const tmpl of candidateTemplates) {
      if (fs.existsSync(tmpl)) {
        try {
          fs.copyFileSync(tmpl, dbPath);
          debugLog(`[Electron] Successfully seeded database from ${tmpl} -> ${dbPath}`);
          copied = true;
          break;
        } catch (err) {
          debugLog(`[Electron] Failed to copy template from ${tmpl}:`, err);
        }
      }
    }

    if (!copied) {
      debugLog('[Electron] No template database found; SQLite will create a new empty database at:', dbPath);
    }
  }

  // Format as Prisma SQLite connection URL
  const normalizedPath = path.resolve(dbPath).replace(/\\/g, '/');
  return `file:${normalizedPath}`;
}

/**
 * Locates the standalone server.js
 */
function getStandaloneServerPath() {
  const candidatePaths = [
    path.join(process.resourcesPath || '', 'standalone', 'server.js'),
    path.join(__dirname, '..', '.next', 'standalone', 'server.js'),
  ];

  for (const p of candidatePaths) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

/**
 * Starts standalone Next.js server in a background Node process powered by Electron.
 */
function startStandaloneServer(port) {
  return new Promise((resolve, reject) => {
    const serverPath = getStandaloneServerPath();
    if (!serverPath) {
      return reject(new Error('Standalone server.js not found! Ensure `npm run build` and `prepare-standalone` ran.'));
    }

    const databaseUrl = ensureUserDataDatabase();
    debugLog(`[Electron] Starting Next.js standalone server on port ${port}...`);
    debugLog(`[Electron] Server path: ${serverPath}`);
    debugLog(`[Electron] Database URL: ${databaseUrl}`);

    const serverDir = path.dirname(serverPath);

    // Explicitly merge all loaded .env secrets and config
    const envVars = loadEnvFile();
    const childEnv = { ...process.env, ...envVars };
    childEnv.NODE_ENV = 'production';
    childEnv.PORT = String(port);
    childEnv.HOSTNAME = '127.0.0.1';
    childEnv.DATABASE_URL = databaseUrl;
    childEnv.ELECTRON_RUN_AS_NODE = '1';

    serverProcess = spawn(process.execPath, [serverPath], {
      cwd: serverDir,
      env: childEnv,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });

    let started = false;

    serverProcess.stdout.on('data', (data) => {
      const text = data.toString().trim();
      debugLog(`[Next.js Server] ${text}`);
      if (!started && (text.includes('Ready in') || text.includes('Local:'))) {
        started = true;
        setTimeout(() => resolve(true), 300);
      }
    });

    serverProcess.stderr.on('data', (data) => {
      debugLog(`[Next.js Server Error] ${data.toString().trim()}`);
    });

    serverProcess.on('exit', (code, signal) => {
      debugLog(`[Next.js Server] Process exited with code ${code}, signal ${signal}`);
      if (!started) {
        reject(new Error(`Next.js server exited early with code ${code}`));
      }
    });

    // Fallback timer
    setTimeout(() => {
      if (!started) {
        started = true;
        resolve(true);
      }
    }, 4000);
  });
}

/**
 * Polls the local server health endpoint on 127.0.0.1 until it actively responds.
 */
function waitForServerReady(port, maxWaitMs = 20000) {
  return new Promise((resolve, reject) => {
    const startTime = Date.now();
    const check = () => {
      const req = http.get(`http://127.0.0.1:${port}/api/auth/me`, (res) => {
        debugLog(`[Electron Health Check] Server responded with status HTTP ${res.statusCode}`);
        resolve(true);
      });

      req.on('error', () => {
        if (Date.now() - startTime > maxWaitMs) {
          return reject(new Error('Server readiness timeout exceeded.'));
        }
        setTimeout(check, 150);
      });

      req.setTimeout(800, () => {
        req.destroy();
      });
    };
    check();
  });
}

function getAppIconPath() {
  const candidateIconPaths = [
    path.join(process.resourcesPath || '', 'build', 'icon.ico'),
    path.join(process.resourcesPath || '', 'build', 'icon.png'),
    path.join(__dirname, '..', 'build', 'icon.ico'),
    path.join(__dirname, '..', 'build', 'icon.png'),
  ];
  for (const p of candidateIconPaths) {
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

/**
 * Lightweight instant splash / loading screen shown while server boots.
 */
function createSplashWindow() {
  const iconPath = getAppIconPath();

  splashWindow = new BrowserWindow({
    width: 440,
    height: 280,
    frame: false,
    transparent: false,
    resizable: false,
    center: true,
    alwaysOnTop: true,
    backgroundColor: '#FAF8F5',
    icon: iconPath,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  const splashHtml = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <style>
        body {
          margin: 0;
          padding: 0;
          background-color: #FAF8F5;
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          height: 100vh;
          user-select: none;
          -webkit-app-region: drag;
          box-sizing: border-box;
          border: 1px solid #E5DFD7;
        }
        .badge {
          font-size: 10px;
          font-weight: 700;
          letter-spacing: 1.5px;
          color: #805025;
          background-color: #F5ECE2;
          padding: 3px 10px;
          border-radius: 9999px;
          border: 1px solid #E5DFD7;
          margin-bottom: 12px;
          text-transform: uppercase;
        }
        h1 {
          margin: 0;
          font-size: 19px;
          font-weight: 800;
          color: #222222;
          letter-spacing: 0.5px;
        }
        p {
          margin: 6px 0 20px;
          font-size: 11px;
          font-weight: 600;
          color: #A66A35;
          text-transform: uppercase;
          letter-spacing: 1px;
        }
        .spinner {
          width: 26px;
          height: 26px;
          border: 3px solid #E5DFD7;
          border-top-color: #A66A35;
          border-radius: 50%;
          animation: spin 0.75s linear infinite;
          margin-bottom: 12px;
        }
        .status {
          font-size: 11px;
          font-weight: 500;
          color: #626262;
        }
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
      </style>
    </head>
    <body>
      <div class="badge">Desktop Terminal</div>
      <h1>YANTRASHRI BILLING PRO</h1>
      <p>Ideas Into Impact • Smart GST Billing, Inventory & POS</p>
      <div class="spinner"></div>
      <div class="status">Starting billing engine...</div>
    </body>
    </html>
  `;

  splashWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(splashHtml)}`);
}

function createMainWindow(startUrl) {
  const iconPath = getAppIconPath();

  mainWindow = new BrowserWindow({
    width: 1366,
    height: 860,
    minWidth: 1024,
    minHeight: 700,
    title: 'Yantrashri Smart GST Billing, Inventory & POS',
    icon: iconPath,
    backgroundColor: '#FAF8F5',
    show: false, // Initially hidden while loading URL
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      spellcheck: false,
    },
    autoHideMenuBar: false,
  });

  mainWindow.webContents.on('did-start-loading', () => debugLog('[WebContents] did-start-loading'));
  mainWindow.webContents.on('did-finish-load', () => {
    debugLog('[WebContents] did-finish-load successfully!');
    // Seamlessly transition from splash window to main POS window
    if (splashWindow && !splashWindow.isDestroyed()) {
      splashWindow.destroy();
      splashWindow = null;
    }
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
      mainWindow.maximize();
    }
  });

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    debugLog(`[WebContents] load failed (${errorCode}: ${errorDescription}) on ${validatedURL}`);
    setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        debugLog(`[WebContents] Retrying load at http://127.0.0.1:${activePort}`);
        mainWindow.loadURL(`http://127.0.0.1:${activePort}`);
      }
    }, 1000);
  });

  mainWindow.webContents.on('render-process-gone', (_e, details) => {
    debugLog('[WebContents] render-process-gone:', details);
  });

  mainWindow.on('close', () => {
    debugLog('[Window Event] window close requested');
  });

  mainWindow.on('closed', () => {
    debugLog('[Window Event] window closed');
    mainWindow = null;
  });

  // Fallback timer: ensure window is revealed even if did-finish-load is delayed
  setTimeout(() => {
    if (splashWindow && !splashWindow.isDestroyed()) {
      splashWindow.destroy();
      splashWindow = null;
    }
    if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.isVisible()) {
      mainWindow.show();
      mainWindow.maximize();
    }
  }, 3000);

  // Strict external URL protocol allowlist to prevent shell execution via dangerous schemes
  function isAllowedExternalUrl(rawUrl) {
    try {
      const parsed = new URL(String(rawUrl));
      return ['https:', 'http:', 'mailto:', 'whatsapp:'].includes(parsed.protocol);
    } catch {
      return false;
    }
  }

  // Route external links (wa.me, email, target=_blank) to OS default browser/apps
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (
      url.startsWith('https://wa.me') ||
      url.startsWith('whatsapp:') ||
      url.startsWith('mailto:') ||
      (!url.startsWith(`http://127.0.0.1:${activePort}`) && !url.startsWith(`http://localhost:${activePort}`))
    ) {
      if (isAllowedExternalUrl(url)) {
        shell.openExternal(url);
      }
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(`http://127.0.0.1:${activePort}`) && !url.startsWith(`http://localhost:${activePort}`)) {
      event.preventDefault();
      if (isAllowedExternalUrl(url)) {
        shell.openExternal(url);
      }
    }
  });

  // Native application menu with POS quick access
  const template = [
    {
      label: 'File',
      submenu: [
        {
          label: 'New Bill (POS)',
          accelerator: 'F2',
          click: () => mainWindow && mainWindow.webContents.send('nav-shortcut', 'pos'),
        },
        {
          label: 'Invoices & History',
          accelerator: 'CmdOrCtrl+H',
          click: () => mainWindow && mainWindow.webContents.send('nav-shortcut', 'invoices'),
        },
        { type: 'separator' },
        { label: 'Quit', accelerator: 'CmdOrCtrl+Q', role: 'quit' },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload', accelerator: 'CmdOrCtrl+R' },
        { role: 'forceReload', accelerator: 'CmdOrCtrl+Shift+R' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen', accelerator: 'F11' },
      ],
    },
    {
      label: 'Billing Tools',
      submenu: [
        {
          label: 'Hold / Park Bill',
          accelerator: 'F9',
          click: () => mainWindow && mainWindow.webContents.send('nav-shortcut', 'park'),
        },
        {
          label: 'Quick Customer',
          accelerator: 'F4',
          click: () => mainWindow && mainWindow.webContents.send('nav-shortcut', 'customer'),
        },
        {
          label: 'Discounts & Extra Charges',
          accelerator: 'F8',
          click: () => mainWindow && mainWindow.webContents.send('nav-shortcut', 'discount'),
        },
        {
          label: 'Finalize & Confirm Invoice',
          accelerator: 'CmdOrCtrl+Enter',
          click: () => mainWindow && mainWindow.webContents.send('nav-shortcut', 'finalize'),
        },
      ],
    },
    {
      label: 'Help',
      submenu: [
        {
          label: 'Yantrashri Support & Contact',
          click: () => shell.openExternal('https://yantrashri.vercel.app/contact'),
        },
        {
          label: 'Toggle Developer Tools',
          accelerator: 'CmdOrCtrl+Shift+I',
          click: () => mainWindow && mainWindow.webContents.toggleDevTools(),
        },
      ],
    },
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);

  debugLog(`[Electron] Loading UI at ${startUrl}`);
  mainWindow.loadURL(startUrl);
}

// IPC Handlers
ipcMain.handle('get-app-info', () => ({
  version: app.getVersion(),
  isPackaged: app.isPackaged,
  userData: app.getPath('userData'),
}));

ipcMain.handle('open-external', async (_event, url) => {
  try {
    const parsed = new URL(String(url));
    if (['https:', 'http:', 'mailto:', 'whatsapp:'].includes(parsed.protocol)) {
      await shell.openExternal(url);
    }
  } catch {
    // Ignore malformed external URLs
  }
});

ipcMain.handle('print-window', (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (win) {
    win.webContents.print({ silent: false, printBackground: true });
  }
});

function cleanup() {
  if (splashWindow && !splashWindow.isDestroyed()) {
    try {
      splashWindow.destroy();
    } catch (e) {}
    splashWindow = null;
  }
  if (serverProcess) {
    debugLog('[Electron] Terminating embedded Next.js server process...');
    try {
      serverProcess.kill('SIGTERM');
    } catch (e) {}
    serverProcess = null;
  }
}

app.on('before-quit', cleanup);
app.on('will-quit', cleanup);

app.whenReady().then(async () => {
  try {
    const userDataPath = app.getPath('userData');
    if (!fs.existsSync(userDataPath)) {
      fs.mkdirSync(userDataPath, { recursive: true });
    }
    logFilePath = path.join(userDataPath, 'yantrashri-debug.log');
  } catch (e) {}

  // Approve webcam/media permissions for local POS app origin
  const isAllowedAppOrigin = (rawUrl) => {
    if (!rawUrl) return false;
    try {
      const parsed = new URL(String(rawUrl));
      return parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost';
    } catch {
      return false;
    }
  };

  session.defaultSession.setPermissionCheckHandler((_webContents, permission, requestingOrigin) => {
    if (permission === 'media' || permission === 'mediaKeySystem') {
      return isAllowedAppOrigin(requestingOrigin);
    }
    return false;
  });

  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const requestUrl = (details && details.requestingUrl) || (webContents && webContents.getURL()) || '';
    if (permission === 'media' && isAllowedAppOrigin(requestUrl)) {
      return callback(true);
    }
    return callback(false);
  });

  debugLog(`[Electron] App ready! isPackaged=${app.isPackaged}, platform=${process.platform}`);

  const isDev = !app.isPackaged && process.env.NODE_ENV !== 'production' && !process.env.ELECTRON_START_STANDALONE;

  // Show immediate lightweight splash window on launch (unless running dev or headless)
  if (!isDev) {
    createSplashWindow();
  }

  if (isDev) {
    activePort = process.env.PORT ? parseInt(process.env.PORT, 10) : 3050;
    debugLog(`[Electron] Development mode: Loading dev server on port ${activePort}`);
    createMainWindow(`http://127.0.0.1:${activePort}`);
  } else {
    try {
      activePort = await getAvailablePort(3050);
      debugLog(`[Electron] Acquired port ${activePort} for standalone server`);
      await startStandaloneServer(activePort);
      await waitForServerReady(activePort);
      const startUrl = `http://127.0.0.1:${activePort}`;
      createMainWindow(startUrl);
    } catch (err) {
      debugLog('[Electron] Failed to start standalone server:', err.message, err.stack);
      if (splashWindow && !splashWindow.isDestroyed()) {
        splashWindow.destroy();
        splashWindow = null;
      }
    }
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow(`http://127.0.0.1:${activePort}`);
    }
  });
});

app.on('window-all-closed', () => {
  debugLog('[App Event] window-all-closed');
  cleanup();
  if (process.platform !== 'darwin') app.quit();
});
