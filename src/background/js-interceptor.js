// JavaScript Interceptor for background script
// Handles JavaScript file interception and modification at the background level

export class JavaScriptInterceptor {
  constructor() {
    this.modifiedScripts = new Map();
    this.interceptedURLs = new Set();
  }

  // Store a modified script
  storeModifiedScript(url, modifiedSource) {
    this.modifiedScripts.set(url, {
      source: modifiedSource,
      timestamp: Date.now(),
      size: modifiedSource.length
    });
    console.log('[JavaScriptInterceptor] Script stored:', url);
  }

  // Get modified script
  getModifiedScript(url) {
    return this.modifiedScripts.get(url);
  }

  // Check if URL has been modified
  isModified(url) {
    return this.modifiedScripts.has(url);
  }

  // Get all intercepted URLs
  getInterceptedURLs() {
    return Array.from(this.interceptedURLs);
  }

  // Add URL to interception list
  addToInterception(url) {
    this.interceptedURLs.add(url);
  }

  // Remove URL from interception list
  removeFromInterception(url) {
    this.interceptedURLs.delete(url);
    this.modifiedScripts.delete(url);
  }

  // Clear all stored modifications
  clear() {
    this.modifiedScripts.clear();
    this.interceptedURLs.clear();
  }

  // Apply modifications to JavaScript source code
  applyModifications(sourceCode, modifications) {
    let modified = sourceCode;

    for (const mod of modifications) {
      try {
        switch (mod.type) {
          case 'replace':
            modified = modified.replace(
              new RegExp(mod.pattern, mod.flags || 'g'),
              mod.value
            );
            break;

          case 'replaceFunction':
            modified = this.replaceFunctionBody(modified, mod.functionName, mod.newBody);
            break;

          case 'injectBefore':
            modified = this.injectBeforeFunction(modified, mod.functionName, mod.code);
            break;

          case 'injectAfter':
            modified = this.injectAfterFunction(modified, mod.functionName, mod.code);
            break;

          case 'insert':
            const index = mod.position === 'start' ? 0 : 
                         mod.position === 'end' ? modified.length :
                         modified.indexOf(mod.marker);
            if (index !== -1) {
              modified = modified.slice(0, index) + mod.code + modified.slice(index);
            }
            break;

          case 'prepend':
            modified = mod.code + modified;
            break;

          case 'append':
            modified = modified + mod.code;
            break;

          case 'wrap':
            modified = mod.wrapper.replace('{{CODE}}', modified);
            break;

          case 'removeFunction':
            modified = this.removeFunction(modified, mod.functionName);
            break;

          case 'renameFunction':
            modified = this.renameFunction(modified, mod.oldName, mod.newName);
            break;

          default:
            console.warn('[JavaScriptInterceptor] Unknown modification type:', mod.type);
        }
      } catch (error) {
        console.error('[JavaScriptInterceptor] Modification failed:', mod, error);
      }
    }

    return modified;
  }

  // Replace function body in source code
  replaceFunctionBody(sourceCode, functionName, newBody) {
    // Various function patterns to match
    const patterns = [
      // function name(...) { ... }
      {
        regex: new RegExp(`(function\\s+${this.escapeRegex(functionName)}\\s*\\([^)]*\\)\\s*\\{)`),
        endMarker: '}'
      },
      // const name = function(...) { ... }
      {
        regex: new RegExp(`(const\\s+${this.escapeRegex(functionName)}\\s*=\\s*function\\s*\\([^)]*\\)\\s*\\{)`),
        endMarker: '}'
      },
      // const name = (...) => { ... }
      {
        regex: new RegExp(`(const\\s+${this.escapeRegex(functionName)}\\s*=\\s*(?:\\([^)]*\\)|[^=]+)\\s*=>\\s*\\{)`),
        endMarker: '}'
      },
      // let/var name = function(...) { ... }
      {
        regex: new RegExp(`(?:(?:let|var)\\s+${this.escapeRegex(functionName)}\\s*=\\s*function\\s*\\([^)]*\\)\\s*\\{)`),
        endMarker: '}'
      },
      // Class method: name(...) { ... }
      {
        regex: new RegExp(`((?:async\\s+)?${this.escapeRegex(functionName)}\\s*\\([^)]*\\)\\s*\\{)`),
        endMarker: '}'
      }
    ];

    let modified = sourceCode;
    let replaced = false;

    for (const pattern of patterns) {
      const match = pattern.regex.exec(modified);
      if (match) {
        const startIndex = match.index + match[1].length;
        const endIndex = this.findMatchingBrace(modified, startIndex);
        
        if (endIndex !== -1) {
          modified = modified.substring(0, startIndex) + '\n' + newBody + '\n' + modified.substring(endIndex);
          replaced = true;
          break;
        }
      }
    }

    if (!replaced) {
      console.warn(`[JavaScriptInterceptor] Could not find function: ${functionName}`);
    }

    return modified;
  }

