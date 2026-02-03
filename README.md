# BrowserCustom - Standalone Browser with Response Injection

A standalone desktop browser application with built-in response injection and modification capabilities, perfect for corporate environments where browser extensions cannot be installed.

## Overview

BrowserCustom is a custom browser built with Electron that allows you to intercept and modify HTTP responses in real-time. Unlike browser extensions, this is a complete standalone browser application that gives you full control over network requests and responses without requiring any browser permissions or extensions.

## Features

- **Standalone Browser**: Complete browser application, no extensions needed
- **Response Injection**: Intercept and modify HTTP responses in real-time
- **JavaScript Source Injection** ✨ **NEW**: Inject and modify JavaScript source code everywhere!
- **Function Interception**: Replace, wrap, or intercept any function on the page
- **Source Code Modification**: Modify JS files before they execute
- **Dynamic Function Patching**: Monkey-patch functions at runtime
- **Request/Response Monitoring**: Built-in network monitoring and debugging
- **Custom Rules Engine**: Define rules for specific URLs or patterns
- **JSON/XML Manipulation**: Modify structured responses with JSONPath
- **Header Modification**: Add, remove, or modify response headers
- **Content Replacement**: Replace text, CSS, JavaScript dynamically
- **Local Development**: Test against modified APIs without backend changes
- **Corporate Friendly**: No extension permissions, full application control
- **Cross-Platform**: Works on Windows, macOS, and Linux

## Architecture

### Core Components

1. **Electron Main Process** (`main.js`)
   - Application lifecycle management
   - Browser window creation
   - Network interception setup

2. **Browser Window** (`src/browser/`)
   - WebContents with response injection
   - Navigation and controls
   - Integration with modification engine

3. **Response Interceptor** (`src/network/`)
   - Low-level network interception
   - Rule processing and matching
   - Response modification engine

4. **Rule Management UI** (`src/ui/`)
   - Desktop interface for rule configuration
   - Real-time monitoring dashboard
   - Import/export functionality

5. **Network Monitor** (`src/monitor/`)
   - Live request/response tracking
   - Performance metrics
   - Debug information

6. **JavaScript Source Injector** (`src/content/js-source-injector.js`) ✨ **NEW**
   - Intercept JavaScript files before execution
   - Modify function definitions in source code
   - Monkey-patch functions at runtime
   - Replace functions globally or locally
   - Dynamic function interception with before/after hooks

## JavaScript Source Injection (NEW)

BrowserCustom now includes powerful **JavaScript source injection** capabilities that allow you to modify JavaScript code everywhere - before it's executed, at runtime, and even after page load!

### What Can You Do?

- ✅ **Modify JavaScript Files**: Change JS source code before it executes
- ✅ **Replace Functions**: Replace any function with your own implementation
- ✅ **Monkey-Patch**: Wrap functions to add logging, validation, or side effects
- ✅ **Intercept Calls**: Add before/after hooks to any function
- ✅ **Dynamic Patching**: Modify functions at runtime without reloading
- ✅ **Source Code Injection**: Inject arbitrary code into any script

### How It Works

The JavaScript Source Injection system consists of three main components:

1. **JavaScriptSourceInjector** - Intercepts script loading and modifies source code
2. **FunctionSourceModifier** - Parses and modifies function definitions
3. **Background JavaScript Interceptor** - Handles JS file interception at the network level

### Examples

#### 1. Replace a Function

Replace any function on the page with your own implementation:

```javascript
// Via BrowserCustom API
BrowserCustom.JS.replaceFunction('window.fetch', function(url, options) {
  console.log('Custom fetch called with:', url);
  // Your custom implementation here
  return Promise.resolve({ json: () => Promise.resolve({ custom: true }) });
});

// Replace console.log
BrowserCustom.JS.replaceFunction('console.log', function(...args) {
  // Add timestamp to all logs
  const timestamp = new Date().toISOString();
  window.__originalConsoleLog(`[${timestamp}]`, ...args);
});
```

#### 2. Monkey-Patch a Function

Wrap a function to add behavior without replacing it completely:

```javascript
// Log all API calls
BrowserCustom.JS.monkeyPatch('window.fetch', function(original, args) {
  console.log('[API Call]', args[0]);
  const startTime = performance.now();
  
  const result = original.apply(this, args);
  
  result.then(() => {
    console.log('[API Response]', args[0], 'took', performance.now() - startTime, 'ms');
  });
  
  return result;
});

// Validate function arguments
BrowserCustom.JS.monkeyPatch('JSON.parse', function(original, args) {
  console.log('[JSON.parse] Input length:', args[0]?.length);
  return original.apply(this, args);
});
```

