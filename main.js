const { app, BrowserWindow, session, ipcMain, Menu, dialog, protocol, net } = require('electron');
const path = require('path');
const fs = require('fs');
const { NetworkInterceptor } = require('./src/network/interceptor');
const { RuleManager } = require('./src/network/rules');
const Store = require('electron-store');

// Initialize storage
const store = new Store();

// Global variables
let mainWindow;
let rulesWindow;
let monitorWindow;
let statusOverrideWindow;
let responseOverrideWindow;
let networkInterceptor;
let ruleManager;

class BrowserCustomApp {
  constructor() {
    this.init();
  }

  async init() {
    // Initialize components
    ruleManager = new RuleManager(store);
    networkInterceptor = new NetworkInterceptor(ruleManager);
    
    // Set up app event handlers
    this.setupAppEvents();
    
    // Set up IPC handlers
    this.setupIpcHandlers();
    
    // Create application menu
    this.createMenu();
  }

  setupAppEvents() {
    // App ready event
    app.whenReady().then(() => {
      this.createMainWindow();
      this.setupNetworkInterception();
    });

    // All windows closed
    app.on('window-all-closed', () => {
      if (process.platform !== 'darwin') {
        app.quit();
      }
    });

    // App activated (macOS)
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        this.createMainWindow();
      }
    });

    // Security settings
    app.on('web-contents-created', (event, contents) => {
      contents.on('new-window', (event, navigationUrl) => {
        event.preventDefault();
        // Open in main window instead of new window
        if (mainWindow) {
          mainWindow.loadURL(navigationUrl);
        }
      });
    });

    // Handle certificate errors (allow self-signed certs for internal IPs)
    app.on('certificate-error', (event, webContents, url, error, certificate, callback) => {
      // Logic to allow specific IPs or domains if needed
      // For now, we'll allow all for this internal tool, or check if it matches the user's IP
      const whiteListedDomains = ['10.113.45.45', 'localhost'];
      if (whiteListedDomains.some(domain => url.includes(domain))) {
        event.preventDefault();
        callback(true);
      } else {
        callback(false);
      }
    });
  }

  setupNetworkInterception() {
    const defaultSession = session.defaultSession;

    // protocol.handle intercepts ALL http/https requests.
    // Handles both status code overrides AND response body overrides.
    for (const scheme of ['https', 'http']) {
      protocol.handle(scheme, async (request) => {
        const matchingRules = await ruleManager.getMatchingRules(request.url, request.method);
        const statusRule = matchingRules.find(r => r.statusCode);
        const bodyRule = matchingRules.find(r => r.responseBody !== undefined && r.responseBody !== null);

        if (!statusRule && !bodyRule) {
          return net.fetch(request, { bypassCustomProtocolHandlers: true });
        }

        const response = await net.fetch(request, { bypassCustomProtocolHandlers: true });

        let body = response.body;
        let contentType = response.headers.get('content-type') || 'application/json';

        if (bodyRule) {
          console.log(`[BrowserCustom] Body override for ${request.url}`);
          body = bodyRule.responseBody;
          contentType = bodyRule.responseContentType || contentType;
        }

        const status = statusRule ? statusRule.statusCode : response.status;
        const statusText = statusRule
          ? networkInterceptor.getStatusText(statusRule.statusCode)
          : response.statusText;

        if (statusRule) {
          console.log(`[BrowserCustom] Status override: ${response.status} → ${status} for ${request.url}`);
        }

        const headers = new Headers(response.headers);
        if (bodyRule) {
          headers.set('content-type', contentType);
          headers.delete('content-length');
          headers.delete('content-encoding');
        }

        return new Response(body, { status, statusText, headers });
      });
    }

    // webRequest listeners for logging
    defaultSession.webRequest.onBeforeRequest(
      { urls: ['*://*/*'] },
      async (details, callback) => {
        try {
          const modifiedRequest = await networkInterceptor.handleBeforeRequest(details);
          callback(modifiedRequest);
        } catch (error) {
          console.error('Request interception error:', error);
          callback({ cancel: false });
        }
      }
    );

    defaultSession.webRequest.onHeadersReceived(
      { urls: ['*://*/*'] },
      async (details, callback) => {
        try {
          const modifiedResponse = await networkInterceptor.handleHeadersReceived(details);
          callback(modifiedResponse);
        } catch (error) {
          console.error('Header interception error:', error);
          callback({});
        }
      }
    );

    defaultSession.webRequest.onCompleted(
      { urls: ['*://*/*'] },
      async (details) => {
        try {
          await networkInterceptor.handleResponseCompleted(details);
        } catch (error) {
          console.error('Response interception error:', error);
        }
      }
    );
  }


  createMainWindow() {
    // Create browser window
    mainWindow = new BrowserWindow({
      width: 1200,
      height: 800,
      minWidth: 800,
      minHeight: 600,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        enableRemoteModule: false,
        preload: path.join(__dirname, 'src/browser/preload.js')
      },
      titleBarStyle: 'default',
      show: false
    });

    // Load the browser interface
    mainWindow.loadFile('src/browser/index.html');

    // Show window when ready
    mainWindow.once('ready-to-show', () => {
      mainWindow.show();

      // Open DevTools in development
      if (process.env.NODE_ENV === 'development') {
        mainWindow.webContents.openDevTools();
      }
    });

    // Handle window closed
    mainWindow.on('closed', () => {
      mainWindow = null;
    });

    // Set up web contents handlers
    this.setupWebContentsHandlers(mainWindow.webContents);
  }

  setupWebContentsHandlers(webContents) {
    // Handle page title changes
    webContents.on('page-title-updated', (event, title) => {
      if (mainWindow) {
        mainWindow.setTitle(`BrowserCustom - ${title}`);
      }
    });

    // Handle console messages for debugging
    webContents.on('console-message', (event, level, message, line, sourceId) => {
      if (process.env.NODE_ENV === 'development') {
        console.log(`[Renderer Console] ${message}`);
      }
    });
  }

  createRulesWindow() {
    if (rulesWindow) {
      rulesWindow.focus();
      return;
    }

    rulesWindow = new BrowserWindow({
      width: 900,
      height: 700,
      minWidth: 600,
      minHeight: 500,
      webPreferences: {
        nodeIntegration: true,
        contextIsolation: false
      },
      parent: mainWindow,
      modal: false,
      title: 'Response Rules - BrowserCustom'
    });

    rulesWindow.loadFile('src/ui/rules.html');

    rulesWindow.on('closed', () => {
      rulesWindow = null;
    });
  }

  createMonitorWindow() {
    if (monitorWindow) {
      monitorWindow.focus();
      return;
    }

    monitorWindow = new BrowserWindow({
      width: 1000,
      height: 600,
      minWidth: 800,
      minHeight: 400,
      webPreferences: {
        nodeIntegration: true,
        contextIsolation: false
      },
      parent: mainWindow,
      modal: false,
      title: 'Network Monitor - BrowserCustom'
    });

    monitorWindow.loadFile('src/ui/monitor.html');

    monitorWindow.on('closed', () => {
      monitorWindow = null;
    });
  }

  createStatusOverrideWindow() {
    if (statusOverrideWindow) {
      statusOverrideWindow.focus();
      return;
    }

    statusOverrideWindow = new BrowserWindow({
      width: 650,
      height: 550,
      minWidth: 500,
      minHeight: 400,
      webPreferences: {
        nodeIntegration: true,
        contextIsolation: false
      },
      parent: mainWindow,
      modal: false,
      title: 'Status Code Override - BrowserCustom',
      alwaysOnTop: true
    });

    statusOverrideWindow.loadFile('src/ui/status-override.html');

    statusOverrideWindow.on('closed', () => {
      statusOverrideWindow = null;
    });
  }

  createResponseOverrideWindow() {
    if (responseOverrideWindow) {
      responseOverrideWindow.focus();
      return;
    }

    responseOverrideWindow = new BrowserWindow({
      width: 900,
      height: 700,
      minWidth: 700,
      minHeight: 500,
      webPreferences: {
        nodeIntegration: true,
        contextIsolation: false
      },
      parent: mainWindow,
      modal: false,
      title: 'Response Body Override - BrowserCustom',
      alwaysOnTop: true
    });

    responseOverrideWindow.loadFile('src/ui/response-override.html');

    responseOverrideWindow.on('closed', () => {
      responseOverrideWindow = null;
    });
  }

  setupIpcHandlers() {
    // Rule management IPC handlers
    ipcMain.handle('get-rules', async () => {
      return await ruleManager.getRules();
    });

    ipcMain.handle('add-rule', async (event, rule) => {
      return await ruleManager.addRule(rule);
    });

    ipcMain.handle('update-rule', async (event, id, rule) => {
      return await ruleManager.updateRule(id, rule);
    });

    ipcMain.handle('delete-rule', async (event, id) => {
      return await ruleManager.deleteRule(id);
    });

    ipcMain.handle('toggle-rule', async (event, id) => {
      return await ruleManager.toggleRule(id);
    });

    ipcMain.handle('export-rules', async () => {
      return await ruleManager.exportRules();
    });

    ipcMain.handle('import-rules', async (event, rulesData) => {
      return await ruleManager.importRules(rulesData);
    });

    // Settings IPC handlers
    ipcMain.handle('get-settings', async () => {
      return store.get('settings', this.getDefaultSettings());
    });

    ipcMain.handle('save-settings', async (event, settings) => {
      store.set('settings', settings);
      return true;
    });

    // Network monitoring IPC handlers
    ipcMain.handle('get-network-logs', async () => {
      return networkInterceptor.getNetworkLogs();
    });

    ipcMain.handle('clear-network-logs', async () => {
      return networkInterceptor.clearNetworkLogs();
    });

    // Window management IPC handlers
    ipcMain.handle('show-rules-window', () => {
      this.createRulesWindow();
    });

    ipcMain.handle('show-monitor-window', () => {
      this.createMonitorWindow();
    });

    ipcMain.handle('show-status-override-window', () => {
      this.createStatusOverrideWindow();
    });

    ipcMain.handle('show-response-override-window', () => {
      this.createResponseOverrideWindow();
    });

    // Fetch a URL's response body for editing
    ipcMain.handle('fetch-response-body', async (event, url, method) => {
      try {
        const options = { method: method || 'GET', bypassCustomProtocolHandlers: true };
        if (method === 'POST') {
          options.headers = { 'Content-Type': 'application/json' };
        }
        const response = await net.fetch(url, options);
        const text = await response.text();
        const contentType = response.headers.get('content-type') || '';
        return { body: text, contentType, status: response.status };
      } catch (error) {
        return { error: error.message };
      }
    });

    ipcMain.handle('get-app-info', () => {
      return {
        version: app.getVersion(),
        platform: process.platform,
        electronVersion: process.versions.electron
      };
    });
  }

  createMenu() {
    const template = [
      {
        label: 'File',
        submenu: [
          {
            label: 'New Window',
            accelerator: 'CmdOrCtrl+N',
            click: () => {
              this.createMainWindow();
            }
          },
          { type: 'separator' },
          {
            label: 'Import Rules',
            click: async () => {
              const result = await dialog.showOpenDialog(mainWindow, {
                properties: ['openFile'],
                filters: [{ name: 'JSON Files', extensions: ['json'] }]
              });

              if (!result.canceled) {
                try {
                  const data = fs.readFileSync(result.filePaths[0], 'utf8');
                  const rules = JSON.parse(data);
                  await ruleManager.importRules(rules);
                  
                  // Notify rules window if open
                  if (rulesWindow) {
                    rulesWindow.webContents.send('rules-updated');
                  }
                } catch (error) {
                  dialog.showErrorBox('Import Error', 'Failed to import rules file.');
                }
              }
            }
          },
          {
            label: 'Export Rules',
            click: async () => {
              const rules = await ruleManager.exportRules();
              const result = await dialog.showSaveDialog(mainWindow, {
                defaultPath: 'browserrule-rules.json',
                filters: [{ name: 'JSON Files', extensions: ['json'] }]
              });

              if (!result.canceled) {
                fs.writeFileSync(result.filePath, JSON.stringify(rules, null, 2));
              }
            }
          },
          { type: 'separator' },
          {
            label: 'Quit',
            accelerator: process.platform === 'darwin' ? 'Cmd+Q' : 'Ctrl+Q',
            click: () => {
              app.quit();
            }
          }
        ]
      },
      {
        label: 'Edit',
        submenu: [
          { role: 'undo' },
          { role: 'redo' },
          { type: 'separator' },
          { role: 'cut' },
          { role: 'copy' },
          { role: 'paste' },
          { role: 'selectall' }
        ]
      },
      {
        label: 'View',
        submenu: [
          { role: 'reload' },
          { role: 'forceReload' },
          { role: 'toggleDevTools' },
          { type: 'separator' },
          { role: 'resetZoom' },
          { role: 'zoomIn' },
          { role: 'zoomOut' },
          { type: 'separator' },
          { role: 'togglefullscreen' }
        ]
      },
      {
        label: 'Tools',
        submenu: [
          {
            label: 'Response Rules',
            accelerator: 'CmdOrCtrl+R',
            click: () => {
              this.createRulesWindow();
            }
          },
          {
            label: 'Network Monitor',
            accelerator: 'CmdOrCtrl+M',
            click: () => {
              this.createMonitorWindow();
            }
          },
          {
            label: 'Status Code Override',
            accelerator: 'CmdOrCtrl+Shift+S',
            click: () => {
              this.createStatusOverrideWindow();
            }
          },
          {
            label: 'Response Body Override',
            accelerator: 'CmdOrCtrl+Shift+B',
            click: () => {
              this.createResponseOverrideWindow();
            }
          },
          { type: 'separator' },
          {
            label: 'Clear Browser Data',
            click: async () => {
              const result = await dialog.showMessageBox(mainWindow, {
                type: 'question',
                buttons: ['Cancel', 'Clear Data'],
                defaultId: 0,
                message: 'Clear all browser data?',
                detail: 'This will clear cookies, cache, and local storage.'
              });

              if (result.response === 1) {
                session.defaultSession.clearStorageData();
              }
            }
          }
        ]
      },
      {
        label: 'Help',
        submenu: [
          {
            label: 'About BrowserCustom',
            click: () => {
              dialog.showMessageBox(mainWindow, {
                type: 'info',
                title: 'About BrowserCustom',
                message: 'BrowserCustom',
                detail: `Version ${app.getVersion()}\n\nA standalone browser with response injection capabilities.\n\nBuilt with Electron and modern web technologies.`
              });
            }
          }
        ]
      }
    ];

    const menu = Menu.buildFromTemplate(template);
    Menu.setApplicationMenu(menu);
  }

  getDefaultSettings() {
    return {
      autoStart: true,
      showNotifications: true,
      debugMode: false,
      maxLogEntries: 1000,
      responseSizeLimit: 10, // MB
      enableNetworkLogging: true,
      defaultUserAgent: 'BrowserCustom/1.0.0'
    };
  }
}

// Create and run the application
new BrowserCustomApp();