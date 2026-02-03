// Options page JavaScript
class OptionsManager {
  constructor() {
    this.settings = {};
    this.rules = [];
    this.init();
  }

  async init() {
    await this.loadSettings();
    await this.loadRules();
    this.setupEventListeners();
    this.populateForm();
    this.updateStats();
  }

  async loadSettings() {
    try {
      const result = await chrome.storage.local.get('browserCustomSettings');
      this.settings = {
        autoStart: true,
        showNotifications: true,
        debugMode: false,
        maxLogEntries: 1000,
        logRetention: 24,
        responseSizeLimit: 10,
        concurrentModifications: 5,
        disableForLocalhost: false,
        blockMaliciousPatterns: true,
        requireHttps: false,
        enableExperimental: false,
        customHeaders: '{}',
        ...result.browserCustomSettings
      };
    } catch (error) {
      console.error('Failed to load settings:', error);
    }
  }

  async loadRules() {
    try {
      const response = await chrome.runtime.sendMessage({ action: 'getRules' });
      this.rules = response || [];
    } catch (error) {
      console.error('Failed to load rules:', error);
    }
  }

  setupEventListeners() {
    // Navigation
    document.querySelectorAll('.nav-button').forEach(button => {
      button.addEventListener('click', (e) => this.switchSection(e.target.dataset.section));
    });

    // Settings form controls
    document.querySelectorAll('input[type="checkbox"], input[type="number"], textarea').forEach(input => {
      input.addEventListener('change', () => this.markAsDirty());
    });

    // Rules management
    document.getElementById('exportAllRules').addEventListener('click', () => this.exportRules());
    document.getElementById('importRules').addEventListener('click', () => this.importRules());
    document.getElementById('backupRules').addEventListener('click', () => this.createBackup());
    document.getElementById('clearAllRules').addEventListener('click', () => this.clearAllRules());

    // Rules editor
    document.getElementById('formatRules').addEventListener('click', () => this.formatRulesEditor());
    document.getElementById('validateRules').addEventListener('click', () => this.validateRulesEditor());
    document.getElementById('resetEditor').addEventListener('click', () => this.resetRulesEditor());
    document.getElementById('rulesEditor').addEventListener('input', () => this.markAsDirty());

    // Save and reset
    document.getElementById('saveSettings').addEventListener('click', () => this.saveSettings());
    document.getElementById('resetToDefaults').addEventListener('click', () => this.resetToDefaults());

    // File input for imports
    document.getElementById('fileInput').addEventListener('change', (e) => this.handleFileImport(e));
  }

  switchSection(sectionName) {
    // Update navigation
    document.querySelectorAll('.nav-button').forEach(button => {
      button.classList.toggle('active', button.dataset.section === sectionName);
    });

    // Update sections
    document.querySelectorAll('.section').forEach(section => {
      section.classList.toggle('active', section.id === `${sectionName}Section`);
    });

    // Load section-specific content
    if (sectionName === 'rules') {
      this.loadRulesEditor();
    }
  }

  populateForm() {
    // Populate general settings
    document.getElementById('autoStart').checked = this.settings.autoStart;
    document.getElementById('showNotifications').checked = this.settings.showNotifications;
    document.getElementById('debugMode').checked = this.settings.debugMode;
    document.getElementById('maxLogEntries').value = this.settings.maxLogEntries;
    document.getElementById('logRetention').value = this.settings.logRetention;

    // Populate advanced settings
    document.getElementById('responseSizeLimit').value = this.settings.responseSizeLimit;
    document.getElementById('concurrentModifications').value = this.settings.concurrentModifications;
    document.getElementById('disableForLocalhost').checked = this.settings.disableForLocalhost;
    document.getElementById('blockMaliciousPatterns').checked = this.settings.blockMaliciousPatterns;
    document.getElementById('requireHttps').checked = this.settings.requireHttps;
    document.getElementById('enableExperimental').checked = this.settings.enableExperimental;
    document.getElementById('customHeaders').value = this.settings.customHeaders;
  }

