# Installation Guide

## Prerequisites

- Node.js (v14 or higher)
- npm or yarn
- Chrome browser (for development and testing)

## Development Setup

### 1. Clone and Install Dependencies

```bash
# Clone the repository (if using git)
git clone <repository-url>
cd browserCustom

# Install dependencies
npm install
```

### 2. Create Extension Icons

Before building, you need to create the required PNG icons:

1. Open `icons/icon.svg` in a design tool or online converter
2. Export PNG files at these sizes:
   - 16x16px → `icons/icon16.png`
   - 32x32px → `icons/icon32.png`
   - 48x48px → `icons/icon48.png`
   - 128x128px → `icons/icon128.png`

**Quick method**: Use an online SVG to PNG converter like https://convertio.co/svg-png/

### 3. Build the Extension

```bash
# Development build (with source maps)
npm run dev

# Production build (optimized)
npm run build
```

The build will create a `dist/` folder with all the necessary files.

## Installing in Chrome

### Method 1: Developer Mode (Recommended for Development)

1. Open Chrome and navigate to `chrome://extensions/`
2. Enable "Developer mode" in the top right corner
3. Click "Load unpacked"
4. Select the `dist/` folder from your project
5. The extension should now appear in your extensions list

### Method 2: Packed Extension (For Distribution)

1. After building, the `dist/` folder contains all extension files
2. You can zip the `dist/` folder and distribute it
3. Users can install by dragging the zip file into `chrome://extensions/` (with Developer mode enabled)

## Testing the Extension

### 1. Verify Installation

- Look for the BrowserCustom icon in your Chrome toolbar
- Click the icon to open the popup
- You should see the rules tab with an empty state

### 2. Test Response Injection

1. Click "+ Add Rule" in the popup
2. Create a test rule:
   - **Name**: Test JSON Modification
   - **URL Pattern**: `https://jsonplaceholder.typicode.com/posts/1`
   - **Method**: GET
   - **Response Type**: JSON
   - **Modification Type**: JSON Path
   - **JSON Path**: `$.title`
   - **New Value**: "Modified by BrowserCustom"

3. Save the rule and enable it

4. Test the modification:
   ```javascript
   // Open browser console and run:
   fetch('https://jsonplaceholder.typicode.com/posts/1')
     .then(r => r.json())
     .then(data => console.log(data.title))
   ```

The title should show "Modified by BrowserCustom" instead of the original value.

### 3. Monitor Requests

- Switch to the "Monitor" tab in the popup
- Make some web requests
- You should see intercepted requests appear in the list

## Development Workflow

### Making Changes

1. Modify source files in the `src/` directory
2. For development, run `npm run dev` (this watches for changes)
3. Refresh the extension in `chrome://extensions/`:
   - Click the refresh icon for BrowserCustom
   - Or use the keyboard shortcut: Ctrl+R on the extensions page

### Debugging

- **Background Script**: Open `chrome://extensions/` → BrowserCustom → "Inspect views: background page"
- **Popup/Options**: Right-click the popup/options and select "Inspect"
- **Content Script**: Use regular browser DevTools (F12) on any webpage
- Enable "Debug mode" in settings for more detailed logging

### File Structure

```
src/
├── background/          # Background service worker
│   ├── index.js        # Main background script
│   ├── rules.js        # Rule management
│   └── interceptor.js  # Response interception
├── content/            # Content scripts
│   ├── index.js        # Main content script
│   └── injector.js     # DOM injection
├── popup/              # Extension popup UI
│   ├── index.html      # Popup HTML
│   ├── index.js        # Popup logic
│   └── styles.css      # Popup styles
├── options/            # Options page
│   ├── index.html      # Options HTML
│   ├── index.js        # Options logic
│   └── styles.css      # Options styles
└── shared/             # Shared utilities
    ├── utils.js        # Common utilities
    └── constants.js    # Constants and messages
```

## Troubleshooting

### Extension Won't Load

- Check that all required icons exist in the `icons/` folder
- Verify `manifest.json` has the correct permissions
- Check browser console for errors
- Ensure webpack build completed successfully

### Rules Not Working

- Verify the URL pattern matches the request URL
- Check that the rule is enabled (toggle switch is on)
- Enable Debug mode to see detailed logs
- Check the Monitor tab to see if requests are being intercepted

### Performance Issues

- Limit the number of active rules
- Use specific URL patterns instead of wildcards
- Set appropriate response size limits in options
- Disable debug mode in production

## Production Deployment

### Preparing for Release

1. Set production mode in package.json scripts
2. Update version numbers in `manifest.json` and `package.json`
3. Test thoroughly with different scenarios
4. Optimize icons and assets
5. Run security checks

### Publishing Options

- **Chrome Web Store**: Upload the packed ZIP file
- **Firefox Add-ons**: May require manifest adjustments
- **Private Distribution**: Share the built extension directly

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make changes with proper testing
4. Update documentation as needed
5. Submit a pull request

## Getting Help

- Check the browser console for errors
- Review Chrome extension documentation
- Enable debug mode for detailed logging
- Check the issues section if using GitHub

Enjoy modifying browser responses with BrowserCustom! 🚀