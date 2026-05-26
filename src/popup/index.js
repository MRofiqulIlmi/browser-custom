// Popup UI logic and interaction
class PopupManager {
  constructor() {
    this.rules = [];
    this.currentTab = 'rules';
    this.init();
  }

  async init() {
    await this.loadRules();
    this.setupEventListeners();
    this.renderRules();
    this.updateStats();
  }

  async loadRules() {
    try {
      const response = await chrome.runtime.sendMessage({ action: 'getRules' });
      this.rules = response || [];
    } catch (error) {
      console.error('Failed to load rules:', error);
      this.rules = [];
    }
  }

  setupEventListeners() {
    // Tab switching
    document.querySelectorAll('.tab-button').forEach(button => {
      button.addEventListener('click', (e) => this.switchTab(e.target.dataset.tab));
    });

    // Add rule button
    document.getElementById('addRuleBtn').addEventListener('click', () => this.showAddRuleModal());
    document.getElementById('addFirstRuleBtn').addEventListener('click', () => this.showAddRuleModal());

    // Modal controls
    document.getElementById('closeModalBtn').addEventListener('click', () => this.hideAddRuleModal());
    document.getElementById('cancelRuleBtn').addEventListener('click', () => this.hideAddRuleModal());
    document.getElementById('saveRuleBtn').addEventListener('click', () => this.saveRule());

    // Form controls
    document.getElementById('ruleModification').addEventListener('change', (e) => this.toggleModificationFields(e.target.value));
    document.getElementById('addHeaderBtn').addEventListener('click', () => this.addHeaderField());

    // Settings
    document.getElementById('exportRulesBtn').addEventListener('click', () => this.exportRules());
    document.getElementById('importRulesBtn').addEventListener('click', () => this.importRules());
    document.getElementById('resetBtn').addEventListener('click', () => this.resetAll());

    // Options page
    document.getElementById('openOptionsBtn').addEventListener('click', () => this.openOptions());

    // Monitor controls
    document.getElementById('clearMonitorBtn').addEventListener('click', () => this.clearMonitor());
  }

