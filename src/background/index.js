// Background service worker for response interception and JavaScript source modification
import { RuleManager } from './rules.js';
import { ResponseInterceptor } from './interceptor.js';
import { JavaScriptInterceptor } from './js-interceptor.js';

class BackgroundService {
  constructor() {
    this.ruleManager = new RuleManager();
    this.interceptor = new ResponseInterceptor(this.ruleManager);
    this.jsInterceptor = new JavaScriptInterceptor();
    this.jsModifications = new Map(); // Store JS source modifications
    this.functionReplacements = new Map(); // Store function replacements
    this.init();
  }

  async init() {
    await this.ruleManager.loadRules();
    this.setupWebRequestListeners();
    this.setupMessageListeners();
    console.log('BrowserCustom background service initialized');
  }

  setupWebRequestListeners() {
    // Intercept response headers
    chrome.webRequest.onHeadersReceived.addListener(
      (details) => this.interceptor.handleHeadersReceived(details),
      { urls: ['<all_urls>'] },
      ['blocking', 'responseHeaders']
    );

    // Intercept response body
    if (chrome.webRequest.onBeforeRequest) {
      chrome.webRequest.onBeforeRequest.addListener(
        (details) => this.interceptor.handleBeforeRequest(details),
        { urls: ['<all_urls>'] },
        ['blocking']
      );
    }

    // Intercept completed requests for response body modification
    chrome.webRequest.onCompleted.addListener(
      (details) => this.interceptor.handleRequestCompleted(details),
      { urls: ['<all_urls>'] }
    );

    // Special handling for JavaScript files
    chrome.webRequest.onBeforeRequest.addListener(
      (details) => this.handleJavaScriptRequest(details),
      {
        urls: ['<all_urls>'],
        types: ['script']
      },
      ['blocking']
    );
  }

  // Handle JavaScript file requests
  async handleJavaScriptRequest(details) {
    const { url, tabId } = details;
    
    // Check if we have modifications for this JavaScript URL
    if (this.jsModifications.has(url)) {
      console.log('[BackgroundService] Intercepting JavaScript:', url);
      
      try {
        // Fetch the original script
        const response = await fetch(url);
        let sourceCode = await response.text();
        
        // Apply modifications
        const modifications = this.jsModifications.get(url);
        for (const mod of modifications) {
          sourceCode = this.applySourceModification(sourceCode, mod);
        }
        
        // Store the modified source for content script injection
        this.jsInterceptor.storeModifiedScript(url, sourceCode);
        
        // Inject the modification instructions to the content script
        chrome.tabs.sendMessage(tabId, {
          action: 'modifySource',
          url: url,
          modification: { type: 'raw', code: sourceCode }
        });
        
        // We can't directly modify the response here in Manifest V3
        // The content script will handle the injection
        return {};
      } catch (error) {
        console.error('[BackgroundService] Failed to modify JavaScript:', url, error);
      }
    }
    
    return {};
  }

  applySourceModification(sourceCode, modification) {
    switch (modification.type) {
      case 'replace':
        return sourceCode.replace(
          new RegExp(modification.pattern, modification.flags || 'g'),
          modification.value
        );
        
      case 'replaceFunction':
        return this.replaceFunctionBody(sourceCode, modification.functionName, modification.newBody);
        
      case 'insert':
        const index = modification.position === 'start' ? 0 : 
                     modification.position === 'end' ? sourceCode.length :
                     sourceCode.indexOf(modification.marker);
        return sourceCode.slice(0, index) + modification.code + sourceCode.slice(index);
        
      case 'wrap':
        return modification.wrapper.replace('{{CODE}}', sourceCode);
        
      default:
        console.warn('[BackgroundService] Unknown modification type:', modification.type);
        return sourceCode;
    }
  }

  replaceFunctionBody(sourceCode, functionName, newBody) {
    // Match function declarations
    const patterns = [
      new RegExp(`(function\\s+${functionName}\\s*\\([^)]*\\)\\s*\\{)`),
      new RegExp(`(const\\s+${functionName}\\s*=\\s*(?:\\([^)]*\\)|[^=]+)\\s*=>\\s*\\{)`),
      new RegExp(`((?:async\\s+)?${functionName}\\s*\\([^)]*\\)\\s*\\{)`)
    ];
    
    let modified = sourceCode;
    for (const pattern of patterns) {
      modified = modified.replace(pattern, (match, header) => {
        return header + '\n' + newBody + '\n';
      });
    }
    
    return modified;
  }

