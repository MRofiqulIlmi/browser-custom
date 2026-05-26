class RuleManager {
  constructor(store) {
    this.store = store;
    this.rules = [];
    this.init();
  }

  async init() {
    await this.loadRules();
  }

  async loadRules() {
    try {
      this.rules = this.store.get('rules', this.getDefaultRules());
    } catch (error) {
      console.error('Failed to load rules:', error);
      this.rules = this.getDefaultRules();
    }
  }

  getDefaultRules() {
    return [
      {
        id: this.generateId(),
        name: 'Demo API Modifier',
        enabled: false,
        url: 'https://jsonplaceholder.typicode.com/posts/*',
        method: 'GET',
        responseType: 'json',
        modifications: [
          {
            type: 'jsonpath',
            path: '$.title',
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
      this.store.set('rules', this.rules);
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

  async getMatchingRules(url, method, contentType) {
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

  async validateRule(rule) {
    const errors = [];

    if (!rule.name || rule.name.trim().length === 0) {
      errors.push('Rule name is required');
    }

    if (!rule.url || rule.url.trim().length === 0) {
      errors.push('URL pattern is required');
    }

    if (rule.modifications && Array.isArray(rule.modifications)) {
      for (const modification of rule.modifications) {
        if (!modification.type) {
          errors.push('Modification type is required');
        }

        switch (modification.type) {
          case 'replace':
            if (!modification.pattern) {
              errors.push('Replace pattern is required');
            }
            break;
          case 'jsonpath':
            if (!modification.path) {
              errors.push('JSON Path is required');
            }
            break;
          case 'javascript':
            if (!modification.script) {
              errors.push('JavaScript script is required');
            }
            break;
        }
      }
    }

    return {
      isValid: errors.length === 0,
      errors
    };
  }

  generateId() {
    return 'rule_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
  }

  async getStatistics() {
    const total = this.rules.length;
    const enabled = this.rules.filter(rule => rule.enabled).length;
    const disabled = total - enabled;

    const byType = {};
    const byMethod = {};

    for (const rule of this.rules) {
      // Count by response type
      byType[rule.responseType] = (byType[rule.responseType] || 0) + 1;
      
      // Count by method
      byMethod[rule.method] = (byMethod[rule.method] || 0) + 1;
    }

    return {
      total,
      enabled,
      disabled,
      byType,
      byMethod
    };
  }

  async searchRules(query) {
    if (!query || query.trim().length === 0) {
      return this.rules;
    }

    const lowerQuery = query.toLowerCase();
    return this.rules.filter(rule => 
      rule.name.toLowerCase().includes(lowerQuery) ||
      rule.url.toLowerCase().includes(lowerQuery) ||
      (rule.modifications && rule.modifications.some(mod => 
        JSON.stringify(mod).toLowerCase().includes(lowerQuery)
      ))
    );
  }

  async duplicateRule(id) {
    const originalRule = this.rules.find(rule => rule.id === id);
    if (!originalRule) throw new Error('Rule not found');

    const duplicate = {
      ...originalRule,
      id: this.generateId(),
      name: `${originalRule.name} (Copy)`,
      enabled: false, // Start disabled
      createdAt: Date.now(),
      updatedAt: Date.now()
    };

    this.rules.push(duplicate);
    await this.saveRules();
    return duplicate;
  }

  async bulkOperation(operation, ruleIds) {
    const results = [];

    for (const id of ruleIds) {
      try {
        let result;
        switch (operation) {
          case 'enable':
            result = await this.enableRule(id);
            break;
          case 'disable':
            result = await this.disableRule(id);
            break;
          case 'delete':
            result = await this.deleteRule(id);
            break;
          default:
            throw new Error('Unknown operation');
        }
        results.push({ id, success: true, result });
      } catch (error) {
        results.push({ id, success: false, error: error.message });
      }
    }

    return results;
  }

  async enableRule(id) {
    const rule = this.rules.find(rule => rule.id === id);
    if (!rule) throw new Error('Rule not found');

    rule.enabled = true;
    rule.updatedAt = Date.now();
    return rule;
  }

  async disableRule(id) {
    const rule = this.rules.find(rule => rule.id === id);
    if (!rule) throw new Error('Rule not found');

    rule.enabled = false;
    rule.updatedAt = Date.now();
    return rule;
  }

  async clearAllRules() {
    this.rules = [];
    await this.saveRules();
    return true;
  }

  async resetToDefaults() {
    this.rules = this.getDefaultRules();
    await this.saveRules();
    return true;
  }

  async backupRules() {
    const backup = {
      version: '1.0',
      timestamp: Date.now(),
      rules: this.rules,
      settings: this.store.get('settings', {})
    };

    return backup;
  }

  async restoreBackup(backup) {
    if (!backup.version || !backup.rules) {
      throw new Error('Invalid backup file');
    }

    this.rules = backup.rules.map(rule => ({
      ...rule,
      id: rule.id || this.generateId(),
      createdAt: rule.createdAt || Date.now(),
      updatedAt: Date.now()
    }));

    if (backup.settings) {
      this.store.set('settings', backup.settings);
    }

    await this.saveRules();
    return {
      rulesRestored: this.rules.length,
      settingsRestored: !!backup.settings
    };
  }
}

module.exports = { RuleManager };