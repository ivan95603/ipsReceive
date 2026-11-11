// Electron entry point that wraps the exported Expo web build (dist/) into a
// native desktop app. The bundle uses absolute asset paths ("/_expo/..."), so it
// is served from a tiny loopback HTTP server inside the main process instead of
// being loaded from disk with file://.
//
// The server always binds the same port: localStorage (used by AsyncStorage on
// web) is scoped to the page origin, so a random port would give every launch a
// fresh, empty storage.

const { app, BrowserWindow, shell } = require('electron');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', 'dist');
const PREFERRED_PORT = 47831;
const PORT_ATTEMPTS = 20;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

function serveBundle() {
  const server = http.createServer((request, response) => {
    const pathname = decodeURIComponent((request.url || '/').split('?')[0]);
    const relativePath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const filePath = path.join(ROOT, relativePath);

    // Never serve anything outside of the bundled dist directory.
    if (!path.resolve(filePath).startsWith(path.resolve(ROOT))) {
      response.writeHead(403).end('Forbidden');
      return;
    }

    fs.readFile(filePath, (error, data) => {
      if (error) {
        response.writeHead(404).end('Not found');
        return;
      }
      response.writeHead(200, {
        'Content-Type': MIME_TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
      });
      response.end(data);
    });
  });

  return new Promise((resolve, reject) => {
    let attempt = 0;

    const listen = () => {
      const port = PREFERRED_PORT + attempt;

      server.once('error', (error) => {
        if (error.code === 'EADDRINUSE' && attempt < PORT_ATTEMPTS) {
          attempt += 1;
          listen();
          return;
        }
        reject(error);
      });

      server.listen(port, '127.0.0.1', () => resolve(server.address().port));
    };

    listen();
  });
}

let mainWindow = null;

async function createWindow() {
  const port = await serveBundle();

  const window = new BrowserWindow({
    width: 520,
    height: 940,
    minWidth: 420,
    minHeight: 640,
    title: 'IPS Primi',
    backgroundColor: '#0f172a',
    titleBarStyle: 'hiddenInset',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  window.loadURL(`http://127.0.0.1:${port}/`);

  // Open external links in the default browser instead of inside the app.
  window.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow = window;
  window.on('closed', () => {
    mainWindow = null;
  });
}

// A second instance would compete for the fixed port (and therefore the storage
// origin), so keep a single app instance and focus the existing window instead.
const hasSingleInstanceLock = app.requestSingleInstanceLock();

if (!hasSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) {
      return;
    }
    if (mainWindow.isMinimized()) {
      mainWindow.restore();
    }
    mainWindow.focus();
  });

  app.whenReady().then(() => {
    createWindow().catch((error) => {
      console.error('Failed to start the bundled web app:', error);
      app.quit();
    });

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  });
}

app.on('window-all-closed', () => {
  app.quit();
});
