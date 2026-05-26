// Rule management for response modification
export class RuleManager {
  constructor() {
    this.rules = [];
    this.storageKey = 'browserCustomRules';
  }

  async loadRules() {
    try {
      const result = await chrome.storage.local.get(this.storageKey);
      this.rules = result[this.storageKey] || this.getDefaultRules();
    } catch (error) {
      console.error('Failed to load rules:', error);
      this.rules = this.getDefaultRules();
    }
  }

  getDefaultRules() {
    return [
      {
        id: 'example-api-modifier',
        name: 'Example API Modifier',
        enabled: false,
        url: 'https://jsonplaceholder.typicode.com/posts/*',
        method: 'GET',
        responseType: 'json',
        modifications: [
          {
            type: 'jsonpath',
            path: '$[*].title',
            value: 'Modified by BrowserCustom'
          }
        ],
        headers: {
          'X-Modified-By': 'BrowserCustom'
        },
        createdAt: Date.now(),
        updatedAt: Date.now()
      }
    ];
  }

  async saveRules() {
    try {
      await chrome.storage.local.set({ [this.storageKey]: this.rules });
      return true;
    } catch (error) {
      console.error('Failed to save rules:', error);
      return false;
    }
  }

  async getRules() {
    return this.rules;
  }

  async addRule(rule) {
    const newRule = {
      ...rule,
      id: this.generateId(),
      enabled: true,
      createdAt: Date.now(),
      updatedAt: Date.now()
    };

    this.rules.push(newRule);
    await this.saveRules();
    return newRule;
  }

  async updateRule(id, updates) {
    const index = this.rules.findIndex(rule => rule.id === id);
    if (index === -1) throw new Error('Rule not found');

    this.rules[index] = {
      ...this.rules[index],
      ...updates,
      id, // Preserve original ID
      updatedAt: Date.now()
    };

    await this.saveRules();
    return this.rules[index];
  }

  async deleteRule(id) {
    const index = this.rules.findIndex(rule => rule.id === id);
    if (index === -1) throw new Error('Rule not found');

    this.rules.splice(index, 1);
    await this.saveRules();
    return true;
  }

  async toggleRule(id) {
    const rule = this.rules.find(rule => rule.id === id);
    if (!rule) throw new Error('Rule not found');

    rule.enabled = !rule.enabled;
    rule.updatedAt = Date.now();
    await this.saveRules();
    return rule;
  }

  async exportRules() {
    return {
      version: '1.0',
      exportedAt: Date.now(),
      rules: this.rules
    };
  }

  async importRules(importData) {
    if (!importData.rules || !Array.isArray(importData.rules)) {
      throw new Error('Invalid import data');
    }

    this.rules = importData.rules.map(rule => ({
      ...rule,
      id: rule.id || this.generateId(),
      createdAt: rule.createdAt || Date.now(),
      updatedAt: Date.now()
    }));

    await this.saveRules();
    return this.rules;
  }

  getMatchingRules(url, method, contentType) {
    return this.rules.filter(rule => {
      if (!rule.enabled) return false;
      if (rule.method && rule.method !== '*' && rule.method !== method) return false;
      if (rule.responseType && rule.responseType !== '*' && contentType && !contentType.includes(rule.responseType)) return false;

      return this.matchesUrlPattern(rule.url, url);
    });
  }

  matchesUrlPattern(pattern, url) {
    if (pattern === '<all_urls>') return true;
    
    // Simple wildcard matching
    const regex = new RegExp(
      '^' + pattern.replace(/\*/g, '.*').replace(/\?/g, '.') + '$'
    );
    return regex.test(url);
  }

  generateId() {
    return 'rule_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
  }
}