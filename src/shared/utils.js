// Shared utilities for BrowserCustom extension
export const Constants = {
  STORAGE_KEYS: {
    RULES: 'browserCustomRules',
    SETTINGS: 'browserCustomSettings',
    BACKUP: 'browserCustomBackup',
    LAST_BACKUP: 'lastBackup'
  },

  DEFAULT_SETTINGS: {
    autoStart: true,
    showNotifications: true,
    debugMode: false,
    maxLogEntries: 1000,
    logRetention: 24,
    responseSizeLimit: 10, // MB
    concurrentModifications: 5,
    disableForLocalhost: false,
    blockMaliciousPatterns: true,
    requireHttps: false,
    enableExperimental: false,
    customHeaders: '{}'
  },

  MODIFICATION_TYPES: {
    REPLACE: 'replace',
    JSON_PATH: 'jsonpath',
    HEADER_ONLY: 'header',
    JAVASCRIPT: 'javascript'
  },

  RESPONSE_TYPES: {
    JSON: 'json',
    HTML: 'html',
    JAVASCRIPT: 'javascript',
    CSS: 'css',
    TEXT: 'text',
    ANY: '*'
  },

  HTTP_METHODS: {
    GET: 'GET',
    POST: 'POST',
    PUT: 'PUT',
    DELETE: 'DELETE',
    PATCH: 'PATCH',
    HEAD: 'HEAD',
    OPTIONS: 'OPTIONS',
    ANY: '*'
  },

  NOTIFICATION_TYPES: {
    SUCCESS: 'success',
    ERROR: 'error',
    WARNING: 'warning',
    INFO: 'info'
  }
};

