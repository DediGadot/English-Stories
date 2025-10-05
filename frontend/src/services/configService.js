/**
 * Configuration Service
 *
 * Loads configuration from backend and manages frontend settings.
 * Handles dynamic API endpoint discovery and configuration caching.
 */

import axios from 'axios';

class ConfigurationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ConfigurationError';
  }
}

class ConfigService {
  constructor() {
    this.config = null;
    this.apiBaseUrl = null;
    this.initialized = false;
    this.initPromise = null;
  }

  /**
   * Initialize configuration service
   * Discovers backend API endpoint and loads configuration
   */
  async initialize() {
    if (this.initialized) {
      return this.config;
    }

    if (this.initPromise) {
      return this.initPromise;
    }

    this.initPromise = this._doInitialize();
    return this.initPromise;
  }

  async _doInitialize() {
    console.group('🔧 ConfigService._doInitialize()');
    console.log('=== STARTING CONFIGURATION INITIALIZATION ===');
    console.log('Current state:', {
      initialized: this.initialized,
      config: this.config,
      apiBaseUrl: this.apiBaseUrl,
      initPromise: !!this.initPromise
    });

    try {
      // Discover backend API endpoint
      console.log('Step 1: Discovering backend API endpoint...');
      await this._discoverApiEndpoint();
      console.log('✅ API endpoint discovery completed:', this.apiBaseUrl);

      // Load frontend configuration from backend
      console.log('Step 2: Loading frontend configuration...');
      await this._loadConfiguration();
      console.log('✅ Configuration loading completed:', this.config);

      this.initialized = true;
      console.log('✅ Configuration service initialized successfully');
      console.log('Final state:', {
        initialized: this.initialized,
        apiBaseUrl: this.apiBaseUrl,
        config: this.config
      });
      this.initPromise = null;
      console.groupEnd();
      return this.config;
    } catch (error) {
      console.error('❌ Failed to initialize configuration service');
      console.error('Error type:', error.constructor.name);
      console.error('Error message:', error.message);
      console.error('Error stack:', error.stack);
      console.error('Current state on failure:', {
        initialized: this.initialized,
        apiBaseUrl: this.apiBaseUrl,
        config: this.config
      });
      this.initPromise = null;
      console.groupEnd();
      throw new ConfigurationError(`Configuration initialization failed: ${error.message}`);
    }
  }

  /**
   * Discover backend API endpoint using multiple strategies
   */
  async _discoverApiEndpoint() {
    console.group('🔍 _discoverApiEndpoint()');
    console.log('=== STARTING API ENDPOINT DISCOVERY ===');

    const strategies = [
      { name: 'Backend Port File', fn: () => this._tryBackendPortFile() },
      { name: 'Environment Variable', fn: () => this._tryEnvironmentVariable() },
      { name: 'Local Storage Cache', fn: () => this._tryLocalStorage() },
      { name: 'Port Scanning', fn: () => this._tryPortScanning() },
      { name: 'Default Endpoint', fn: () => this._useDefault() }
    ];

    console.log(`Will try ${strategies.length} discovery strategies:`, strategies.map(s => s.name));

    for (let i = 0; i < strategies.length; i++) {
      const strategy = strategies[i];
      console.group(`📡 Strategy ${i + 1}: ${strategy.name}`);

      try {
        console.log(`Executing strategy: ${strategy.name}`);
        const baseUrl = await strategy.fn();
        console.log(`Strategy result:`, baseUrl);

        if (baseUrl) {
          console.log(`Testing API endpoint: ${baseUrl}`);
          const isHealthy = await this._testApiEndpoint(baseUrl);
          console.log(`Health check result:`, isHealthy);

          if (isHealthy) {
            this.apiBaseUrl = baseUrl;
            localStorage.setItem('api_base_url', baseUrl);
            console.log(`✅ API endpoint discovered and verified: ${baseUrl}`);
            console.groupEnd();
            console.groupEnd();
            return;
          } else {
            console.warn(`❌ API endpoint failed health check: ${baseUrl}`);
          }
        } else {
          console.log(`❌ Strategy returned no URL`);
        }
      } catch (error) {
        console.error(`❌ Strategy failed:`, {
          name: strategy.name,
          error: error.message,
          type: error.constructor.name,
          stack: error.stack
        });
      }

      console.groupEnd();
    }

    console.error('❌ All discovery strategies failed');
    console.groupEnd();
    throw new ConfigurationError('Unable to discover backend API endpoint');
  }

