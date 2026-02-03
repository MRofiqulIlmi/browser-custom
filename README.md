# BrowserCustom - Standalone Browser with Response Injection

A standalone desktop browser application with built-in response injection and modification capabilities, perfect for corporate environments where browser extensions cannot be installed.

## Overview

BrowserCustom is a custom browser built with Electron that allows you to intercept and modify HTTP responses in real-time. Unlike browser extensions, this is a complete standalone browser application that gives you full control over network requests and responses without requiring any browser permissions or extensions.

## Features

- **Standalone Browser**: Complete browser application, no extensions needed
- **Response Injection**: Intercept and modify HTTP responses in real-time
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
├── main.js                 # Electron main process
├── browser/
│   ├── index.js           # Browser window management
│   ├── navigation.js      # Browser controls
│   └── webview.js         # Web content handling
├── network/
│   ├── interceptor.js     # Network interception
│   ├── rules.js          # Rule processing engine
│   └── modifier.js       # Response modification
├── ui/
│   ├── index.html        # Main UI window
│   ├── rules.html        # Rule management interface
│   ├── monitor.html      # Network monitoring dashboard
│   └── styles.css        # UI styling
├── shared/
│   ├── utils.js          # Common utilities
│   └── constants.js      # Application constants
└── assets/
    ├── icons/            # Application icons
    └── templates/        # HTML templates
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