// Constants for BrowserCustom extension
export const VALIDATION_RULES = {
  // Rule validation
  RULE_NAME: {
    required: true,
    minLength: 1,
    maxLength: 100,
    pattern: /^[a-zA-Z0-9\s\-_]+$/
  },
  
  URL_PATTERN: {
    required: true,
    minLength: 1,
    maxLength: 500
  },
  
  JSON_PATH: {
    pattern: /^\$\.?([a-zA-Z_$][a-zA-Z0-9_$]*(\[[0-9*]+\])?)(\.[a-zA-Z_$][a-zA-Z0-9_$]*(\[[0-9*]+\])?)*$/
  },
  
  JAVASCRIPT_CODE: {
    maxLength: 10000,
    forbiddenPatterns: [
      /eval\s*\(/gi,
      /Function\s*\(/gi,
      /document\.write/gi,
      /innerHTML/gi,
      /outerHTML/gi
    ]
  }
};

export const ERROR_MESSAGES = {
  VALIDATION: {
    INVALID_RULE_NAME: 'Rule name must be 1-100 characters and contain only letters, numbers, spaces, hyphens, and underscores',
    INVALID_URL_PATTERN: 'URL pattern is required and must be valid',
    INVALID_JSON_PATH: 'Invalid JSON Path expression. Expected format: $.field[0].subfield',
    INVALID_JAVASCRIPT: 'JavaScript code contains forbidden patterns',
    INVALID_HEADERS: 'Headers must be valid JSON object',
    INVALID_JSON: 'Invalid JSON format'
  },
  
  STORAGE: {
    SAVE_FAILED: 'Failed to save data to storage',
    LOAD_FAILED: 'Failed to load data from storage',
    QUOTA_EXCEEDED: 'Storage quota exceeded. Please clear some data and try again',
    PERMISSION_DENIED: 'Storage access denied'
  },
  
  NETWORK: {
    INTERCEPT_FAILED: 'Failed to intercept request',
    RESPONSE_TOO_LARGE: 'Response too large to modify',
    MODIFICATION_FAILED: 'Response modification failed',
    DEBUGGER_FAILED: 'Debugger API access failed'
  },
  
  GENERAL: {
    UNKNOWN_ERROR: 'An unknown error occurred',
    INVALID_INPUT: 'Invalid input provided',
    OPERATION_CANCELLED: 'Operation was cancelled',
    NOT_SUPPORTED: 'Operation not supported'
  }
};

export const SUCCESS_MESSAGES = {
  RULE_SAVED: 'Rule saved successfully',
  RULE_DELETED: 'Rule deleted successfully',
  RULES_IMPORTED: 'Rules imported successfully',
  RULES_EXPORTED: 'Rules exported successfully',
  SETTINGS_SAVED: 'Settings saved successfully',
  BACKUP_CREATED: 'Backup created successfully',
  MODIFICATION_APPLIED: 'Response modification applied successfully'
};

export const WARNING_MESSAGES = {
  UNSAFE_PATTERN: 'URL pattern may match unintended URLs. Please review carefully.',
  LARGE_RESPONSE: 'Large response detected. Modification may affect performance.',
  EXPERIMENTAL_FEATURE: 'This is an experimental feature. Use with caution.',
  MALICIOUS_CODE: 'JavaScript code may contain potentially unsafe patterns.',
  LOCALHOST_DISABLED: 'Modifications are disabled for localhost in settings.',
  HTTPS_REQUIRED: 'Modifications are limited to HTTPS requests in settings.'
};