  /**
   * Try to get API URL from backend port file
   * This is the AUTHORITATIVE source - no more guessing bullshit
   */
  async _tryBackendPortFile() {
    console.log('🎯 Attempting to read backend port file...');

    try {
      // Try to fetch the backend port file from the public directory
      // The backend writes this file, frontend reads it - simple and reliable
      const response = await fetch('/backend_port.json', {
        method: 'GET',
        cache: 'no-cache', // Always get fresh data
        headers: {
          'Cache-Control': 'no-cache',
          'Pragma': 'no-cache'
        }
      });

      if (!response.ok) {
        console.log(`❌ Backend port file not accessible: ${response.status} ${response.statusText}`);
        return null;
      }

      const portInfo = await response.json();
      console.log('✅ Backend port file loaded:', portInfo);

      // Validate the port info structure
      if (!portInfo.api_url || !portInfo.port) {
        console.warn('⚠️ Invalid port file format:', portInfo);
        return null;
      }

      // Check if the backend is still running (not stale file)
      const age = Date.now() / 1000 - portInfo.timestamp;
      if (age > 300) { // 5 minutes
        console.warn(`⚠️ Backend port file is stale (${Math.round(age)}s old), ignoring`);
        return null;
      }

      console.log(`🎯 Using authoritative backend URL: ${portInfo.api_url}`);
      return portInfo.api_url;

    } catch (error) {
      console.log('❌ Failed to read backend port file:', {
        type: error.constructor.name,
        message: error.message
      });
      return null;
    }
  }

  /**
   * Try to get API URL from environment variable
   */
  _tryEnvironmentVariable() {
    const envUrl = process.env.REACT_APP_API_URL;
    if (envUrl) {
      console.log('Using API URL from environment variable');
      return envUrl;
    }
    return null;
  }

  /**
   * Try to get API URL from localStorage (cached from previous session)
   */
  _tryLocalStorage() {
    const cachedUrl = localStorage.getItem('api_base_url');
    if (cachedUrl) {
      console.log('Trying cached API URL from localStorage');
      return cachedUrl;
    }
    return null;
  }

  /**
   * Scan common backend ports to find running API
   */
  async _tryPortScanning() {
    console.log('Scanning for backend API...');
    const host = window.location.hostname;
    const commonPorts = [5000, 5001, 5002, 5003, 5004, 5005, 5006, 5007, 5008, 5009, 8000, 8080, 3001];

    console.log(`Scanning ${commonPorts.length} ports on host: ${host}`);

    for (const port of commonPorts) {
      const baseUrl = `http://${host}:${port}/api`;
      console.log(`Testing port ${port}...`);
      try {
        if (await this._testApiEndpoint(baseUrl)) {
          console.log(`✅ Found API at ${baseUrl}`);
          return baseUrl;
        }
      } catch (error) {
        console.log(`❌ Port ${port} failed: ${error.message}`);
        // Continue scanning
      }
    }

    console.log('No backend API found during port scanning');
    return null;
  }

  /**
   * Use default API endpoint
   */
  _useDefault() {
    const defaultUrl = `http://${window.location.hostname}:5000/api`;
    console.log(`Using default API URL: ${defaultUrl}`);
    return defaultUrl;
  }

