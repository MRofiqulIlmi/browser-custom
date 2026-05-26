// Response interception and modification logic
import { JSONPath } from 'jsonpath-plus';

export class ResponseInterceptor {
  constructor(ruleManager) {
    this.ruleManager = ruleManager;
    this.requestBodies = new Map();
  }

  async handleHeadersReceived(details) {
    const { url, method, responseHeaders, requestId } = details;

    // Get matching rules
    const contentType = this.getHeaderValue(responseHeaders, 'content-type');
    const matchingRules = await this.getMatchingRules(url, method, contentType);

    if (matchingRules.length === 0) {
      return { responseHeaders };
    }

    let modifiedHeaders = [...responseHeaders];

    // Apply header modifications
    for (const rule of matchingRules) {
      if (rule.headers) {
        modifiedHeaders = this.applyHeaderModifications(modifiedHeaders, rule.headers);
      }
    }

    // Check for status code override
    let statusLine;
    for (const rule of matchingRules) {
      if (rule.statusCode) {
        statusLine = `HTTP/1.1 ${rule.statusCode} ${this.getStatusText(rule.statusCode)}`;
        console.log(`[ResponseInterceptor] Overriding status → ${rule.statusCode} for ${url}`);
        break;
      }
    }

    // Set up body interception if needed
    const needsBodyModification = matchingRules.some(rule =>
      rule.modifications && rule.modifications.length > 0
    );

    if (needsBodyModification) {
      // Store request info for body modification
      this.storeRequestInfo(requestId, url, method, matchingRules);
    }

    const result = { responseHeaders: modifiedHeaders };
    if (statusLine) {
      result.statusLine = statusLine;
    }
    return result;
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

  async handleBeforeRequest(details) {
    // This is primarily for capturing request bodies if needed
    const { requestBody, requestId } = details;
    
    if (requestBody) {
      this.requestBodies.set(requestId + '_request', requestBody);
    }

    return {};
  }

  async handleRequestCompleted(details) {
    const { url, method, responseHeaders, requestId } = details;
    
    // Check if we have stored request info for body modification
    const requestInfo = this.requestBodies.get(requestId);
    if (!requestInfo) return;

    try {
      // Get response body using debugger API or fetch
      const responseBody = await this.getResponseBody(details.tabId, requestId);
      if (!responseBody) return;

      // Apply modifications
      const modifiedBody = await this.applyBodyModifications(responseBody, requestInfo.rules);
      
      if (modifiedBody && modifiedBody !== responseBody) {
        // Inject modified content to the page
        this.injectModifiedContent(details.tabId, requestId, modifiedBody, responseHeaders);
      }
    } catch (error) {
      console.error('Error modifying response body:', error);
    } finally {
      // Clean up
      this.requestBodies.delete(requestId);
    }
  }

  storeRequestInfo(requestId, url, method, rules) {
    this.requestBodies.set(requestId, {
      url,
      method,
      rules,
      timestamp: Date.now()
    });
  }

  applyHeaderModifications(headers, modifications) {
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
          JSONPath({ path: modification.path, json: jsonData, callback: (data) => {
            // This is a simplified approach - in practice, you'd want more sophisticated JSONPath replacement
            console.log('JSONPath match:', data);
          }});
          
          // For now, implement simple replacement
          const result = JSONPath({ path: modification.path, json: jsonData });
          if (result.length > 0) {
            // Simple implementation - replace first match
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
            current[finalField] = modification.value;
          }
          
          return JSON.stringify(jsonData, null, 2);
        } catch (error) {
          console.error('JSONPath modification failed:', error);
          return body;
        }

      case 'javascript':
        try {
          const func = new Function('body', modification.script);
          return func(body);
        } catch (error) {
          console.error('JavaScript modification failed:', error);
          return body;
        }

      default:
        console.warn('Unknown modification type:', modification.type);
        return body;
    }
  }

  async getResponseBody(tabId, requestId) {
    // In Manifest V3, we need to use the debugger API or other methods
    // For now, we'll use a simplified approach
    
    try {
      // Attach debugger if not already attached
      await chrome.debugger.attach({ tabId }, '1.3');
      
      // Enable network domain
      await chrome.debugger.sendCommand({ tabId }, 'Network.enable');
      
      // Try to get response body
      const result = await chrome.debugger.sendCommand({ tabId }, 'Network.getResponseBody', {
        requestId: requestId
      });
      
      await chrome.debugger.detach({ tabId });
      return result.body;
    } catch (error) {
      console.error('Failed to get response body:', error);
      return null;
    }
  }

  injectModifiedContent(tabId, requestId, modifiedBody, originalHeaders) {
    // Send modified content to content script
    chrome.tabs.sendMessage(tabId, {
      action: 'injectResponse',
      requestId,
      body: modifiedBody,
      headers: originalHeaders
    });
  }

  getHeaderValue(headers, name) {
    const header = headers.find(h => h.name.toLowerCase() === name.toLowerCase());
    return header ? header.value : null;
  }

  async getMatchingRules(url, method, contentType) {
    if (!this.ruleManager) return [];
    return this.ruleManager.getMatchingRules(url, method, contentType);
  }
}