#### 3. Intercept Function Calls

Add before and after hooks to any function:

```javascript
// Intercept localStorage operations
BrowserCustom.JS.intercept('localStorage.setItem',
  // Before hook - can modify arguments or cancel
  function(args) {
    const [key, value] = args;
    console.log('[localStorage] Setting', key, '=', value);
    
    // Optional: cancel the operation
    // return { cancel: true, returnValue: undefined };
    
    // Optional: modify arguments
    // return { args: [key, JSON.stringify(value)] };
  },
  // After hook - can modify return value
  function(result, args) {
    console.log('[localStorage] Successfully set', args[0]);
    return result;
  }
);
```

#### 4. Modify JavaScript Source Code

Modify JS files before they execute:

```javascript
// Add a modification rule
BrowserCustom.JS.modifySource('https://example.com/app.js', {
  type: 'replaceFunction',
  functionName: 'calculateTotal',
  newBody: `
    console.log('Intercepted calculateTotal');
    // Add your custom logic here
    const result = price * quantity;
    return result + (result * 0.1); // Add 10% tax
  `
});

// Replace specific code patterns
BrowserCustom.JS.modifySource('https://example.com/api.js', {
  type: 'replace',
  pattern: 'api\.example\.com',
  value: 'api-staging.example.com',
  flags: 'g'
});

// Insert code at the beginning of a file
BrowserCustom.JS.modifySource('https://example.com/app.js', {
  type: 'insert',
  position: 'start',
  code: `
    console.log('Script loaded:', new Date());
    window.__appStartTime = performance.now();
  `
});
```

#### 5. Inject Custom Code Anywhere

Inject arbitrary JavaScript into the page:

```javascript
// Inject code in the page context
const code = `
  // Your custom code here
  window.myCustomLibrary = {
    version: '1.0.0',
    log: function(msg) {
      console.log('[Custom]', msg);
    }
  };
`;

BrowserCustom.JS.injectCode(code, 'head');
```

#### 6. List All Functions

Discover available functions on the page:

```javascript
// Get all global functions
const functions = BrowserCustom.JS.listFunctions();
console.log('Available functions:', functions);

// Output: ['fetch', 'setTimeout', 'console.log', 'localStorage.setItem', ...]
```

### Use Cases

1. **API Testing**: Mock API responses without backend changes
2. **Debugging**: Add logging to any function without code changes
3. **Security Testing**: Intercept and validate function calls
4. **Performance Monitoring**: Measure function execution times
5. **Feature Flags**: Enable/disable features dynamically
6. **A/B Testing**: Swap implementations at runtime
7. **Legacy Code**: Override outdated functions with modern implementations

### Advanced Features

#### Proxy Pattern
The system uses JavaScript Proxies to intercept function calls transparently:

```javascript
// Functions remain callable normally
fetch('/api/data'); // Still works, but with your hooks!
console.log('test'); // Logs with your custom timestamp
```

#### Preservation of Function Properties
Original function properties are preserved:
- Function name
- Function length (arity)
- Prototype chain
- Static properties

#### Multi-Level Interception
You can intercept:
- Global functions (`window.fetch`)
- Object methods (`console.log`)
- Prototype methods (`Array.prototype.map`)
- Class methods
- Arrow functions
- Async functions

### Security Considerations

⚠️ **Important Notes:**

1. **Page Context**: JavaScript injection runs in the page's context, so it has access to all page data
2. **HTTPS**: Some sites with strict CSP (Content Security Policy) may block certain modifications
3. **Performance**: Heavy interception can impact page performance
4. **Compatibility**: Not all functions can be replaced (native browser APIs have some restrictions)

### API Reference

#### BrowserCustom.JS Methods

| Method | Description | Example |
|--------|-------------|---------|
| `replaceFunction(target, implementation)` | Replace a function entirely | `replaceFunction('fetch', myFetch)` |
| `monkeyPatch(target, wrapper)` | Wrap a function with additional logic | `monkeyPatch('fetch', logWrapper)` |
| `intercept(target, before, after)` | Add before/after hooks | `intercept('fetch', beforeFn, afterFn)` |
| `modifySource(url, modification)` | Modify JS file source code | `modifySource('app.js', {...})` |
| `injectCode(code, position)` | Inject code into page | `injectCode('...', 'head')` |
| `listFunctions(scope)` | List all available functions | `listFunctions()` |
| `getFunction(path)` | Get a function by path | `getFunction('window.fetch')` |
| `logCalls(target, name)` | Log all function calls | `logCalls('fetch')` |

