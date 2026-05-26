const { contextBridge, ipcRenderer } = require('electron');

// Expose protected methods that allow the renderer process to use
// the ipcRenderer without exposing the entire object
contextBridge.exposeInMainWorld('electronAPI', {
  // Rule management
  getRules: () => ipcRenderer.invoke('get-rules'),
  addRule: (rule) => ipcRenderer.invoke('add-rule', rule),
  updateRule: (id, rule) => ipcRenderer.invoke('update-rule', id, rule),
  deleteRule: (id) => ipcRenderer.invoke('delete-rule', id),
  toggleRule: (id) => ipcRenderer.invoke('toggle-rule', id),
  exportRules: () => ipcRenderer.invoke('export-rules'),
  importRules: (rulesData) => ipcRenderer.invoke('import-rules', rulesData),

  // Settings
  getSettings: () => ipcRenderer.invoke('get-settings'),
  saveSettings: (settings) => ipcRenderer.invoke('save-settings', settings),

  // Network monitoring
  getNetworkLogs: () => ipcRenderer.invoke('get-network-logs'),
  clearNetworkLogs: () => ipcRenderer.invoke('clear-network-logs'),

  // Window management
  showRulesWindow: () => ipcRenderer.invoke('show-rules-window'),
  showMonitorWindow: () => ipcRenderer.invoke('show-monitor-window'),

  // App info
  getAppInfo: () => ipcRenderer.invoke('get-app-info'),

  // Events
  onRulesUpdated: (callback) => ipcRenderer.on('rules-updated', callback),
  onNetworkLog: (callback) => ipcRenderer.on('network-log', callback)
});

// Browser-specific API extensions
contextBridge.exposeInMainWorld('browserAPI', {
  // Navigation
  navigateTo: (url) => {
    window.location.href = url;
  },
  getCurrentUrl: () => window.location.href,
  
  // Page manipulation for response injection
  injectScript: (script) => {
    const element = document.createElement('script');
    element.textContent = script;
    document.head.appendChild(element);
    element.remove();
  },
  
  // Console logging for debugging
  log: (...args) => {
    console.log('[BrowserCustom]', ...args);
  }
});

// Initialize browser interface
document.addEventListener('DOMContentLoaded', () => {
  const browserCustom = new BrowserCustomInterface();
  window.browserCustom = browserCustom;
});

class BrowserCustomInterface {
  constructor() {
    this.addressBar = null;
    this.navigationButtons = null;
    this.responsePanel = null;
    this.isResponsePanelOpen = false;
    
    this.initializeInterface();
  }

  initializeInterface() {
    this.createAddressBar();
    this.createNavigationControls();
    this.createResponsePanel();
    this.setupEventListeners();
  }

