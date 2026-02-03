// JavaScript Source Injector - Intercept and modify JS source code everywhere
export class JavaScriptSourceInjector {
  constructor() {
    this.functionReplacements = new Map();
    this.sourceModifications = new Map();
    this.interceptedScripts = new Map();
    this.proxiedObjects = new WeakMap();
    this.init();
  }

  init() {
    this.interceptScriptLoading();
    this.interceptDynamicImports();
    this.setupGlobalProxies();
    this.injectFunctionOverrideAPI();
  }

  // Intercept script tag loading to modify source before execution
  interceptScriptLoading() {
    const self = this;
    const originalAppendChild = Element.prototype.appendChild;
    const originalInsertBefore = Element.prototype.insertBefore;

    Element.prototype.appendChild = function(node) {
      if (node.tagName === 'SCRIPT' && node.src) {
        return self.handleScriptInjection(node, () => originalAppendChild.call(this, node));
      }
      return originalAppendChild.call(this, node);
    };

    Element.prototype.insertBefore = function(newNode, referenceNode) {
      if (newNode.tagName === 'SCRIPT' && newNode.src) {
        return self.handleScriptInjection(newNode, () => originalInsertBefore.call(this, newNode, referenceNode));
      }
      return originalInsertBefore.call(this, newNode, referenceNode);
    };
  }

  // Handle script injection with optional source modification
  async handleScriptInjection(scriptNode, appendCallback) {
    const src = scriptNode.src;
    
    // Check if we have modifications for this script URL
    if (this.sourceModifications.has(src)) {
      try {
        // Fetch the original script
        const response = await fetch(src);
        let sourceCode = await response.text();
        
        // Apply source modifications
        const modifications = this.sourceModifications.get(src);
        for (const mod of modifications) {
          sourceCode = this.applySourceModification(sourceCode, mod);
        }
        
        // Create inline script with modified source
        const modifiedScript = document.createElement('script');
        modifiedScript.textContent = sourceCode;
        
        // Copy attributes
        for (const attr of scriptNode.attributes) {
          if (attr.name !== 'src') {
            modifiedScript.setAttribute(attr.name, attr.value);
          }
        }
        
        // Store reference
        this.interceptedScripts.set(src, {
          originalSrc: src,
          modifiedSource: sourceCode,
          timestamp: Date.now()
        });
        
        // Execute the modified script
        return appendCallback.call(this, modifiedScript);
      } catch (error) {
        console.error('[JavaScriptSourceInjector] Failed to modify script:', src, error);
        // Fall back to original script
        return appendCallback.call(this, scriptNode);
      }
    }
    
    return appendCallback.call(this, scriptNode);
  }

  // Intercept dynamic imports (import())
  interceptDynamicImports() {
    const self = this;
    const originalImport = window.import;
    
    if (originalImport) {
      window.import = function(specifier) {
        // Check if we have modifications for this module
        if (self.sourceModifications.has(specifier)) {
          return self.handleDynamicImport(specifier);
        }
        return originalImport.call(this, specifier);
      };
    }
  }

  // Handle dynamic import with source modification
  async handleDynamicImport(specifier) {
    try {
      const response = await fetch(specifier);
      let sourceCode = await response.text();
      
      // Apply modifications
      const modifications = this.sourceModifications.get(specifier);
      for (const mod of modifications) {
        sourceCode = this.applySourceModification(sourceCode, mod);
      }
      
      // Create blob URL with modified code
      const blob = new Blob([sourceCode], { type: 'application/javascript' });
      const blobUrl = URL.createObjectURL(blob);
      
      // Import the modified module
      const module = await import(blobUrl);
      
      // Clean up
      URL.revokeObjectURL(blobUrl);
      
      return module;
    } catch (error) {
      console.error('[JavaScriptSourceInjector] Dynamic import failed:', error);
      throw error;
    }
  }

  // Setup global proxies to intercept function calls and object methods
  setupGlobalProxies() {
    // Proxy common global objects
    this.proxyGlobalObject('window', window);
    this.proxyGlobalObject('document', document);
    this.proxyGlobalObject('console', console);
    
    // Proxy fetch and XMLHttpRequest
    this.proxyFunction('fetch', window.fetch);
    this.proxyXHR();
  }