#### Modification Types

| Type | Description |
|------|-------------|
| `replace` | Regex pattern replacement in source |
| `replaceFunction` | Replace function body |
| `injectBefore` | Inject code before function |
| `injectAfter` | Inject code after function (before return) |
| `insert` | Insert code at specific position |
| `prepend` | Add code at start of file |
| `append` | Add code at end of file |
| `wrap` | Wrap entire file in custom code |
| `removeFunction` | Remove a function completely |
| `renameFunction` | Rename a function |

## System Requirements

- **Operating Systems**: Windows 10+, macOS 10.14+, Ubuntu 18.04+
- **Memory**: Minimum 4GB RAM, recommended 8GB+
- **Storage**: 200MB free space
- **Network**: Internet connection for web browsing

## Installation

### Quick Start (Recommended)

1. **Download the Installer**:
   - Windows: `BrowserCustom-Setup-1.0.0.exe`
   - macOS: `BrowserCustom-1.0.0.dmg`
   - Linux: `BrowserCustom-1.0.0.AppImage`

2. **Run the Installer**:
   - Windows: Double-click the `.exe` file and follow the setup wizard
   - macOS: Open the `.dmg` file and drag to Applications
   - Linux: Make the `.AppImage` executable and run it

3. **Launch BrowserCustom**:
   - Find "BrowserCustom" in your applications menu
   - The browser will open with the response injection panel

### Development Setup

1. **Clone and Build**:
```bash
git clone <repository-url>
cd browserCustom
npm install
npm run build
npm start
```

2. **Create Distribution**:
```bash
# Build for all platforms
npm run build:all

# Build for specific platform
npm run build:win    # Windows
npm run build:mac    # macOS
npm run build:linux  # Linux
```

## Usage

### Basic Response Injection

1. **Launch BrowserCustom** and navigate to any website
2. **Open the Response Panel** (click the gear icon or press Ctrl+Shift+R)
3. **Click "Add Rule"** in the response panel
4. **Configure your rule**:
   - **URL Pattern**: `https://api.example.com/*`
   - **Response Modification**: Replace JSON values
   - **Headers**: Add custom headers
5. **Save and test** - refresh the page to see modifications

### Advanced Rule Configuration

```javascript
// Example rule configuration
{
  "id": "api-modifier",
  "url": "https://api.example.com/users/*",
  "method": "GET",
  "response": {
    "type": "json",
    "modifications": [
      {
        "path": "$.data[*].status",
        "value": "active"
      }
    ]
  },
  "headers": {
    "X-Custom-Header": "BrowserCustom"
  }
}
```

### Network Monitoring

1. **Open Network Monitor** (Ctrl+Shift+N)
2. **Browse websites** - all requests appear in real-time
3. **Click any request** to view details and apply modifications
4. **Export logs** for analysis or sharing

## Configuration

### Rule Types

1. **Replace Content**: Simple string replacement
2. **JSON Path**: Modify specific JSON properties using JSONPath
3. **Regex**: Pattern-based modifications with regular expressions
4. **JavaScript**: Custom modification logic with full scripting support
5. **Headers Only**: Modify response headers without changing body

### URL Matching

Supports various patterns:
- **Exact URL**: `https://example.com/api/data`
- **Wildcards**: `https://example.com/api/*`
- **Regex patterns**: `/https:\/\/.*\.example\.com\/.*/`
- **Domain matching**: `*.example.com`

## Development

### Project Structure

```
src/
├── main.js                      # Electron main process
├── browser/
│   ├── index.js                # Browser window management
│   ├── navigation.js           # Browser controls
│   └── webview.js              # Web content handling
├── content/
│   ├── index.js                # Main content script (response injection + function interception)
│   ├── injector.js             # Response injection logic
│   └── js-source-injector.js   # JavaScript source injection and function modification ✨ NEW
├── background/
│   ├── index.js                # Background service (response + JS interception)
│   ├── interceptor.js          # Network response interception
│   ├── rules.js               # Rule management
│   └── js-interceptor.js       # JavaScript file interception ✨ NEW
├── network/
│   ├── interceptor.js          # Network interception
│   ├── rules.js               # Rule processing engine
│   └── modifier.js            # Response modification
├── ui/
│   ├── index.html             # Main UI window
│   ├── rules.html             # Rule management interface
│   ├── monitor.html           # Network monitoring dashboard
│   └── styles.css             # UI styling
├── shared/
│   ├── utils.js               # Common utilities
│   └── constants.js           # Application constants
└── assets/
    ├── icons/                 # Application icons
    └── templates/             # HTML templates
```

