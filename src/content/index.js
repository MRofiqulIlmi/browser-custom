// Content script for injecting modified responses and DOM manipulation
import { ContentInjector } from './injector.js';

class ContentScript {
  constructor() {
    this.injector = new ContentInjector();
    this.originalFetch = window.fetch;
    this.originalXHR = window.XMLHttpRequest;
    this.interceptedRequests = new Map();
    this.init();
  }

  init() {
    // Intercept fetch API
    this.interceptFetch();
    
    // Intercept XMLHttpRequest
    this.interceptXHR();
    
    // Listen for messages from background script
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
      this.handleBackgroundMessage(request, sendResponse);
      return true; // Keep message channel open
    });

    // Inject utility functions into the page
    this.injectUtilities();

    console.log('BrowserCustom content script initialized');
  }

  interceptFetch() {
    const self = this;
    
    window.fetch = function(input, init = {}) {
      const requestId = this.generateRequestId();
      const url = typeof input === 'string' ? input : input.url;
      
      // Store original request
      self.interceptedRequests.set(requestId, {
        url,
        method: init.method || 'GET',
        headers: init.headers || {},
        body: init.body,
        timestamp: Date.now()
      });

      // Execute original fetch
      return self.originalFetch.call(this, input, init)
        .then(response => {
          // Clone response to read body
          const clonedResponse = response.clone();
          
          // Store response info for potential modification
          self.interceptedRequests.set(requestId + '_response', {
            status: response.status,
            headers: response.headers,
            url: response.url
          });

          return response;
        })
        .catch(error => {
          self.interceptedRequests.delete(requestId);
          throw error;
        });
    }.bind(this);
  }

  interceptXHR() {
    const self = this;
    const OriginalXHR = this.originalXHR;

    window.XMLHttpRequest = function() {
      const xhr = new OriginalXHR();
      const originalOpen = xhr.open;
      const originalSend = xhr.send;
      let requestId = null;

      xhr.open = function(method, url, async = true, user, password) {
        requestId = self.generateRequestId();
        
        self.interceptedRequests.set(requestId, {
          url,
          method: method.toUpperCase(),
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
            self.interceptedRequests.set(requestId + '_response', {
              status: xhr.status,
              statusText: xhr.statusText,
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

      default:
        console.warn('Unknown message from background:', request.action);
    }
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
        }
      };
    `;
    
    (document.head || document.documentElement).appendChild(script);
    script.remove();
  }

  generateRequestId() {
    return 'req_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
  }
}

// Initialize content script
new ContentScript();