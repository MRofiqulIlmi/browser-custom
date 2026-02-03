// Content injector for modified responses
export class ContentInjector {
  constructor() {
    this.modifiedResponses = new Map();
    this.interceptionMethods = new Map();
    this.init();
  }

  init() {
    this.setupInterceptionMethods();
    this.createResponseInterception();
  }

  setupInterceptionMethods() {
    // Method 1: Override response text for XHR
    this.interceptionMethods.set('xhr', (response) => {
      const { requestId, body } = response;
      
      // Find XHR request and override response
      const request = this.findRequestById(requestId);
      if (request && request.xhr) {
        Object.defineProperty(request.xhr, 'responseText', {
          value: body,
          writable: false
        });
        
        Object.defineProperty(request.xhr, 'response', {
          value: body,
          writable: false
        });
      }
    });

    // Method 2: Inject script to modify fetch response
    this.interceptionMethods.set('fetch', (response) => {
      this.injectScriptForFetch(response);
    });

    // Method 3: DOM replacement
    this.interceptionMethods.set('dom', (response) => {
      this.replaceDOMContent(response);
    });
  }

  createResponseInterception() {
    // Create a global interceptor that can modify responses
    const interceptorScript = document.createElement('script');
    interceptorScript.textContent = `
      (function() {
        const originalFetch = window.fetch;
        const originalText = Response.prototype.text;
        const originalJson = Response.prototype.json;
        
        // Response modification storage
        window.__browserCustomResponses = new Map();
        
        // Override Response.text()
        Response.prototype.text = function() {
          const url = this.url;
          const modified = window.__browserCustomResponses.get(url);
          
          if (modified) {
            return Promise.resolve(modified);
          }
          
          return originalText.call(this);
        };
        
        // Override Response.json()
        Response.prototype.json = function() {
          const url = this.url;
          const modified = window.__browserCustomResponses.get(url);
          
          if (modified) {
            try {
              return Promise.resolve(JSON.parse(modified));
            } catch (e) {
              return originalJson.call(this);
            }
          }
          
          return originalJson.call(this);
        };
        
        // Function to add modified response
        window.__addModifiedResponse = function(url, body) {
          window.__browserCustomResponses.set(url, body);
        };
      })();
    `;
    
    (document.head || document.documentElement).appendChild(interceptorScript);
  }

  injectModifiedResponse(request) {
    const { requestId, body, headers } = request;
    
    // Store the modified response
    this.modifiedResponses.set(requestId, {
      body,
      headers,
      timestamp: Date.now()
    });

    // Apply injection based on content type
    const contentType = this.getContentType(headers);
    
    switch (contentType) {
      case 'application/json':
        this.injectJSONResponse(request);
        break;
      case 'text/html':
        this.injectHTMLResponse(request);
        break;
      case 'text/javascript':
        this.injectJavaScriptResponse(request);
        break;
      case 'text/css':
        this.injectCSSResponse(request);
        break;
      default:
        this.injectTextResponse(request);
    }

    // Log the injection
    console.log('BrowserCustom: Injected modified response for', requestId);
  }

  injectJSONResponse(request) {
    const { body, requestId } = request;
    
    try {
      const jsonData = JSON.parse(body);
      this.injectScript(`
        window.__addModifiedResponse('${request.url}', ${JSON.stringify(body)});
        window.BrowserCustom.log('JSON response injected for ${request.url}', ${JSON.stringify(jsonData)});
      `);
    } catch (error) {
      console.error('Failed to inject JSON response:', error);
    }
  }

  injectHTMLResponse(request) {
    const { body, requestId } = request;
    
    // For HTML, we might want to replace the entire document
    if (document.readyState === 'loading') {
      // Document is still loading, replace it
      document.open();
      document.write(body);
      document.close();
    } else {
      // Document already loaded, inject as needed
      this.injectScript(`
        window.BrowserCustom.log('HTML response injected for ${request.url}', '${body.substring(0, 100)}...');
      `);
    }
  }

  injectJavaScriptResponse(request) {
    const { body, requestId } = request;
    
    // Execute the modified JavaScript
    this.injectScript(`
      try {
        ${body}
        window.BrowserCustom.log('JavaScript response executed for ${request.url}');
      } catch (error) {
        console.error('BrowserCustom: Failed to execute injected JavaScript:', error);
      }
    `);
  }

  injectCSSResponse(request) {
    const { body, requestId } = request;
    
    // Inject modified CSS
    const styleElement = document.createElement('style');
    styleElement.textContent = body;
    styleElement.setAttribute('data-browserrule', requestId);
    (document.head || document.documentElement).appendChild(styleElement);
  }

  injectTextResponse(request) {
    const { body, requestId } = request;
    
    this.injectScript(`
      window.__addModifiedResponse('${request.url}', ${JSON.stringify(body)});
      window.BrowserCustom.log('Text response injected for ${request.url}', ${JSON.stringify(body)});
    `);
  }

  injectScript(code) {
    const script = document.createElement('script');
    script.textContent = code;
    script.setAttribute('data-browserrule', 'injection');
    (document.head || document.documentElement).appendChild(script);
    script.remove();
  }

  replaceDOMContent(response) {
    const { body } = response;
    
    if (document.body && document.body.innerHTML) {
      // Replace entire body content
      document.body.innerHTML = body;
    }
  }

  injectScriptForFetch(response) {
    const { requestId, body } = response;
    
    this.injectScript(`
      // Override fetch for this specific request
      const originalFetch = window.fetch;
      window.fetch = function(input, init) {
        const url = typeof input === 'string' ? input : input.url;
        
        if (url === '${response.url}') {
          return Promise.resolve(new Response('${body.replace(/'/g, "\\'")}', {
            status: 200,
            statusText: 'OK',
            headers: { 'Content-Type': 'application/json' }
          }));
        }
        
        return originalFetch.call(this, input, init);
      };
    `);
  }

  findRequestById(requestId) {
    // This would need to be implemented to track active XHR requests
    return null;
  }

  getContentType(headers) {
    if (!headers) return 'text/plain';
    
    const contentTypeHeader = headers.find(header => 
      header.name.toLowerCase() === 'content-type'
    );
    
    if (!contentTypeHeader) return 'text/plain';
    
    const contentType = contentTypeHeader.value.toLowerCase();
    
    if (contentType.includes('application/json')) return 'application/json';
    if (contentType.includes('text/html')) return 'text/html';
    if (contentType.includes('text/javascript')) return 'text/javascript';
    if (contentType.includes('text/css')) return 'text/css';
    
    return contentType.split(';')[0];
  }
}