  // Proxy a global object
  proxyGlobalObject(name, obj) {
    if (!obj || this.proxiedObjects.has(obj)) return;
    
    const self = this;
    const proxy = new Proxy(obj, {
      get(target, prop) {
        const value = target[prop];
        
        // Check if this property has a replacement
        const replacementKey = `${name}.${String(prop)}`;
        if (self.functionReplacements.has(replacementKey)) {
          return self.functionReplacements.get(replacementKey);
        }
        
        // If it's a function, return a proxied version
        if (typeof value === 'function') {
          return self.createFunctionProxy(value, replacementKey);
        }
        
        return value;
      },
      set(target, prop, value) {
        target[prop] = value;
        return true;
      }
    });
    
    this.proxiedObjects.set(obj, proxy);
    
    // Replace the global reference if possible
    try {
      window[name] = proxy;
    } catch (e) {
      // Some objects can't be replaced
    }
  }

  // Proxy a specific function
  proxyFunction(name, originalFunc) {
    const self = this;
    
    const proxiedFunction = function(...args) {
      // Check for replacement
      if (self.functionReplacements.has(name)) {
        const replacement = self.functionReplacements.get(name);
        return replacement.apply(this, args);
      }
      
      // Call original
      return originalFunc.apply(this, args);
    };
    
    // Copy properties
    Object.setPrototypeOf(proxiedFunction, Object.getPrototypeOf(originalFunc));
    Object.defineProperty(proxiedFunction, 'name', { value: originalFunc.name });
    Object.defineProperty(proxiedFunction, 'length', { value: originalFunc.length });
    
    // Store original
    proxiedFunction.__original = originalFunc;
    
    return proxiedFunction;
  }

  // Create a proxy for any function
  createFunctionProxy(originalFunc, fullName) {
    const self = this;
    
    return new Proxy(originalFunc, {
      apply(target, thisArg, args) {
        // Check for replacement
        if (self.functionReplacements.has(fullName)) {
          const replacement = self.functionReplacements.get(fullName);
          return replacement.apply(thisArg, args);
        }
        
        // Call original
        return target.apply(thisArg, args);
      }
    });
  }

  // Proxy XMLHttpRequest
  proxyXHR() {
    const self = this;
    const OriginalXHR = window.XMLHttpRequest;
    
    window.XMLHttpRequest = class ProxiedXMLHttpRequest extends OriginalXHR {
      constructor() {
        super();
        
        // Proxy methods
        const methods = ['open', 'send', 'setRequestHeader', 'getResponseHeader', 'getAllResponseHeaders'];
        for (const method of methods) {
          const original = this[method];
          this[method] = function(...args) {
            // Check for replacement
            const key = `XMLHttpRequest.prototype.${method}`;
            if (self.functionReplacements.has(key)) {
              return self.functionReplacements.get(key).apply(this, args);
            }
            return original.apply(this, args);
          };
        }
      }
    };
  }