  /**
   * Test if API endpoint is responding
   */
  async _testApiEndpoint(baseUrl) {
    console.group(`🏥 _testApiEndpoint(${baseUrl})`);
    const healthUrl = `${baseUrl}/health`;
    console.log('Testing health endpoint:', healthUrl);

    try {
      console.log('Making axios request with config:', {
        url: healthUrl,
        timeout: 2000,
        validateStatus: 'status < 500'
      });

      const response = await axios.get(healthUrl, {
        timeout: 2000,
        validateStatus: (status) => status < 500 // Accept any status < 500
      });

      console.log('Health check response received:', {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
        data: response.data
      });

      const isHealthy = response.status < 500;
      console.log(`Health check result: ${isHealthy ? 'HEALTHY' : 'UNHEALTHY'} (status ${response.status})`);
      console.groupEnd();
      return isHealthy;
    } catch (error) {
      console.error('Health check failed with exception:', {
        type: error.constructor.name,
        message: error.message,
        code: error.code,
        response: error.response ? {
          status: error.response.status,
          statusText: error.response.statusText,
          data: error.response.data
        } : null,
        request: error.request ? 'Request made but no response' : null
      });
      console.groupEnd();
      return false;
    }
  }

  /**
   * Load configuration from backend
   */
  async _loadConfiguration() {
    if (!this.apiBaseUrl) {
      throw new ConfigurationError('API endpoint not discovered');
    }

    try {
      // For now, use a default configuration
      // In a full implementation, this would fetch from backend
      this.config = this._getDefaultConfiguration();

      // Store the API base URL in config
      this.config.api.baseUrl = this.apiBaseUrl;

    } catch (error) {
      console.warn('Failed to load configuration from backend, using defaults');
      this.config = this._getDefaultConfiguration();
      this.config.api.baseUrl = this.apiBaseUrl;
    }
  }

  /**
   * Get default frontend configuration
   */
  _getDefaultConfiguration() {
    return {
      app: {
        name: 'English Stories',
        version: '1.0.0'
      },
      api: {
        baseUrl: this.apiBaseUrl,
        timeout: 30000,
        retries: 3
      },
      ui: {
        theme: {
          primaryColor: '#2196F3',
          secondaryColor: '#FFC107',
          backgroundColor: '#FAFAFA',
          textColor: '#212121',
          errorColor: '#F44336',
          successColor: '#4CAF50'
        },
        topic: {
          minLength: 2,
          maxLength: 100,
          required: true
        },
        age: {
          minValue: 3,
          maxValue: 99,
          required: true
        },
        animations: {
          enabled: true,
          durationFast: 200,
          durationNormal: 300,
          durationSlow: 500
        }
      },
      features: {
        storyGeneration: true,
        translation: true,
        storyHistory: true,
        darkMode: false
      }
    };
  }

  /**
   * Get configuration value using dot notation
   */
  get(keyPath, defaultValue = null) {
    if (!this.config) {
      console.warn('Configuration not loaded, using default value');
      return defaultValue;
    }

    const keys = keyPath.split('.');
    let value = this.config;

    for (const key of keys) {
      if (value && typeof value === 'object' && key in value) {
        value = value[key];
      } else {
        return defaultValue;
      }
    }

    return value;
  }

  /**
   * Get API base URL
   */
  getApiBaseUrl() {
    return this.apiBaseUrl;
  }

  /**
   * Check if a feature is enabled
   */
  isFeatureEnabled(featureName) {
    return this.get(`features.${featureName}`, false);
  }

  /**
   * Get UI theme configuration
   */
  getTheme() {
    return this.get('ui.theme', {});
  }

  /**
   * Get validation rules for form fields
   */
  getValidationRules(fieldName) {
    return this.get(`ui.${fieldName}`, {});
  }

  /**
   * Get animation settings
   */
  getAnimationSettings() {
    return this.get('ui.animations', {});
  }

  /**
   * Update API base URL (for dynamic discovery)
   */
  updateApiBaseUrl(newBaseUrl) {
    this.apiBaseUrl = newBaseUrl;
    if (this.config) {
      this.config.api.baseUrl = newBaseUrl;
    }
    localStorage.setItem('api_base_url', newBaseUrl);
  }

  /**
   * Refresh configuration from backend
   */
  async refresh() {
    this.initialized = false;
    this.initPromise = null;
    this.config = null;
    return this.initialize();
  }
}

// Global configuration service instance
const configService = new ConfigService();

export default configService;
