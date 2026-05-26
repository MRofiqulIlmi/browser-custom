// Content script for injecting modified responses and DOM manipulation
import { ContentInjector } from './injector.js';
import { JavaScriptSourceInjector, FunctionSourceModifier } from './js-source-injector.js';

class ContentScript {
  constructor() {
    this.injector = new ContentInjector();
    this.jsInjector = new JavaScriptSourceInjector();
    this.functionModifier = new FunctionSourceModifier();
    this.originalFetch = window.fetch;
    this.originalXHR = window.XMLHttpRequest;
    this.interceptedRequests = new Map();
    this.statusCodeRules = [];
    this.init();
  }

  init() {
    // Load status code rules from background
    this.loadStatusCodeRules();

    // Intercept fetch API
    this.interceptFetch();

    // Intercept XMLHttpRequest
    this.interceptXHR();

    // Intercept JavaScript source loading
    this.interceptJavaScriptSources();

    // Listen for messages from background script
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
      this.handleBackgroundMessage(request, sendResponse);
      return true; // Keep message channel open
    });

    // Inject utility functions into the page
    this.injectUtilities();

    console.log('BrowserCustom content script initialized');
  }

  async loadStatusCodeRules() {
    try {
      const response = await chrome.runtime.sendMessage({ action: 'getStatusCodeRules' });
      if (response?.success) {
        this.statusCodeRules = response.rules;
        console.log('[BrowserCustom] Loaded status code rules:', this.statusCodeRules.length);
      }
    } catch (error) {
      console.error('[BrowserCustom] Failed to load status code rules:', error);
    }
  }

  matchesUrlPattern(pattern, url) {
    if (pattern === '<all_urls>') return true;
    const regex = new RegExp(
      '^' + pattern.replace(/\*/g, '.*').replace(/\?/g, '.') + '$'
    );
    return regex.test(url);
  }

  getOverrideStatusCode(url, method) {
    for (const rule of this.statusCodeRules) {
      if (rule.method && rule.method !== '*' && rule.method !== method) continue;
      if (this.matchesUrlPattern(rule.url, url)) {
        return rule.statusCode;
      }
    }
    return null;
  }

  interceptFetch() {
    const self = this;

    window.fetch = function(input, init = {}) {
      const requestId = self.generateRequestId();
      const url = typeof input === 'string' ? input : input.url;
      const method = (init.method || 'GET').toUpperCase();

      self.interceptedRequests.set(requestId, {
        url,
        method,
        headers: init.headers || {},
        body: init.body,
        timestamp: Date.now()
      });

      return self.originalFetch.call(window, input, init)
        .then(response => {
          const overrideStatus = self.getOverrideStatusCode(url, method);

          self.interceptedRequests.set(requestId + '_response', {
            status: overrideStatus || response.status,
            headers: response.headers,
            url: response.url
          });

          if (overrideStatus) {
            console.log(`[BrowserCustom] Overriding status ${response.status} → ${overrideStatus} for ${url}`);
            const statusText = self.getStatusText(overrideStatus);
            return new Response(response.body, {
              status: overrideStatus,
              statusText: statusText,
              headers: response.headers
            });
          }

          return response;
        })
        .catch(error => {
          self.interceptedRequests.delete(requestId);
          throw error;
        });
    };
  }

  interceptXHR() {
    const self = this;
    const OriginalXHR = this.originalXHR;

    window.XMLHttpRequest = function() {
      const xhr = new OriginalXHR();
      const originalOpen = xhr.open;
      const originalSend = xhr.send;
      let requestId = null;
      let reqUrl = null;
      let reqMethod = null;

      xhr.open = function(method, url, async = true, user, password) {
        requestId = self.generateRequestId();
        reqUrl = url;
        reqMethod = method.toUpperCase();

        self.interceptedRequests.set(requestId, {
          url,
          method: reqMethod,
          headers: {},
          timestamp: Date.now()
        });

        return originalOpen.call(this, method, url, async, user, password);
      };

      xhr.send = function(body) {
        if (requestId && self.interceptedRequests.has(requestId)) {
          const request = self.interceptedRequests.get(requestId);
          request.body = body;
        }

        const originalOnReadyStateChange = xhr.onreadystatechange;

        xhr.onreadystatechange = function() {
          if (xhr.readyState === 4 && requestId) {
            const overrideStatus = self.getOverrideStatusCode(reqUrl, reqMethod);
            const finalStatus = overrideStatus || xhr.status;
            const finalStatusText = overrideStatus ? self.getStatusText(overrideStatus) : xhr.statusText;

            if (overrideStatus) {
              console.log(`[BrowserCustom] Overriding XHR status ${xhr.status} → ${overrideStatus} for ${reqUrl}`);
              Object.defineProperty(this, 'status', { get: () => finalStatus });
              Object.defineProperty(this, 'statusText', { get: () => finalStatusText });
            }

            self.interceptedRequests.set(requestId + '_response', {
              status: finalStatus,
              statusText: finalStatusText,
              responseText: xhr.responseText,
              responseXML: xhr.responseXML,
              headers: xhr.getAllResponseHeaders()
            });
          }

          if (originalOnReadyStateChange) {
            originalOnReadyStateChange.call(this);
          }
        };

        return originalSend.call(this, body);
      };

      return xhr;
    };
  }

  // Intercept JavaScript sources loaded via script tags
  interceptJavaScriptSources() {
    const self = this;
    
    // Override createElement to intercept script tags
    const originalCreateElement = document.createElement;
    document.createElement = function(tagName) {
      const element = originalCreateElement.call(document, tagName);
      
      if (tagName.toLowerCase() === 'script') {
        // Track when src is set
        const originalSrcSetter = Object.getOwnPropertyDescriptor(HTMLScriptElement.prototype, 'src')?.set;
        
        Object.defineProperty(element, 'src', {
          set: function(value) {
            // Check if we have modifications for this URL
            if (self.jsInjector.sourceModifications.has(value)) {
              console.log('[ContentScript] Intercepting script source:', value);
              
              // Don't set src, we'll inject inline instead
              self.handleModifiedScript(value, element);
              return;
            }
            
            if (originalSrcSetter) {
              originalSrcSetter.call(this, value);
            }
          },
          get: function() {
            return this.getAttribute('src');
          }
        });
      }
      
      return element;
    };
    
    // Also intercept appendChild and insertBefore for script elements
    this.interceptDOMInsertion();
  }

  // Handle script with modified source
  async handleModifiedScript(url, scriptElement) {
    try {
      const response = await fetch(url);
      let sourceCode = await response.text();
      
      // Apply all modifications
      const modifications = this.jsInjector.sourceModifications.get(url);
      for (const mod of modifications) {
        sourceCode = this.jsInjector.applySourceModification(sourceCode, mod);
      }
      
      // Set the modified code as inline script
      scriptElement.textContent = sourceCode;
      
      console.log('[ContentScript] Script modified and injected:', url);
    } catch (error) {
      console.error('[ContentScript] Failed to modify script:', url, error);
      // Fall back to original
      scriptElement.src = url;
    }
  }

  // Intercept DOM insertion of script elements
  interceptDOMInsertion() {
    const self = this;
    const originalAppendChild = Element.prototype.appendChild;
    const originalInsertBefore = Element.prototype.insertBefore;

    Element.prototype.appendChild = function(node) {
      if (node.tagName === 'SCRIPT' && node.src && self.jsInjector.sourceModifications.has(node.src)) {
        // Handle modified script
        self.handleModifiedScript(node.src, node);
      }
      return originalAppendChild.call(this, node);
    };

    Element.prototype.insertBefore = function(newNode, referenceNode) {
      if (newNode.tagName === 'SCRIPT' && newNode.src && self.jsInjector.sourceModifications.has(newNode.src)) {
        self.handleModifiedScript(newNode.src, newNode);
      }
      return originalInsertBefore.call(this, newNode, referenceNode);
    };
  }

  handleBackgroundMessage(request, sendResponse) {
    switch (request.action) {
      case 'injectResponse':
        this.injector.injectModifiedResponse(request);
        sendResponse({ success: true });
        break;

      case 'getInterceptedRequests':
        const requests = Array.from(this.interceptedRequests.entries());
        sendResponse({ requests });
        break;

      case 'clearInterceptedRequests':
        this.interceptedRequests.clear();
        sendResponse({ success: true });
        break;

      // New JavaScript source injection actions
      case 'replaceFunction':
        this.handleReplaceFunction(request, sendResponse);
        break;

      case 'monkeyPatch':
        this.handleMonkeyPatch(request, sendResponse);
        break;

      case 'interceptFunction':
        this.handleInterceptFunction(request, sendResponse);
        break;

      case 'modifySource':
        this.handleModifySource(request, sendResponse);
        break;

      case 'injectCode':
        this.handleInjectCode(request, sendResponse);
        break;

      case 'listFunctions':
        this.handleListFunctions(sendResponse);
        break;

      case 'getInterceptedScripts':
        const scripts = this.jsInjector.getInterceptedScripts();
        sendResponse({ scripts });
        break;

      case 'getFunctionReplacements':
        const replacements = this.jsInjector.getFunctionReplacements();
        sendResponse({ replacements });
        break;

      case 'refreshStatusCodeRules':
        this.loadStatusCodeRules().then(() => {
          sendResponse({ success: true });
        });
        break;

      default:
        console.warn('Unknown message from background:', request.action);
    }
  }

  // Handle function replacement
  handleReplaceFunction(request, sendResponse) {
    try {
      const { target, implementation } = request;
      
      // Execute in page context
      this.executeInPage(`
        (function() {
          const newFunc = ${implementation};
          return window.BrowserCustomJS.replaceFunction('${target}', newFunc);
        })();
      `);
      
      sendResponse({ success: true, message: `Function ${target} replaced` });
    } catch (error) {
      console.error('[ContentScript] Failed to replace function:', error);
      sendResponse({ success: false, error: error.message });
    }
  }

  // Handle monkey patching
  handleMonkeyPatch(request, sendResponse) {
    try {
      const { target, wrapper } = request;
      
      this.executeInPage(`
        (function() {
          const wrapper = ${wrapper};
          return window.BrowserCustomJS.monkeyPatch('${target}', wrapper);
        })();
      `);
      
      sendResponse({ success: true, message: `Function ${target} monkey patched` });
    } catch (error) {
      console.error('[ContentScript] Failed to monkey patch:', error);
      sendResponse({ success: false, error: error.message });
    }
  }

  // Handle function interception with before/after hooks
  handleInterceptFunction(request, sendResponse) {
    try {
      const { target, before, after } = request;
      
      this.executeInPage(`
        (function() {
          const before = ${before || 'null'};
          const after = ${after || 'null'};
          return window.BrowserCustomJS.intercept('${target}', before, after);
        })();
      `);
      
      sendResponse({ success: true, message: `Function ${target} intercepted` });
    } catch (error) {
      console.error('[ContentScript] Failed to intercept function:', error);
      sendResponse({ success: false, error: error.message });
    }
  }

  // Handle source modification
  handleModifySource(request, sendResponse) {
    try {
      const { url, modification } = request;
      this.jsInjector.addSourceModification(url, modification);
      sendResponse({ success: true, message: `Source modification added for ${url}` });
    } catch (error) {
      console.error('[ContentScript] Failed to modify source:', error);
      sendResponse({ success: false, error: error.message });
    }
  }

  // Handle code injection
  handleInjectCode(request, sendResponse) {
    try {
      const { code, position = 'head' } = request;
      
      const script = document.createElement('script');
      script.textContent = code;
      
      if (position === 'head') {
        (document.head || document.documentElement).appendChild(script);
      } else if (position === 'body') {
        document.body.appendChild(script);
      }
      
      script.remove();
      
      sendResponse({ success: true, message: 'Code injected successfully' });
    } catch (error) {
      console.error('[ContentScript] Failed to inject code:', error);
      sendResponse({ success: false, error: error.message });
    }
  }

  // List all available functions
  handleListFunctions(sendResponse) {
    try {
      // Execute in page context and get results
      const script = document.createElement('script');
      script.textContent = `
        (function() {
          const functions = window.BrowserCustomJS.listFunctions();
          window.__browserCustomFunctionList = functions;
        })();
      `;
      
      (document.head || document.documentElement).appendChild(script);
      script.remove();
      
      // Get the results
      const functions = window.__browserCustomFunctionList || [];
      delete window.__browserCustomFunctionList;
      
      sendResponse({ success: true, functions });
    } catch (error) {
      console.error('[ContentScript] Failed to list functions:', error);
      sendResponse({ success: false, error: error.message });
    }
  }

  // Execute code in page context
  executeInPage(code) {
    const script = document.createElement('script');
    script.textContent = code;
    (document.head || document.documentElement).appendChild(script);
    script.remove();
  }

  injectUtilities() {
    const script = document.createElement('script');
    script.textContent = `
      window.BrowserCustom = {
        // Utility functions for the page
        log: function(message, data) {
          console.log('[BrowserCustom]', message, data);
        },
        
        getModifiedResponses: function() {
          return window.__browserCustomModifiedResponses || [];
        },
        
        addModifiedResponse: function(response) {
          if (!window.__browserCustomModifiedResponses) {
            window.__browserCustomModifiedResponses = [];
          }
          window.__browserCustomModifiedResponses.push(response);
        },

        // JavaScript source injection utilities
        JS: null // Will be set by js-source-injector.js
      };
    `;
    
    (document.head || document.documentElement).appendChild(script);
    script.remove();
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

  generateRequestId() {
    return 'req_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
  }
}

// Initialize content script
new ContentScript();