  // Inject the API for function override into the page
  injectFunctionOverrideAPI() {
    const script = document.createElement('script');
    script.textContent = `
      (function() {
        window.BrowserCustomJS = {
          // Replace a function globally
          replaceFunction: function(target, newImplementation) {
            if (typeof target === 'string') {
              // Handle dot notation like 'window.fetch' or 'Array.prototype.map'
              const parts = target.split('.');
              let obj = window;
              for (let i = 0; i < parts.length - 1; i++) {
                obj = obj[parts[i]];
              }
              const funcName = parts[parts.length - 1];
              obj[funcName] = newImplementation;
              return true;
            } else if (typeof target === 'function') {
              // Direct function replacement (for named functions)
              const funcName = target.name;
              if (funcName && window[funcName]) {
                window[funcName] = newImplementation;
                return true;
              }
            }
            return false;
          },

          // Monkey patch a function (wrap it with additional logic)
          monkeyPatch: function(target, wrapper) {
            const original = typeof target === 'string' ? this.getFunction(target) : target;
            if (!original) return false;
            
            const patched = function(...args) {
              return wrapper.call(this, original, args);
            };
            
            // Copy function properties
            Object.setPrototypeOf(patched, Object.getPrototypeOf(original));
            Object.defineProperty(patched, 'name', { value: original.name });
            Object.defineProperty(patched, 'length', { value: original.length });
            patched.__original = original;
            
            return this.replaceFunction(target, patched);
          },

          // Get a function by path string
          getFunction: function(path) {
            const parts = path.split('.');
            let obj = window;
            for (let i = 0; i < parts.length; i++) {
              obj = obj[parts[i]];
              if (!obj) return null;
            }
            return typeof obj === 'function' ? obj : null;
          },

          // Intercept function calls (before and after hooks)
          intercept: function(target, before, after) {
            const original = typeof target === 'string' ? this.getFunction(target) : target;
            if (!original) return false;
            
            const intercepted = function(...args) {
              let result;
              let shouldCallOriginal = true;
              
              // Call before hook
              if (before) {
                const beforeResult = before.call(this, args, original);
                if (beforeResult && beforeResult.cancel) {
                  shouldCallOriginal = false;
                }
                if (beforeResult && beforeResult.args) {
                  args = beforeResult.args;
                }
              }
              
              // Call original
              if (shouldCallOriginal) {
                result = original.apply(this, args);
              }
              
              // Call after hook
              if (after) {
                const afterResult = after.call(this, result, args, original);
                if (afterResult !== undefined) {
                  result = afterResult;
                }
              }
              
              return result;
            };
            
            // Copy function properties
            Object.setPrototypeOf(intercepted, Object.getPrototypeOf(original));
            Object.defineProperty(intercepted, 'name', { value: original.name });
            Object.defineProperty(intercepted, 'length', { value: original.length });
            intercepted.__original = original;
            intercepted.__hooks = { before, after };
            
            return this.replaceFunction(target, intercepted);
          },

          // Modify function source code before execution
          modifySource: function(url, modification) {
            if (!window.__browserCustomSourceMods) {
              window.__browserCustomSourceMods = new Map();
            }
            
            if (!window.__browserCustomSourceMods.has(url)) {
              window.__browserCustomSourceMods.set(url, []);
            }
            
            window.__browserCustomSourceMods.get(url).push(modification);
          },

          // Replace function body by regex
          replaceFunctionBody: function(sourceCode, functionName, newBody) {
            // Match function declarations: function name(...) { ... }
            const funcRegex = new RegExp(
              '(function\\s+' + functionName + '\\s*\\([^)]*\\)\\s*\\{)',
              'g'
            );
            
            // Match arrow functions: const name = (...) => { ... }
            const arrowRegex = new RegExp(
              '(const\\s+' + functionName + '\\s*=\\s*(?:\\([^)]*\\)|[^=]+)\\s*=>\\s*\\{)',
              'g'
            );
            
            // Match method definitions: name(...) { ... }
            const methodRegex = new RegExp(
              '((?:async\\s+)?' + functionName + '\\s*\\([^)]*\\)\\s*\\{)',
              'g'
            );
            
            // Replace function body
            let modified = sourceCode;
            
            // Find and replace function body
            modified = modified.replace(funcRegex, (match, header) => {
              return header + '\n' + newBody + '\n';
            });
            
            return modified;
          },

          // List all functions in a scope
          listFunctions: function(obj = window, prefix = '') {
            const functions = [];
            for (const key in obj) {
              try {
                if (typeof obj[key] === 'function') {
                  functions.push(prefix + key);
                } else if (typeof obj[key] === 'object' && obj[key] !== null && obj[key] !== obj) {
                  // Recursively search in nested objects
                  const nested = this.listFunctions(obj[key], prefix + key + '.');
                  functions.push(...nested);
                }
              } catch (e) {
                // Ignore inaccessible properties
              }
            }
            return functions;
          },

          // Log intercepted calls
          logCalls: function(target, logName = target) {
            return this.intercept(target, 
              (args) => {
                console.log('[Intercepted] ' + logName + ' called with:', args);
              },
              (result, args) => {
                console.log('[Intercepted] ' + logName + ' returned:', result);
                return result;
              }
            );
          }
        };

        // Expose to window
        window.BrowserCustom = window.BrowserCustom || {};
        window.BrowserCustom.JS = window.BrowserCustomJS;
      })();
    `;
    
    (document.head || document.documentElement).appendChild(script);
    script.remove();
    
    console.log('[JavaScriptSourceInjector] Function override API injected');
  }