  setupMessageListeners() {
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
      this.handleMessage(request, sender, sendResponse);
      return true; // Keep message channel open for async response
    });
  }

  async handleMessage(request, sender, sendResponse) {
    switch (request.action) {
      // Rule management
      case 'getRules':
        const rules = await this.ruleManager.getRules();
        sendResponse({ success: true, rules });
        break;

      case 'addRule':
        await this.ruleManager.addRule(request.rule);
        sendResponse({ success: true });
        break;

      case 'updateRule':
        await this.ruleManager.updateRule(request.id, request.rule);
        sendResponse({ success: true });
        break;

      case 'deleteRule':
        await this.ruleManager.deleteRule(request.id);
        sendResponse({ success: true });
        break;

      case 'toggleRule':
        await this.ruleManager.toggleRule(request.id);
        sendResponse({ success: true });
        break;

      case 'exportRules':
        const exportedRules = await this.ruleManager.exportRules();
        sendResponse({ success: true, rules: exportedRules });
        break;

      case 'importRules':
        await this.ruleManager.importRules(request.rules);
        sendResponse({ success: true });
        break;

      // JavaScript source modification APIs
      case 'addJSModification':
        this.handleAddJSModification(request, sendResponse);
        break;

      case 'removeJSModification':
        this.handleRemoveJSModification(request, sendResponse);
        break;

      case 'getJSModifications':
        const mods = Array.from(this.jsModifications.entries());
        sendResponse({ success: true, modifications: mods });
        break;

      case 'clearJSModifications':
        this.jsModifications.clear();
        sendResponse({ success: true });
        break;

      // Function replacement APIs
      case 'replaceFunction':
        this.handleReplaceFunction(request, sender, sendResponse);
        break;

      case 'monkeyPatch':
        this.handleMonkeyPatch(request, sender, sendResponse);
        break;

      case 'interceptFunction':
        this.handleInterceptFunction(request, sender, sendResponse);
        break;

      case 'injectCode':
        this.handleInjectCode(request, sender, sendResponse);
        break;

      case 'listFunctions':
        this.handleListFunctions(sender, sendResponse);
        break;

      case 'getFunctionReplacements':
        const replacements = Array.from(this.functionReplacements.entries());
        sendResponse({ success: true, replacements });
        break;

      case 'getStatusCodeRules':
        this.handleGetStatusCodeRules(sendResponse);
        break;

      default:
        console.warn('Unknown action:', request.action);
        sendResponse({ success: false, error: 'Unknown action' });
    }
  }

  // Handle adding JavaScript source modification
  handleAddJSModification(request, sendResponse) {
    try {
      const { url, modification } = request;
      
      if (!this.jsModifications.has(url)) {
        this.jsModifications.set(url, []);
      }
      
      this.jsModifications.get(url).push(modification);
      
      console.log('[BackgroundService] JS modification added for:', url);
      sendResponse({ success: true, message: `Modification added for ${url}` });
    } catch (error) {
      console.error('[BackgroundService] Failed to add JS modification:', error);
      sendResponse({ success: false, error: error.message });
    }
  }

  // Handle removing JavaScript source modification
  handleRemoveJSModification(request, sendResponse) {
    try {
      const { url, index } = request;
      
      if (this.jsModifications.has(url)) {
        const mods = this.jsModifications.get(url);
        if (index !== undefined && index >= 0 && index < mods.length) {
          mods.splice(index, 1);
          if (mods.length === 0) {
            this.jsModifications.delete(url);
          }
        } else {
          this.jsModifications.delete(url);
        }
      }
      
      sendResponse({ success: true });
    } catch (error) {
      console.error('[BackgroundService] Failed to remove JS modification:', error);
      sendResponse({ success: false, error: error.message });
    }
  }

  // Handle function replacement
  async handleReplaceFunction(request, sender, sendResponse) {
    try {
      const { target, implementation } = request;
      const tabId = sender.tab?.id;
      
      if (!tabId) {
        // Store for future page loads
        this.functionReplacements.set(target, implementation);
        sendResponse({ success: true, message: `Function ${target} queued for replacement` });
        return;
      }
      
      // Send to content script
      chrome.tabs.sendMessage(tabId, {
        action: 'replaceFunction',
        target: target,
        implementation: implementation
      }, (response) => {
        if (chrome.runtime.lastError) {
          sendResponse({ success: false, error: chrome.runtime.lastError.message });
        } else {
          sendResponse(response);
        }
      });
    } catch (error) {
      console.error('[BackgroundService] Failed to replace function:', error);
      sendResponse({ success: false, error: error.message });
    }
  }

  // Handle monkey patching
  async handleMonkeyPatch(request, sender, sendResponse) {
    try {
      const { target, wrapper } = request;
      const tabId = sender.tab?.id;
      
      if (!tabId) {
        sendResponse({ success: false, error: 'No active tab' });
        return;
      }
      
      chrome.tabs.sendMessage(tabId, {
        action: 'monkeyPatch',
        target: target,
        wrapper: wrapper
      }, (response) => {
        if (chrome.runtime.lastError) {
          sendResponse({ success: false, error: chrome.runtime.lastError.message });
        } else {
          sendResponse(response);
        }
      });
    } catch (error) {
      console.error('[BackgroundService] Failed to monkey patch:', error);
      sendResponse({ success: false, error: error.message });
    }
  }

  // Handle function interception
  async handleInterceptFunction(request, sender, sendResponse) {
    try {
      const { target, before, after } = request;
      const tabId = sender.tab?.id;
      
      if (!tabId) {
        sendResponse({ success: false, error: 'No active tab' });
        return;
      }
      
      chrome.tabs.sendMessage(tabId, {
        action: 'interceptFunction',
        target: target,
        before: before,
        after: after
      }, (response) => {
        if (chrome.runtime.lastError) {
          sendResponse({ success: false, error: chrome.runtime.lastError.message });
        } else {
          sendResponse(response);
        }
      });
    } catch (error) {
      console.error('[BackgroundService] Failed to intercept function:', error);
      sendResponse({ success: false, error: error.message });
    }
  }

  // Handle code injection
  async handleInjectCode(request, sender, sendResponse) {
    try {
      const { code, position } = request;
      const tabId = sender.tab?.id;
      
      if (!tabId) {
        sendResponse({ success: false, error: 'No active tab' });
        return;
      }
      
      chrome.tabs.sendMessage(tabId, {
        action: 'injectCode',
        code: code,
        position: position
      }, (response) => {
        if (chrome.runtime.lastError) {
          sendResponse({ success: false, error: chrome.runtime.lastError.message });
        } else {
          sendResponse(response);
        }
      });
    } catch (error) {
      console.error('[BackgroundService] Failed to inject code:', error);
      sendResponse({ success: false, error: error.message });
    }
  }

  async handleGetStatusCodeRules(sendResponse) {
    try {
      const rules = await this.ruleManager.getRules();
      const statusCodeRules = rules
        .filter(rule => rule.enabled && rule.statusCode)
        .map(rule => ({
          url: rule.url,
          method: rule.method,
          statusCode: rule.statusCode
        }));
      sendResponse({ success: true, rules: statusCodeRules });
    } catch (error) {
      sendResponse({ success: false, error: error.message });
    }
  }

  // Handle listing functions
  async handleListFunctions(sender, sendResponse) {
    try {
      const tabId = sender.tab?.id;
      
      if (!tabId) {
        sendResponse({ success: false, error: 'No active tab' });
        return;
      }
      
      chrome.tabs.sendMessage(tabId, {
        action: 'listFunctions'
      }, (response) => {
        if (chrome.runtime.lastError) {
          sendResponse({ success: false, error: chrome.runtime.lastError.message });
        } else {
          sendResponse(response);
        }
      });
    } catch (error) {
      console.error('[BackgroundService] Failed to list functions:', error);
      sendResponse({ success: false, error: error.message });
    }
  }
}

// Initialize the background service
new BackgroundService();