### Building and Development

```bash
# Development mode with hot reload
npm run dev

# Production build
npm run build

# Package for distribution
npm run package

# Build for all platforms
npm run build:all

# Run tests
npm test

# Lint code
npm run lint
```

### Electron APIs Used

The application uses Electron's powerful APIs for network interception:

```javascript
// Intercept network requests
session.defaultSession.webRequest.onBeforeRequest(
  (details, callback) => {
    // Modify request if needed
    callback({ cancel: false });
  }
);

// Modify response headers
session.defaultSession.webRequest.onHeadersReceived(
  (details, callback) => {
    // Modify response headers
    callback({ responseHeaders: modifiedHeaders });
  }
);

// Intercept response body
session.defaultSession.protocol.registerBufferProtocol(
  'custom',
  (request, callback) => {
    // Return modified response
    callback({ data: modifiedResponse });
  }
);
```

## Security & Privacy

- **Local Processing**: All modifications happen locally on your machine
- **No External Servers**: No data is sent to external servers or cloud services
- **Encrypted Storage**: Rules and settings are encrypted in local storage
- **Corporate Safe**: No browser extension permissions required
- **Full Control**: You have complete control over what gets modified

## Corporate Deployment

### Silent Installation (Windows)

```batch
# Deploy via Group Policy or script
msiexec /i BrowserCustom-1.0.0.msi /quiet /norestart
```

### Configuration Management

Rules and settings can be pre-configured for corporate deployment:

```json
{
  "corporate": {
    "defaultRules": [
      {
        "name": "API Testing",
        "url": "https://api.company.com/*",
        "enabled": true
      }
    ],
    "restrictions": {
      "allowExternalRules": false,
      "requireHttps": true
    }
  }
}
```

### Network Integration

BrowserCustom can integrate with corporate networks:
- **Proxy Support**: Works with corporate proxy configurations
- **Certificate Handling**: Manages SSL certificates for HTTPS interception
- **Firewall Friendly**: Uses standard HTTP/HTTPS ports only

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## License

MIT License - see LICENSE file for details

## Troubleshooting

### Common Issues

1. **Application won't start**: Check if your OS version is supported
2. **Rules not applying**: Verify URL patterns match exactly
3. **HTTPS issues**: Check certificate settings in preferences
4. **Performance**: Limit number of active rules and response size limits

### Debug Mode

Enable debug logging:
1. Open BrowserCustom preferences
2. Enable "Debug mode"
3. Check the console (Ctrl+Shift+I) for detailed logs

### Corporate Network Issues

1. **Proxy Configuration**: Set proxy in network preferences
2. **SSL Certificates**: Import corporate certificates in settings
3. **Firewall**: Ensure ports 80/443 are accessible

## Roadmap

- [ ] Mobile browser version
- [ ] Team collaboration features
- [ ] Cloud rule synchronization (optional)
- [ ] Advanced regex editor
- [ ] Response delay simulation
- [ ] Mock API generator
- [ ] Performance profiling
- [ ] Automated testing integration

## Similar Tools

- [Charles Proxy](https://www.charlesproxy.com/) - Professional debugging proxy
- [Fiddler](https://www.telerik.com/fiddler) - Web debugging proxy
- [Burp Suite](https://portswigger.net/burp) - Security testing platform
- [Mitmproxy](https://mitmproxy.org/) - Command-line HTTP proxy

## Why BrowserCustom?

Unlike browser extensions or proxy tools, BrowserCustom offers:

✅ **No Extension Permissions** - Complete standalone application  
✅ **Corporate Deployment** - Easy deployment in enterprise environments  
✅ **Full Browser Control** - Not limited by browser extension APIs  
✅ **Cross-Platform** - Works on Windows, macOS, and Linux  
✅ **No Installation Restrictions** - Install anywhere desktop apps are allowed  
✅ **Advanced Interception** - Low-level network interception capabilities  
✅ **Professional UI** - Desktop-grade user interface and experience