  // Apply a source code modification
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
        console.warn('[JavaScriptSourceInjector] Unknown modification type:', modification.type);
        return sourceCode;
    }
  }

  // Replace function body in source code
  replaceFunctionBody(sourceCode, functionName, newBody) {
    // Match various function patterns
    const patterns = [
      // function name(...) { ... }
      new RegExp(`(function\\s+${functionName}\\s*\\([^)]*\\)\\s*\\{)`),
      // const name = (...) => { ... }
      new RegExp(`(const\\s+${functionName}\\s*=\\s*(?:\\([^)]*\\)|[^=]+)\\s*=>\\s*\\{)`),
      // name(...) { ... }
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

  // Add a function replacement
  addFunctionReplacement(target, newImplementation) {
    this.functionReplacements.set(target, newImplementation);
    console.log('[JavaScriptSourceInjector] Function replacement added:', target);
  }

  // Add a source modification rule
  addSourceModification(url, modification) {
    if (!this.sourceModifications.has(url)) {
      this.sourceModifications.set(url, []);
    }
    this.sourceModifications.get(url).push(modification);
    console.log('[JavaScriptSourceInjector] Source modification added for:', url);
  }

  // Get all intercepted scripts
  getInterceptedScripts() {
    return Array.from(this.interceptedScripts.entries());
  }

  // Get all function replacements
  getFunctionReplacements() {
    return Array.from(this.functionReplacements.entries());
  }

  // Remove a function replacement
  removeFunctionReplacement(target) {
    this.functionReplacements.delete(target);
  }

  // Clear all modifications
  clear() {
    this.functionReplacements.clear();
    this.sourceModifications.clear();
    this.interceptedScripts.clear();
  }
}

// Function Source Modifier - Advanced function manipulation utilities
export class FunctionSourceModifier {
  constructor() {
    this.modifiedFunctions = new Map();
  }

  // Parse function to extract AST-like structure
  parseFunction(func) {
    const source = func.toString();
    
    return {
      name: func.name,
      isArrow: source.includes('=>') && !source.includes('function'),
      isAsync: source.includes('async'),
      isGenerator: source.includes('function*') || source.includes('*'),
      parameters: this.extractParameters(source),
      body: this.extractBody(source),
      source: source
    };
  }

  // Extract function parameters from source
  extractParameters(source) {
    const match = source.match(/(?:async\s+)?(?:function\s*)?(?:\*\s*)?(?:\w+\s*)?\(([^)]*)\)/);
    if (!match) return [];
    
    return match[1].split(',').map(p => p.trim()).filter(p => p);
  }

  // Extract function body from source
  extractBody(source) {
    // Match body between first { and last }
    const match = source.match(/\{([\s\S]*)\}$/);
    return match ? match[1].trim() : '';
  }

  // Create a new function with modified body
  createModifiedFunction(original, newBody, additionalParams = []) {
    const parsed = this.parseFunction(original);
    const params = [...parsed.parameters, ...additionalParams];
    
    let func;
    if (parsed.isArrow) {
      func = new Function(...params, 'return ' + newBody);
    } else if (parsed.isAsync) {
      func = new Function(...params, 'return (async function() { ' + newBody + ' })()');
    } else {
      func = new Function(...params, newBody);
    }
    
    // Preserve name
    Object.defineProperty(func, 'name', { value: parsed.name });
    func.__original = original;
    func.__modified = true;
    
    return func;
  }

  // Inject code at the beginning of a function
  injectAtStart(func, code) {
    const body = this.extractBody(func.toString());
    const newBody = code + '\n' + body;
    return this.createModifiedFunction(func, newBody);
  }

  // Inject code at the end of a function (before return)
  injectAtEnd(func, code) {
    const body = this.extractBody(func.toString());
    
    // Find return statements and inject before them
    const modifiedBody = body.replace(/return\s+([^;]+);?/g, (match, value) => {
      return code + '\nreturn ' + value + ';';
    });
    
    return this.createModifiedFunction(func, modifiedBody);
  }

  // Wrap a function with before/after hooks
  wrapFunction(func, before, after) {
    const parsed = this.parseFunction(func);
    
    const wrapped = function(...args) {
      // Call before hook
      if (before) {
        const beforeResult = before.apply(this, args);
        if (beforeResult && beforeResult.args) {
          args = beforeResult.args;
        }
        if (beforeResult && beforeResult.cancel) {
          return beforeResult.returnValue;
        }
      }
      
      // Call original
      let result = func.apply(this, args);
      
      // Call after hook
      if (after) {
        const afterResult = after.call(this, result, args);
        if (afterResult !== undefined) {
          result = afterResult;
        }
      }
      
      return result;
    };
    
    // Preserve properties
    Object.defineProperty(wrapped, 'name', { value: parsed.name });
    Object.defineProperty(wrapped, 'length', { value: parsed.parameters.length });
    wrapped.__original = func;
    wrapped.__wrapped = true;
    
    return wrapped;
  }

  // Find and replace a pattern in function body
  replaceInBody(func, pattern, replacement) {
    const body = this.extractBody(func.toString());
    const newBody = body.replace(new RegExp(pattern, 'g'), replacement);
    return this.createModifiedFunction(func, newBody);
  }
}

// Export main class
export default JavaScriptSourceInjector;