  async loadRulesEditor() {
    const editor = document.getElementById('rulesEditor');
    editor.value = JSON.stringify(this.rules, null, 2);
    this.updateEditorStatus('Ready', 'success');
  }

  updateStats() {
    const totalRules = this.rules.length;
    const activeRules = this.rules.filter(rule => rule.enabled).length;
    const totalModifications = this.rules.reduce((sum, rule) => 
      sum + (rule.modifications ? rule.modifications.length : 0), 0);

    document.getElementById('totalRulesCount').textContent = totalRules;
    document.getElementById('activeRulesCount').textContent = activeRules;
    document.getElementById('totalModifications').textContent = totalModifications;

    // Update last backup time
    chrome.storage.local.get('lastBackup').then(result => {
      const lastBackup = result.lastBackup;
      if (lastBackup) {
        const date = new Date(lastBackup);
        document.getElementById('lastBackup').textContent = date.toLocaleDateString();
      } else {
        document.getElementById('lastBackup').textContent = 'Never';
      }
    });
  }

  formatRulesEditor() {
    try {
      const editor = document.getElementById('rulesEditor');
      const rules = JSON.parse(editor.value);
      editor.value = JSON.stringify(rules, null, 2);
      this.updateEditorStatus('Formatted successfully', 'success');
    } catch (error) {
      this.updateEditorStatus('Invalid JSON - cannot format', 'error');
    }
  }

  validateRulesEditor() {
    try {
      const editor = document.getElementById('rulesEditor');
      const rules = JSON.parse(editor.value);
      
      if (!Array.isArray(rules)) {
        throw new Error('Rules must be an array');
      }

      let validCount = 0;
      for (const rule of rules) {
        if (!rule.id || !rule.name || !rule.url) {
          throw new Error(`Invalid rule: missing required fields`);
        }
        validCount++;
      }

      this.updateEditorStatus(`Valid JSON: ${validCount} rules found`, 'success');
    } catch (error) {
      this.updateEditorStatus(`Validation failed: ${error.message}`, 'error');
    }
  }

  resetRulesEditor() {
    this.loadRulesEditor();
  }

  updateEditorStatus(message, type) {
    const status = document.getElementById('editorStatus');
    const statusText = status.querySelector('.status-text');
    
    statusText.textContent = message;
    status.className = `editor-status ${type}`;
  }

