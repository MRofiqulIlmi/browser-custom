// Background service worker for response interception
import { RuleManager } from './rules.js';
import { ResponseInterceptor } from './interceptor.js';

class BackgroundService {
  constructor() {
    this.ruleManager = new RuleManager();
    this.interceptor = new ResponseInterceptor();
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
  }

  setupMessageListeners() {
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
      switch (request.action) {
        case 'getRules':
          this.ruleManager.getRules().then(sendResponse);
          return true; // Keep message channel open for async response

        case 'addRule':
          this.ruleManager.addRule(request.rule).then(sendResponse);
          return true;

        case 'updateRule':
          this.ruleManager.updateRule(request.id, request.rule).then(sendResponse);
          return true;

        case 'deleteRule':
          this.ruleManager.deleteRule(request.id).then(sendResponse);
          return true;

        case 'toggleRule':
          this.ruleManager.toggleRule(request.id).then(sendResponse);
          return true;

        case 'exportRules':
          this.ruleManager.exportRules().then(sendResponse);
          return true;

        case 'importRules':
          this.ruleManager.importRules(request.rules).then(sendResponse);
          return true;

        default:
          console.warn('Unknown action:', request.action);
      }
    });
  }
}

// Initialize the background service
new BackgroundService();