  switchTab(tabName) {
    // Update tab buttons
    document.querySelectorAll('.tab-button').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === tabName);
    });

    // Update tab content
    document.querySelectorAll('.tab-content').forEach(content => {
      content.classList.toggle('active', content.id === `${tabName}Tab`);
    });

    this.currentTab = tabName;

    // Load tab-specific content
    if (tabName === 'monitor') {
      this.loadMonitorData();
    }
  }

  renderRules() {
    const rulesList = document.getElementById('rulesList');
    const emptyState = document.getElementById('emptyRules');

    if (this.rules.length === 0) {
      rulesList.style.display = 'none';
      emptyState.style.display = 'block';
      return;
    }

    rulesList.style.display = 'block';
    emptyState.style.display = 'none';

    rulesList.innerHTML = this.rules.map(rule => this.createRuleElement(rule)).join('');

    // Add event listeners to rule elements
    this.attachRuleEventListeners();
  }

  createRuleElement(rule) {
    return `
      <div class="rule-item" data-rule-id="${rule.id}">
        <div class="rule-header">
          <div class="rule-info">
            <h4>${rule.name}</h4>
            <p class="rule-url">${rule.url}</p>
          </div>
          <div class="rule-controls">
            <label class="switch">
              <input type="checkbox" ${rule.enabled ? 'checked' : ''} data-rule-id="${rule.id}">
              <span class="slider"></span>
            </label>
            <button class="btn-icon btn-edit" data-rule-id="${rule.id}" title="Edit">✏️</button>
            <button class="btn-icon btn-delete" data-rule-id="${rule.id}" title="Delete">🗑️</button>
          </div>
        </div>
        <div class="rule-details">
          <span class="badge method">${rule.method || 'GET'}</span>
          <span class="badge type">${rule.responseType || 'json'}</span>
          ${rule.statusCode ? `<span class="badge status-code">Status: ${rule.statusCode}</span>` : ''}
          <span class="badge modifications">${rule.modifications?.length || 0} modifications</span>
        </div>
      </div>
    `;
  }

  attachRuleEventListeners() {
    // Toggle switches
    document.querySelectorAll('.rule-item input[type="checkbox"]').forEach(checkbox => {
      checkbox.addEventListener('change', (e) => this.toggleRule(e.target.dataset.ruleId, e.target.checked));
    });

    // Edit buttons
    document.querySelectorAll('.btn-edit').forEach(btn => {
      btn.addEventListener('click', (e) => this.editRule(e.target.dataset.ruleId));
    });

    // Delete buttons
    document.querySelectorAll('.btn-delete').forEach(btn => {
      btn.addEventListener('click', (e) => this.deleteRule(e.target.dataset.ruleId));
    });
  }

  showAddRuleModal() {
    document.getElementById('addRuleModal').style.display = 'block';
    document.getElementById('ruleForm').reset();
  }

  hideAddRuleModal() {
    document.getElementById('addRuleModal').style.display = 'none';
  }

  toggleModificationFields(type) {
    const replaceGroup = document.getElementById('replaceGroup');
    const valueGroup = document.getElementById('valueGroup');
    const jsonPathGroup = document.getElementById('jsonPathGroup');
    const headerGroup = document.getElementById('headerGroup');

    // Hide all groups first
    replaceGroup.style.display = 'none';
    valueGroup.style.display = 'none';
    jsonPathGroup.style.display = 'none';
    headerGroup.style.display = 'none';

    // Show relevant groups based on modification type
    switch (type) {
      case 'replace':
        replaceGroup.style.display = 'block';
        valueGroup.style.display = 'block';
        break;
      case 'jsonpath':
        jsonPathGroup.style.display = 'block';
        valueGroup.style.display = 'block';
        document.querySelector('#valueGroup label').textContent = 'New Value';
        break;
      case 'header':
        headerGroup.style.display = 'block';
        break;
      case 'javascript':
        replaceGroup.style.display = 'block';
        document.querySelector('#replaceGroup label').textContent = 'JavaScript Code';
        document.getElementById('replacePattern').placeholder = '// Your modification code';
        break;
    }
  }

  addHeaderField() {
    const headerList = document.getElementById('headerList');
    const headerItem = document.createElement('div');
    headerItem.className = 'header-item';
    headerItem.innerHTML = `
      <input type="text" placeholder="Header name" class="header-name">
      <input type="text" placeholder="Header value" class="header-value">
      <button type="button" class="btn-remove">-</button>
    `;
    headerList.appendChild(headerItem);

    // Add remove listener
    headerItem.querySelector('.btn-remove').addEventListener('click', () => headerItem.remove());
  }

  async saveRule() {
    const form = document.getElementById('ruleForm');
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    const rule = this.collectFormData();
    
    try {
      const newRule = await chrome.runtime.sendMessage({
        action: 'addRule',
        rule
      });

      this.rules.push(newRule);
      this.renderRules();
      this.hideAddRuleModal();
    } catch (error) {
      console.error('Failed to save rule:', error);
      alert('Failed to save rule. Please try again.');
    }
  }

  collectFormData() {
    const modificationType = document.getElementById('ruleModification').value;
    const statusCodeValue = document.getElementById('ruleStatusCode').value;
    const rule = {
      name: document.getElementById('ruleName').value,
      url: document.getElementById('ruleUrl').value,
      method: document.getElementById('ruleMethod').value,
      responseType: document.getElementById('ruleResponseType').value,
      statusCode: statusCodeValue ? parseInt(statusCodeValue, 10) : null,
      modifications: [],
      headers: {}
    };

    switch (modificationType) {
      case 'replace':
        rule.modifications.push({
          type: 'replace',
          pattern: document.getElementById('replacePattern').value,
          value: document.getElementById('replaceValue').value
        });
        break;
      case 'jsonpath':
        rule.modifications.push({
          type: 'jsonpath',
          path: document.getElementById('jsonPath').value,
          value: document.getElementById('replaceValue').value
        });
        break;
      case 'header':
        document.querySelectorAll('.header-item').forEach(item => {
          const name = item.querySelector('.header-name').value;
          const value = item.querySelector('.header-value').value;
          if (name && value) {
            rule.headers[name] = value;
          }
        });
        break;
      case 'javascript':
        rule.modifications.push({
          type: 'javascript',
          script: document.getElementById('replacePattern').value
        });
        break;
    }

    return rule;
  }

  async toggleRule(ruleId, enabled) {
    try {
      await chrome.runtime.sendMessage({
        action: 'toggleRule',
        id: ruleId
      });

      const rule = this.rules.find(r => r.id === ruleId);
      if (rule) {
        rule.enabled = enabled;
      }
    } catch (error) {
      console.error('Failed to toggle rule:', error);
    }
  }

  async editRule(ruleId) {
    const rule = this.rules.find(r => r.id === ruleId);
    if (!rule) return;

    // Populate form with existing rule data
    document.getElementById('ruleName').value = rule.name;
    document.getElementById('ruleUrl').value = rule.url;
    document.getElementById('ruleMethod').value = rule.method || 'GET';
    document.getElementById('ruleResponseType').value = rule.responseType || 'json';
    document.getElementById('ruleStatusCode').value = rule.statusCode || '';

    // Handle modifications
    if (rule.modifications && rule.modifications.length > 0) {
      const modification = rule.modifications[0];
      document.getElementById('ruleModification').value = modification.type;
      this.toggleModificationFields(modification.type);

      switch (modification.type) {
        case 'replace':
          document.getElementById('replacePattern').value = modification.pattern;
          document.getElementById('replaceValue').value = modification.value;
          break;
        case 'jsonpath':
          document.getElementById('jsonPath').value = modification.path;
          document.getElementById('replaceValue').value = modification.value;
          break;
        case 'javascript':
          document.getElementById('replacePattern').value = modification.script;
          break;
      }
    }

    this.showAddRuleModal();
  }

  async deleteRule(ruleId) {
    if (!confirm('Are you sure you want to delete this rule?')) return;

    try {
      await chrome.runtime.sendMessage({
        action: 'deleteRule',
        id: ruleId
      });

      this.rules = this.rules.filter(r => r.id !== ruleId);
      this.renderRules();
    } catch (error) {
      console.error('Failed to delete rule:', error);
    }
  }

  async loadMonitorData() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow });
      const response = await chrome.tabs.sendMessage(tab.id, {
        action: 'getInterceptedRequests'
      });

      this.renderMonitorData(response?.requests || []);
    } catch (error) {
      console.error('Failed to load monitor data:', error);
    }
  }

  renderMonitorData(requests) {
    const monitorList = document.getElementById('monitorList');
    
    if (requests.length === 0) {
      monitorList.innerHTML = '<p class="empty-message">No requests intercepted yet</p>';
      return;
    }

    monitorList.innerHTML = requests.map(([id, request]) => `
      <div class="monitor-item">
        <div class="monitor-info">
          <span class="monitor-method">${request.method}</span>
          <span class="monitor-url">${request.url}</span>
        </div>
        <div class="monitor-time">
          ${new Date(request.timestamp).toLocaleTimeString()}
        </div>
      </div>
    `).join('');
  }

  updateStats() {
    const totalRequests = document.querySelectorAll('.monitor-item').length;
    const modifiedRequests = this.rules.filter(r => r.enabled).length;

    document.getElementById('totalRequests').textContent = totalRequests;
    document.getElementById('modifiedRequests').textContent = modifiedRequests;
  }

  clearMonitor() {
    try {
      chrome.tabs.query({ active: true, currentWindow }, ([tab]) => {
        chrome.tabs.sendMessage(tab.id, {
          action: 'clearInterceptedRequests'
        });
      });
      
      document.getElementById('monitorList').innerHTML = '<p class="empty-message">Monitor cleared</p>';
      this.updateStats();
    } catch (error) {
      console.error('Failed to clear monitor:', error);
    }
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
      a.download = `browserrule-rules-${Date.now()}.json`;
      a.click();
      
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Failed to export rules:', error);
    }
  }

  async importRules() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    
    input.onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;

      try {
        const text = await file.text();
        const importData = JSON.parse(text);
        
        await chrome.runtime.sendMessage({
          action: 'importRules',
          rules: importData
        });

        await this.loadRules();
        this.renderRules();
        alert('Rules imported successfully!');
      } catch (error) {
        console.error('Failed to import rules:', error);
        alert('Failed to import rules. Please check the file format.');
      }
    };
    
    input.click();
  }

  async resetAll() {
    if (!confirm('Are you sure you want to reset all rules and settings? This cannot be undone.')) return;

    try {
      // Clear all rules
      await chrome.runtime.sendMessage({ action: 'clearAllRules' });
      
      // Reload rules
      await this.loadRules();
      this.renderRules();
      
      alert('All rules and settings have been reset.');
    } catch (error) {
      console.error('Failed to reset:', error);
    }
  }

  openOptions() {
    chrome.runtime.openOptionsPage();
  }
}

// Initialize popup when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  new PopupManager();
});