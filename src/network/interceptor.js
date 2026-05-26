const { JSONPath } = require('jsonpath-plus');

class NetworkInterceptor {
  constructor(ruleManager) {
    this.ruleManager = ruleManager;
    this.networkLogs = [];
    this.activeRequests = new Map();
    this.responseCache = new Map();
    this.maxLogEntries = 1000;
  }

  async handleBeforeRequest(details) {
    const { requestId, url, method, requestBody } = details;
    
    // Store request info for later processing
    this.activeRequests.set(requestId, {
      url,
      method,
      timestamp: Date.now(),
      body: requestBody
    });

    // Log the request
    this.addNetworkLog({
      type: 'request',
      requestId,
      url,
      method,
      timestamp: Date.now()
    });

    // Check if any rules want to modify the request
    const matchingRules = await this.ruleManager.getMatchingRules(url, method);
    
    if (matchingRules.some(rule => rule.requestModifications)) {
      // Apply request modifications if needed
      return this.applyRequestModifications(details, matchingRules);
    }

    return { cancel: false };
  }

  async handleHeadersReceived(details) {
    const { requestId, url, method, responseHeaders, statusCode } = details;
    
    // Update request info with response details
    if (this.activeRequests.has(requestId)) {
      const requestInfo = this.activeRequests.get(requestId);
      requestInfo.statusCode = statusCode;
      requestInfo.responseHeaders = responseHeaders;
    }

    // Get matching rules for this request
    const contentType = this.getHeaderValue(responseHeaders, 'content-type');
    const matchingRules = await this.ruleManager.getMatchingRules(url, method, contentType);

    if (matchingRules.length === 0) {
      return {};
    }

    console.log(`[NetworkInterceptor] ${matchingRules.length} rules matched for ${method} ${url}`);

    const result = {};

    // Apply header modifications (keep Electron's object format)
    let headersModified = false;
    for (const rule of matchingRules) {
      if (rule.headers && Object.keys(rule.headers).length > 0) {
        headersModified = true;
        if (!result.responseHeaders) {
          // Clone the headers object
          result.responseHeaders = Object.assign({}, responseHeaders);
        }
        for (const [name, value] of Object.entries(rule.headers)) {
          result.responseHeaders[name] = [value];
        }
      }
    }

    // Check for status code override
    let overrideStatusCode = null;
    for (const rule of matchingRules) {
      if (rule.statusCode) {
        overrideStatusCode = rule.statusCode;
        result.statusLine = `HTTP/1.1 ${overrideStatusCode} ${this.getStatusText(overrideStatusCode)}`;
        console.log(`[NetworkInterceptor] Overriding status ${statusCode} → ${overrideStatusCode} for ${url}`);
        break;
      }
    }

    // Check if we need to modify the response body
    const needsBodyModification = matchingRules.some(rule =>
      rule.modifications && rule.modifications.length > 0
    );

    if (needsBodyModification) {
      this.activeRequests.set(requestId + '_body', {
        ...this.activeRequests.get(requestId),
        matchingRules
      });
    }

    // Log the response
    this.addNetworkLog({
      type: 'response',
      requestId,
      url,
      method,
      statusCode: overrideStatusCode || statusCode,
      contentType,
      timestamp: Date.now(),
      modified: matchingRules.length > 0
    });

    return result;
  }

  async handleResponseCompleted(details) {
    const { requestId } = details;
    const bodyRequestKey = requestId + '_body';
    
    // Check if we have a request that needs body modification
    if (!this.activeRequests.has(bodyRequestKey)) {
      return;
    }

    const requestInfo = this.activeRequests.get(bodyRequestKey);
    const { url, method, matchingRules, modifiedHeaders } = requestInfo;

    try {
      // Get the response body
      const responseBody = await this.getResponseBody(details);
      
      if (responseBody) {
        // Apply body modifications
        const modifiedBody = await this.applyBodyModifications(responseBody, matchingRules);
        
        if (modifiedBody && modifiedBody !== responseBody) {
          // Cache the modified response
          this.responseCache.set(requestId, {
            body: modifiedBody,
            headers: modifiedHeaders,
            timestamp: Date.now()
          });

          // Log the modification
          this.addNetworkLog({
            type: 'modification',
            requestId,
            url,
            method,
            originalSize: responseBody.length,
            modifiedSize: modifiedBody.length,
            timestamp: Date.now()
          });
        }
      }
    } catch (error) {
      console.error('Failed to modify response body:', error);
      
      this.addNetworkLog({
        type: 'error',
        requestId,
        url,
        method,
        error: error.message,
        timestamp: Date.now()
      });
    } finally {
      // Clean up
      this.activeRequests.delete(requestId);
      this.activeRequests.delete(bodyRequestKey);
    }
  }

  async applyRequestModifications(details, rules) {
    // For now, we don't modify requests, but this could be extended
    return { cancel: false };
  }

  applyHeaderModifications(headers, modifications) {
    // Handle both object format (Electron) and array format
    if (!Array.isArray(headers)) {
      // Convert object format to array format for processing
      headers = Object.entries(headers).map(([name, value]) => ({
        name,
        value: Array.isArray(value) ? value[0] : value
      }));
    }

    const modifiedHeaders = [...headers];

    for (const [name, value] of Object.entries(modifications)) {
      const existingIndex = modifiedHeaders.findIndex(h => 
        h.name.toLowerCase() === name.toLowerCase()
      );

      if (existingIndex >= 0) {
        // Modify existing header
        modifiedHeaders[existingIndex] = { name, value };
      } else {
        // Add new header
        modifiedHeaders.push({ name, value });
      }
    }

    return modifiedHeaders;
  }