  // Inject code before a function
  injectBeforeFunction(sourceCode, functionName, code) {
    const pattern = new RegExp(`((?:async\\s+)?(?:function\\s+)?${this.escapeRegex(functionName)}\\s*\\([^)]*\\)\\s*\\{)`);
    
    return sourceCode.replace(pattern, (match) => {
      return match + '\n' + code + '\n';
    });
  }

  // Inject code after a function (before return statements)
  injectAfterFunction(sourceCode, functionName, code) {
    // This is complex - we need to find all return statements and inject before them
    const funcPattern = new RegExp(`((?:async\\s+)?(?:function\\s+)?${this.escapeRegex(functionName)}\\s*\\([^)]*\\)\\s*\\{)`);
    
    let modified = sourceCode;
    let match;
    while ((match = funcPattern.exec(modified)) !== null) {
      const startIndex = match.index + match[1].length;
      const endIndex = this.findMatchingBrace(modified, startIndex);
      
      if (endIndex !== -1) {
        const functionBody = modified.substring(startIndex, endIndex);
        // Replace return statements
        const modifiedBody = functionBody.replace(/return\s+([^;]+);?/g, (retMatch, value) => {
          return code + '\n' + retMatch;
        });
        
        modified = modified.substring(0, startIndex) + modifiedBody + modified.substring(endIndex);
      }
    }
    
    return modified;
  }

  // Remove a function from source code
  removeFunction(sourceCode, functionName) {
    const patterns = [
      new RegExp(`\\bfunction\\s+${this.escapeRegex(functionName)}\\s*\\([^)]*\\)\\s*\\{[\\s\\S]*?\\}\\s*;?`, 'g'),
      new RegExp(`\\b(?:const|let|var)\\s+${this.escapeRegex(functionName)}\\s*=\\s*(?:function|\\([^)]*\\)\\s*=>)\\s*\\{[\\s\\S]*?\\}\\s*;?`, 'g'),
      new RegExp(`\\b${this.escapeRegex(functionName)}\\s*\\([^)]*\\)\\s*\\{[\\s\\S]*?\\}\\s*;?`, 'g')
    ];

    let modified = sourceCode;
    for (const pattern of patterns) {
      modified = modified.replace(pattern, '');
    }

    return modified;
  }

  // Rename a function
  renameFunction(sourceCode, oldName, newName) {
    // Replace function declarations
    const declPattern = new RegExp(`\\bfunction\\s+${this.escapeRegex(oldName)}\\b`, 'g');
    let modified = sourceCode.replace(declPattern, `function ${newName}`);

    // Replace variable assignments
    const varPattern = new RegExp(`\\b(?:const|let|var)\\s+${this.escapeRegex(oldName)}\\s*=`, 'g');
    modified = modified.replace(varPattern, `const ${newName} =`);

    // Replace method definitions
    const methodPattern = new RegExp(`\\b${this.escapeRegex(oldName)}\\s*\\(`, 'g');
    modified = modified.replace(methodPattern, `${newName}(`);

    return modified;
  }

  // Find the matching closing brace
  findMatchingBrace(code, startIndex) {
    let depth = 1;
    let inString = false;
    let stringChar = null;
    let escaped = false;

    for (let i = startIndex; i < code.length; i++) {
      const char = code[i];

      if (escaped) {
        escaped = false;
        continue;
      }

      if (char === '\\') {
        escaped = true;
        continue;
      }

      if (inString) {
        if (char === stringChar) {
          inString = false;
        }
        continue;
      }

      if (char === '"' || char === "'" || char === '`') {
        inString = true;
        stringChar = char;
        continue;
      }

      if (char === '/' && code[i + 1] === '/') {
        // Skip single-line comment
        while (i < code.length && code[i] !== '\n') {
          i++;
        }
        continue;
      }

      if (char === '/' && code[i + 1] === '*') {
        // Skip multi-line comment
        i += 2;
        while (i < code.length - 1 && !(code[i] === '*' && code[i + 1] === '/')) {
          i++;
        }
        i++;
        continue;
      }

      if (char === '{') {
        depth++;
      } else if (char === '}') {
        depth--;
        if (depth === 0) {
          return i;
        }
      }
    }

    return -1;
  }

  // Escape special regex characters
  escapeRegex(string) {
    return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  // Get modification statistics
  getStats() {
    return {
      totalModifiedScripts: this.modifiedScripts.size,
      totalInterceptedURLs: this.interceptedURLs.size,
      modifiedScripts: Array.from(this.modifiedScripts.entries()).map(([url, data]) => ({
        url,
        timestamp: data.timestamp,
        size: data.size
      }))
    };
  }
}

export default JavaScriptInterceptor;