export const Utils = {
  // URL pattern matching
  matchesUrlPattern(pattern, url) {
    if (pattern === '<all_urls>') return true;
    
    // Handle regex patterns
    if (pattern.startsWith('/') && pattern.endsWith('/')) {
      try {
        const regex = new RegExp(pattern.slice(1, -1));
        return regex.test(url);
      } catch (e) {
        console.warn('Invalid regex pattern:', pattern);
        return false;
      }
    }
    
    // Handle wildcard patterns
    const regex = new RegExp(
      '^' + pattern.replace(/\*/g, '.*').replace(/\?/g, '.') + '$'
    );
    return regex.test(url);
  },

  // Deep clone objects
  deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  },

  // Generate unique ID
  generateId(prefix = 'id') {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  },

  // Format file size
  formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  },

  // Debounce function
  debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
      const later = () => {
        clearTimeout(timeout);
        func(...args);
      };
      clearTimeout(timeout);
      timeout = setTimeout(later, wait);
    };
  },

  // Validate JSON
  validateJson(jsonString) {
    try {
      JSON.parse(jsonString);
      return { valid: true, error: null };
    } catch (error) {
      return { valid: false, error: error.message };
    }
  },

  // Extract content type from headers
  getContentType(headers) {
    if (!headers || !Array.isArray(headers)) return 'text/plain';
    
    const contentType = headers.find(header => 
      header.name.toLowerCase() === 'content-type'
    );
    
    if (!contentType) return 'text/plain';
    
    const type = contentType.value.toLowerCase();
    
    if (type.includes('application/json')) return 'application/json';
    if (type.includes('text/html')) return 'text/html';
    if (type.includes('text/javascript') || type.includes('application/javascript')) return 'text/javascript';
    if (type.includes('text/css')) return 'text/css';
    
    return type.split(';')[0];
  },

  // Check if URL is localhost
  isLocalhost(url) {
    try {
      const urlObj = new URL(url);
      return urlObj.hostname === 'localhost' || 
             urlObj.hostname === '127.0.0.1' || 
             urlObj.hostname.startsWith('192.168.') ||
             urlObj.hostname.startsWith('10.') ||
             urlObj.hostname.endsWith('.local');
    } catch (e) {
      return false;
    }
  },

  // Check if URL is HTTPS
  isHttps(url) {
    try {
      return new URL(url).protocol === 'https:';
    } catch (e) {
      return false;
    }
  },

  // Sanitize malicious patterns
  sanitizeMaliciousPatterns(content) {
    const maliciousPatterns = [
      /<script[^>]*>.*?<\/script>/gis,
      /javascript:/gi,
      /on\w+\s*=/gi,
      /eval\s*\(/gi,
      /document\.write/gi
    ];

    let sanitized = content;
    for (const pattern of maliciousPatterns) {
      sanitized = sanitized.replace(pattern, '');
    }

    return sanitized;
  },

  // Format timestamp
  formatTimestamp(timestamp, format = 'relative') {
    const date = new Date(timestamp);
    
    if (format === 'relative') {
      const now = Date.now();
      const diff = now - timestamp;
      
      const seconds = Math.floor(diff / 1000);
      const minutes = Math.floor(seconds / 60);
      const hours = Math.floor(minutes / 60);
      const days = Math.floor(hours / 24);
      
      if (days > 0) return `${days} day${days > 1 ? 's' : ''} ago`;
      if (hours > 0) return `${hours} hour${hours > 1 ? 's' : ''} ago`;
      if (minutes > 0) return `${minutes} minute${minutes > 1 ? 's' : ''} ago`;
      return 'Just now';
    }
    
    return date.toLocaleString();
  },

  // Create notification
  showNotification(message, type = Constants.NOTIFICATION_TYPES.INFO, title = 'BrowserCustom') {
    if (!chrome.notifications) {
      console.log(`[${type.toUpperCase()}] ${title}: ${message}`);
      return;
    }

    const notificationOptions = {
      type: 'basic',
      iconUrl: '/icons/icon48.png',
      title,
      message
    };

    // Adjust icon and color based on type
    switch (type) {
      case Constants.NOTIFICATION_TYPES.SUCCESS:
        notificationOptions.iconUrl = '/icons/icon48-success.png';
        break;
      case Constants.NOTIFICATION_TYPES.ERROR:
        notificationOptions.iconUrl = '/icons/icon48-error.png';
        break;
      case Constants.NOTIFICATION_TYPES.WARNING:
        notificationOptions.iconUrl = '/icons/icon48-warning.png';
        break;
    }

    chrome.notifications.create(this.generateId('notification'), notificationOptions);
  },

  // Storage helpers
  async getStorage(key) {
    try {
      const result = await chrome.storage.local.get(key);
      return result[key];
    } catch (error) {
      console.error(`Failed to get storage key ${key}:`, error);
      return null;
    }
  },

  async setStorage(key, value) {
    try {
      await chrome.storage.local.set({ [key]: value });
      return true;
    } catch (error) {
      console.error(`Failed to set storage key ${key}:`, error);
      return false;
    }
  },

  async removeStorage(key) {
    try {
      await chrome.storage.local.remove(key);
      return true;
    } catch (error) {
      console.error(`Failed to remove storage key ${key}:`, error);
      return false;
    }
  },

  // Clear old logs based on retention settings
  async clearOldLogs(maxAge = 24 * 60 * 60 * 1000) { // 24 hours default
    try {
      const logs = await this.getStorage('browserCustomLogs') || [];
      const cutoffTime = Date.now() - maxAge;
      
      const filteredLogs = logs.filter(log => log.timestamp > cutoffTime);
      
      await this.setStorage('browserCustomLogs', filteredLogs);
      return filteredLogs.length;
    } catch (error) {
      console.error('Failed to clear old logs:', error);
      return 0;
    }
  },

  // Add log entry
  async addLogEntry(message, type = Constants.NOTIFICATION_TYPES.INFO, metadata = {}) {
    try {
      const logs = await this.getStorage('browserCustomLogs') || [];
      
      logs.push({
        id: this.generateId('log'),
        timestamp: Date.now(),
        message,
        type,
        metadata
      });

      // Keep only the most recent entries based on settings
      const settings = await this.getStorage(Constants.STORAGE_KEYS.SETTINGS) || Constants.DEFAULT_SETTINGS;
      const maxEntries = settings.maxLogEntries || 1000;
      
      if (logs.length > maxEntries) {
        logs.splice(0, logs.length - maxEntries);
      }

      await this.setStorage('browserCustomLogs', logs);
    } catch (error) {
      console.error('Failed to add log entry:', error);
    }
  },

  // Get active tab
  async getActiveTab() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow });
      return tab;
    } catch (error) {
      console.error('Failed to get active tab:', error);
      return null;
    }
  },

  // Inject script into tab
  async injectScript(tabId, script, frameId = 0) {
    try {
      return await chrome.scripting.executeScript({
        target: { tabId, frameId },
        func: new Function(script)
      });
    } catch (error) {
      console.error('Failed to inject script:', error);
      return null;
    }
  },

  // Parse JSONPath expression (simplified)
  parseJsonPath(path) {
    // Simple JSONPath parser for basic expressions
    // Supports: $.field, $.field[0], $.field[*], $.field.field2
    const cleanPath = path.replace(/^\$\.?/, '');
    const parts = cleanPath.split('.');
    
    return parts.map(part => {
      if (part.includes('[') && part.includes(']')) {
        const field = part.split('[')[0];
        const index = part.match(/\[(.*?)\]/)[1];
        return { field, index: index === '*' ? '*' : parseInt(index) };
      }
      return { field: part, index: null };
    });
  },

  // Get value from object using parsed JSONPath
  getValueByPath(obj, parsedPath) {
    let current = obj;
    
    for (const part of parsedPath) {
      if (part.index === '*') {
        // Return all values for array wildcard
        if (Array.isArray(current[part.field])) {
          return current[part.field];
        }
        return null;
      } else if (part.index !== null) {
        // Array index access
        if (Array.isArray(current[part.field]) && current[part.field][part.index] !== undefined) {
          current = current[part.field][part.index];
        } else {
          return null;
        }
      } else {
        // Object property access
        if (current[part.field] !== undefined) {
          current = current[part.field];
        } else {
          return null;
        }
      }
    }
    
    return current;
  },

  // Set value in object using parsed JSONPath
  setValueByPath(obj, parsedPath, value) {
    let current = obj;
    
    for (let i = 0; i < parsedPath.length; i++) {
      const part = parsedPath[i];
      const isLast = i === parsedPath.length - 1;
      
      if (part.index === '*') {
        // Set value for all items in array
        if (Array.isArray(current[part.field])) {
          current[part.field].forEach(item => {
            if (i < parsedPath.length - 1) {
              // Continue deeper into each item
              const remainingPath = parsedPath.slice(i + 1);
              this.setValueByPath(item, remainingPath, value);
            } else {
              // Set value directly on each item
              Object.assign(item, value);
            }
          });
        }
        return true;
      } else if (part.index !== null) {
        // Array index access
        if (!current[part.field]) {
          current[part.field] = [];
        }
        if (isLast) {
          current[part.field][part.index] = value;
        } else {
          if (!current[part.field][part.index]) {
            current[part.field][part.index] = {};
          }
          current = current[part.field][part.index];
        }
      } else {
        // Object property access
        if (!current[part.field]) {
          current[part.field] = isLast ? value : {};
        }
        if (isLast) {
          current[part.field] = value;
        } else {
          current = current[part.field];
        }
      }
    }
    
    return true;
  }
};