  async exportRules() {
    try {
      const exportData = await chrome.runtime.sendMessage({ action: 'exportRules' });
      const blob = new Blob([JSON.stringify(exportData, null, 2)], {
        type: 'application/json'
      });
      
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `browserrule-rules-${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      
      URL.revokeObjectURL(url);
      this.showMessage('Rules exported successfully!');
    } catch (error) {
      console.error('Failed to export rules:', error);
      this.showMessage('Failed to export rules', 'error');
    }
  }

  importRules() {
    document.getElementById('fileInput').click();
  }

  async handleFileImport(event) {
    const file = event.target.files[0];
    if (!file) return;

    try {
      const text = await file.text();
      const importData = JSON.parse(text);
      
      // Validate import data
      if (!importData.rules || !Array.isArray(importData.rules)) {
        throw new Error('Invalid import file format');
      }

      await chrome.runtime.sendMessage({
        action: 'importRules',
        rules: importData
      });

      await this.loadRules();
      this.loadRulesEditor();
      this.updateStats();
      this.showMessage('Rules imported successfully!');
    } catch (error) {
      console.error('Failed to import rules:', error);
      this.showMessage(`Failed to import: ${error.message}`, 'error');
    }

    // Clear file input
    event.target.value = '';
  }

  async createBackup() {
    try {
      const backupData = {
        version: '1.0',
        timestamp: Date.now(),
        settings: this.settings,
        rules: this.rules
      };

      const blob = new Blob([JSON.stringify(backupData, null, 2)], {
        type: 'application/json'
      });
      
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `browserrule-backup-${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      
      URL.revokeObjectURL(url);
      
      // Store backup timestamp
      await chrome.storage.local.set({ lastBackup: Date.now() });
      this.updateStats();
      this.showMessage('Backup created successfully!');
    } catch (error) {
      console.error('Failed to create backup:', error);
      this.showMessage('Failed to create backup', 'error');
    }
  }

  async clearAllRules() {
    if (!confirm('Are you sure you want to delete all rules? This action cannot be undone.')) {
      return;
    }

    try {
      // Delete all rules
      for (const rule of this.rules) {
        await chrome.runtime.sendMessage({
          action: 'deleteRule',
          id: rule.id
        });
      }

      await this.loadRules();
      this.loadRulesEditor();
      this.updateStats();
      this.showMessage('All rules cleared successfully!');
    } catch (error) {
      console.error('Failed to clear rules:', error);
      this.showMessage('Failed to clear rules', 'error');
    }
  }

  async saveSettings() {
    try {
      // Collect settings from form
      const newSettings = {
        autoStart: document.getElementById('autoStart').checked,
        showNotifications: document.getElementById('showNotifications').checked,
        debugMode: document.getElementById('debugMode').checked,
        maxLogEntries: parseInt(document.getElementById('maxLogEntries').value),
        logRetention: parseInt(document.getElementById('logRetention').value),
        responseSizeLimit: parseInt(document.getElementById('responseSizeLimit').value),
        concurrentModifications: parseInt(document.getElementById('concurrentModifications').value),
        disableForLocalhost: document.getElementById('disableForLocalhost').checked,
        blockMaliciousPatterns: document.getElementById('blockMaliciousPatterns').checked,
        requireHttps: document.getElementById('requireHttps').checked,
        enableExperimental: document.getElementById('enableExperimental').checked,
        customHeaders: document.getElementById('customHeaders').value
      };

      // Validate custom headers JSON
      try {
        JSON.parse(newSettings.customHeaders);
      } catch (error) {
        throw new Error('Custom headers must be valid JSON');
      }

      // Save settings
      await chrome.storage.local.set({ browserCustomSettings: newSettings });
      this.settings = newSettings;

      // Save rules from editor if changed
      try {
        const editor = document.getElementById('rulesEditor');
        const editedRules = JSON.parse(editor.value);
        
        if (JSON.stringify(editedRules) !== JSON.stringify(this.rules)) {
          await chrome.runtime.sendMessage({
            action: 'importRules',
            rules: { version: '1.0', rules: editedRules }
          });
          await this.loadRules();
        }
      } catch (error) {
        console.warn('Rules editor content invalid, skipping rules save');
      }

      this.updateStats();
      this.showMessage('Settings saved successfully!', 'success');
    } catch (error) {
      console.error('Failed to save settings:', error);
      this.showMessage(`Failed to save: ${error.message}`, 'error');
    }
  }

  async resetToDefaults() {
    if (!confirm('Are you sure you want to reset all settings to defaults? This cannot be undone.')) {
      return;
    }

    try {
      // Clear all stored data
      await chrome.storage.local.clear();
      
      // Reload defaults
      await this.loadSettings();
      await this.loadRules();
      this.populateForm();
      this.loadRulesEditor();
      this.updateStats();
      
      this.showMessage('Settings reset to defaults!', 'success');
    } catch (error) {
      console.error('Failed to reset settings:', error);
      this.showMessage('Failed to reset settings', 'error');
    }
  }

  showMessage(message, type = 'success') {
    const saveStatus = document.getElementById('saveStatus');
    const saveStatusText = document.getElementById('saveStatusText');
    
    saveStatusText.textContent = message;
    saveStatus.className = `save-status ${type}`;
    saveStatus.style.display = 'block';
    
    setTimeout(() => {
      saveStatus.style.display = 'none';
    }, 3000);
  }

  markAsDirty() {
    // Visual indication that settings have changed
    document.body.classList.add('settings-dirty');
  }
}

// Initialize options page
document.addEventListener('DOMContentLoaded', () => {
  new OptionsManager();
});