  createAddressBar() {
    // Address bar container
    const addressBarContainer = document.createElement('div');
    addressBarContainer.className = 'browser-address-bar';
    
    // Back button
    const backButton = document.createElement('button');
    backButton.className = 'nav-button';
    backButton.innerHTML = '←';
    backButton.title = 'Back';
    backButton.onclick = () => window.history.back();
    
    // Forward button
    const forwardButton = document.createElement('button');
    forwardButton.className = 'nav-button';
    forwardButton.innerHTML = '→';
    forwardButton.title = 'Forward';
    forwardButton.onclick = () => window.history.forward();
    
    // Reload button
    const reloadButton = document.createElement('button');
    reloadButton.className = 'nav-button';
    reloadButton.innerHTML = '↻';
    reloadButton.title = 'Reload';
    reloadButton.onclick = () => window.location.reload();
    
    // Address input
    const addressInput = document.createElement('input');
    addressInput.className = 'address-input';
    addressInput.type = 'text';
    addressInput.placeholder = 'Enter URL or search...';
    addressInput.value = window.location.href;
    
    addressInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') {
        this.navigateToUrl(addressInput.value);
      }
    });

    // Tools button
    const toolsButton = document.createElement('button');
    toolsButton.className = 'tools-button';
    toolsButton.innerHTML = '⚙️';
    toolsButton.title = 'Tools';
    toolsButton.onclick = () => this.toggleResponsePanel();

    // Assemble address bar
    addressBarContainer.appendChild(backButton);
    addressBarContainer.appendChild(forwardButton);
    addressBarContainer.appendChild(reloadButton);
    addressBarContainer.appendChild(addressInput);
    addressBarContainer.appendChild(toolsButton);

    // Insert at top of body
    document.body.insertBefore(addressBarContainer, document.body.firstChild);
    
    this.addressBar = addressBarContainer;
    this.addressInput = addressInput;
  }

  createNavigationControls() {
    // Update URL on navigation
    window.addEventListener('popstate', () => {
      this.addressInput.value = window.location.href;
    });

    // Handle page title updates
    const observer = new MutationObserver(() => {
      const title = document.title;
      if (title && title !== 'BrowserCustom') {
        this.updatePageTitle(title);
      }
    });

    const titleElement = document.querySelector('title');
    if (titleElement) {
      observer.observe(titleElement, { childList: true });
    }
  }

  createResponsePanel() {
    // Response panel container
    const panel = document.createElement('div');
    panel.className = 'response-panel';
    panel.style.display = 'none';
    
    // Panel header
    const header = document.createElement('div');
    header.className = 'panel-header';
    
    const title = document.createElement('h3');
    title.textContent = 'Response Rules';
    
    const closeBtn = document.createElement('button');
    closeBtn.className = 'close-button';
    closeBtn.innerHTML = '×';
    closeBtn.onclick = () => this.toggleResponsePanel();
    
    header.appendChild(title);
    header.appendChild(closeBtn);
    
    // Panel content
    const content = document.createElement('div');
    content.className = 'panel-content';
    
    // Quick rule creation
    const quickRule = document.createElement('div');
    quickRule.className = 'quick-rule';
    quickRule.innerHTML = `
      <h4>Quick Rule</h4>
      <div class="form-group">
        <label>URL Pattern:</label>
        <input type="text" id="quickUrl" placeholder="${window.location.origin}/*" />
      </div>
      <div class="form-group">
        <label>Replace Text:</label>
        <input type="text" id="quickFind" placeholder="Text to find" />
      </div>
      <div class="form-group">
        <label>With:</label>
        <input type="text" id="quickReplace" placeholder="Replacement text" />
      </div>
      <button onclick="browserCustom.addQuickRule()" class="btn-primary">Add Rule</button>
    `;
    
    content.appendChild(quickRule);
    
    // Current page rules
    const currentRules = document.createElement('div');
    currentRules.className = 'current-rules';
    currentRules.innerHTML = '<h4>Active Rules for This Page</h4><div id="rulesList"></div>';
    
    content.appendChild(currentRules);
    
    // Assemble panel
    panel.appendChild(header);
    panel.appendChild(content);
    
    // Insert into document
    document.body.appendChild(panel);
    
    this.responsePanel = panel;
  }

  setupEventListeners() {
    // Update address bar on navigation
    window.addEventListener('hashchange', () => {
      this.addressInput.value = window.location.href;
    });
  }

  navigateToUrl(url) {
    // Handle search queries
    if (!url.startsWith('http') && !url.startsWith('file') && !url.includes('.')) {
      url = `https://www.google.com/search?q=${encodeURIComponent(url)}`;
    }
    
    window.location.href = url;
  }

  toggleResponsePanel() {
    this.isResponsePanelOpen = !this.isResponsePanelOpen;
    this.responsePanel.style.display = this.isResponsePanelOpen ? 'block' : 'none';
    
    if (this.isResponsePanelOpen) {
      this.loadCurrentRules();
    }
  }

  async loadCurrentRules() {
    try {
      const rules = await window.electronAPI.getRules();
      const currentUrl = window.location.href;
      const matchingRules = rules.filter(rule => 
        rule.enabled && this.urlMatches(rule.url, currentUrl)
      );
      
      const rulesList = document.getElementById('rulesList');
      rulesList.innerHTML = '';
      
      if (matchingRules.length === 0) {
        rulesList.innerHTML = '<p>No active rules for this page</p>';
      } else {
        matchingRules.forEach(rule => {
          const ruleElement = document.createElement('div');
          ruleElement.className = 'rule-item';
          ruleElement.innerHTML = `
            <div class="rule-info">
              <strong>${rule.name}</strong>
              <small>${rule.url}</small>
            </div>
            <div class="rule-actions">
              <button onclick="browserCustom.toggleRule('${rule.id}')" class="btn-small">Toggle</button>
              <button onclick="browserCustom.deleteRule('${rule.id}')" class="btn-small btn-danger">Delete</button>
            </div>
          `;
          rulesList.appendChild(ruleElement);
        });
      }
    } catch (error) {
      console.error('Failed to load rules:', error);
    }
  }

  urlMatches(pattern, url) {
    if (pattern === '<all_urls>') return true;
    
    // Simple wildcard matching
    const regex = new RegExp(
      '^' + pattern.replace(/\*/g, '.*').replace(/\?/g, '.') + '$'
    );
    return regex.test(url);
  }

  updatePageTitle(title) {
    // Update window title if running in Electron
    if (window.electronAPI) {
      // Let the main process handle title updates
    }
  }

  async addQuickRule() {
    const url = document.getElementById('quickUrl').value;
    const findText = document.getElementById('quickFind').value;
    const replaceText = document.getElementById('quickReplace').value;
    
    if (!url || !findText) {
      alert('Please enter URL pattern and text to replace');
      return;
    }
    
    const rule = {
      name: `Quick Rule - ${findText.substring(0, 20)}`,
      url: url,
      method: '*',
      responseType: '*',
      modifications: [
        {
          type: 'replace',
          pattern: findText,
          value: replaceText
        }
      ],
      enabled: true
    };
    
    try {
      await window.electronAPI.addRule(rule);
      this.loadCurrentRules();
      
      // Clear form
      document.getElementById('quickFind').value = '';
      document.getElementById('quickReplace').value = '';
      
      alert('Rule added successfully!');
    } catch (error) {
      alert('Failed to add rule: ' + error.message);
    }
  }

  async toggleRule(ruleId) {
    try {
      await window.electronAPI.toggleRule(ruleId);
      this.loadCurrentRules();
    } catch (error) {
      alert('Failed to toggle rule: ' + error.message);
    }
  }

  async deleteRule(ruleId) {
    if (!confirm('Are you sure you want to delete this rule?')) {
      return;
    }
    
    try {
      await window.electronAPI.deleteRule(ruleId);
      this.loadCurrentRules();
    } catch (error) {
      alert('Failed to delete rule: ' + error.message);
    }
  }
}