  async applyBodyModifications(body, rules) {
    let modifiedBody = body;

    for (const rule of rules) {
      if (!rule.modifications) continue;

      for (const modification of rule.modifications) {
        modifiedBody = await this.applySingleModification(modifiedBody, modification);
      }
    }

    return modifiedBody;
  }

  async applySingleModification(body, modification) {
    switch (modification.type) {
      case 'replace':
        return body.replace(
          new RegExp(modification.pattern, modification.flags || 'g'),
          modification.value
        );

      case 'jsonpath':
        try {
          const jsonData = JSON.parse(body);
          const result = JSONPath({ path: modification.path, json: jsonData });
          
          if (result.length > 0) {
            // Apply the modification using JSONPath
            JSONPath({
              path: modification.path,
              json: jsonData,
              value: modification.value,
              callback: (data) => {
                // This is a simplified approach
                console.log('JSONPath modification applied');
              }
            });
            
            // For now, implement simple replacement
            const pathParts = modification.path.replace('$.', '').split('.');
            let current = jsonData;
            
            for (let i = 0; i < pathParts.length - 1; i++) {
              if (pathParts[i].includes('[')) {
                // Handle array indices
                const [field, indexStr] = pathParts[i].split('[');
                const index = parseInt(indexStr.replace(']', ''));
                current = current[field][index];
              } else {
                current = current[pathParts[i]];
              }
            }
            
            const finalField = pathParts[pathParts.length - 1].replace('[*]', '');
            if (current[finalField] !== undefined) {
              current[finalField] = modification.value;
            }
          }
          
          return JSON.stringify(jsonData, null, 2);
        } catch (error) {
          console.error('JSONPath modification failed:', error);
          return body;
        }

      case 'javascript':
        try {
          const func = new Function('body', 'console', modification.script);
          return func(body, console);
        } catch (error) {
          console.error('JavaScript modification failed:', error);
          return body;
        }

      default:
        console.warn('Unknown modification type:', modification.type);
        return body;
    }
  }

  async getResponseBody(details) {
    // In Electron, we need to use different methods to get response body
    // This is a simplified implementation
    
    try {
      // For now, we'll use a placeholder
      // In a real implementation, you'd need to use protocol interception
      return null;
    } catch (error) {
      console.error('Failed to get response body:', error);
      return null;
    }
  }

  getStatusText(statusCode) {
    const statusTexts = {
      200: 'OK', 201: 'Created', 204: 'No Content',
      301: 'Moved Permanently', 302: 'Found', 304: 'Not Modified',
      400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden',
      404: 'Not Found', 405: 'Method Not Allowed', 408: 'Request Timeout',
      409: 'Conflict', 410: 'Gone', 422: 'Unprocessable Entity',
      429: 'Too Many Requests',
      500: 'Internal Server Error', 502: 'Bad Gateway',
      503: 'Service Unavailable', 504: 'Gateway Timeout'
    };
    return statusTexts[statusCode] || 'Unknown';
  }

  getHeaderValue(headers, name) {
    if (!headers) return null;
    
    // Handle both object format (Electron) and array format
    if (Array.isArray(headers)) {
      const header = headers.find(h => h.name.toLowerCase() === name.toLowerCase());
      return header ? header.value : null;
    } else {
      // Object format: { 'content-type': ['value1', 'value2'] }
      const normalizedName = name.toLowerCase();
      const key = Object.keys(headers).find(k => k.toLowerCase() === normalizedName);
      if (key) {
        const values = headers[key];
        return Array.isArray(values) ? values[0] : values;
      }
      return null;
    }
  }

  addNetworkLog(logEntry) {
    this.networkLogs.push(logEntry);
    
    // Keep only the most recent entries
    if (this.networkLogs.length > this.maxLogEntries) {
      this.networkLogs = this.networkLogs.slice(-this.maxLogEntries);
    }
  }

  getNetworkLogs() {
    return this.networkLogs;
  }

  clearNetworkLogs() {
    this.networkLogs = [];
    return true;
  }

  getResponseCache(requestId) {
    return this.responseCache.get(requestId);
  }

  clearResponseCache() {
    this.responseCache.clear();
  }

  setMaxLogEntries(maxEntries) {
    this.maxLogEntries = maxEntries;
    
    // Trim existing logs if necessary
    if (this.networkLogs.length > maxEntries) {
      this.networkLogs = this.networkLogs.slice(-maxEntries);
    }
  }

  getStatistics() {
    const stats = {
      totalRequests: 0,
      totalResponses: 0,
      totalModifications: 0,
      totalErrors: 0,
      averageResponseTime: 0,
      topDomains: {}
    };

    for (const log of this.networkLogs) {
      switch (log.type) {
        case 'request':
          stats.totalRequests++;
          break;
        case 'response':
          stats.totalResponses++;
          break;
        case 'modification':
          stats.totalModifications++;
          break;
        case 'error':
          stats.totalErrors++;
          break;
      }

      // Track top domains
      try {
        const url = new URL(log.url);
        const domain = url.hostname;
        stats.topDomains[domain] = (stats.topDomains[domain] || 0) + 1;
      } catch (e) {
        // Invalid URL, skip
      }
    }

    // Sort top domains
    stats.topDomains = Object.entries(stats.topDomains)
      .sort(([,a], [,b]) => b - a)
      .slice(0, 10)
      .reduce((obj, [domain, count]) => {
        obj[domain] = count;
        return obj;
      }, {});

    return stats;
  }
}

module.exports = { NetworkInterceptor };