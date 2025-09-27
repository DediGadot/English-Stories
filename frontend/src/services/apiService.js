/**
 * API Service
 *
 * Centralized API communication with configuration-driven endpoints,
 * error handling, retries, and response caching.
 */

import axios from 'axios';
import configService from './configService';

class APIError extends Error {
  constructor(message, status, data) {
    super(message);
    this.name = 'APIError';
    this.status = status;
    this.data = data;
  }
}

class ApiService {
  constructor() {
    this.client = null;
    this.requestCache = new Map();
    this.initialized = false;
  }

  /**
   * Initialize API service with configuration
   */
  async initialize() {
    if (this.initialized) {
      return;
    }

    // Ensure configuration is loaded
    await configService.initialize();

    const baseURL = configService.getApiBaseUrl();
    const timeout = configService.get('api.timeout', 30000);

    this.client = axios.create({
      baseURL,
      timeout,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    this._setupInterceptors();
    this.initialized = true;

    console.log(`API service initialized with base URL: ${baseURL}`);
  }

  /**
   * Setup request and response interceptors
   */
  _setupInterceptors() {
    // Request interceptor
    this.client.interceptors.request.use(
      (config) => {
        console.debug(`API Request: ${config.method?.toUpperCase()} ${config.url}`);
        return config;
      },
      (error) => {
        console.error('API Request Error:', error);
        return Promise.reject(error);
      }
    );

    // Response interceptor
    this.client.interceptors.response.use(
      (response) => {
        console.debug(`API Response: ${response.status} ${response.config.url}`);
        return response;
      },
      async (error) => {
        const originalRequest = error.config;

        // Handle specific error cases
        if (error.response) {
          const { status, data } = error.response;

          // Rate limiting - wait and retry
          if (status === 429 && !originalRequest._retry) {
            originalRequest._retry = true;
            const retryAfter = error.response.headers['retry-after'] || 5;
            console.warn(`Rate limited, retrying after ${retryAfter} seconds`);

            await this._delay(retryAfter * 1000);
            return this.client(originalRequest);
          }

          // Service unavailable - try to reconnect
          if (status === 503 && !originalRequest._retry) {
            originalRequest._retry = true;
            console.warn('Service unavailable, retrying...');

            await this._delay(2000);
            return this.client(originalRequest);
          }

          // Create detailed error
          const apiError = new APIError(
            data?.message || data?.error || 'API request failed',
            status,
            data
          );

          console.error(`API Error: ${status} ${error.config.url}`, data);
          throw apiError;

        } else if (error.request) {
          // Network error - try to rediscover API endpoint
          console.error('Network error, attempting to rediscover API endpoint');

          if (!originalRequest._networkRetry) {
            originalRequest._networkRetry = true;

            try {
              await this._rediscoverApiEndpoint();
              return this.client(originalRequest);
            } catch (rediscoverError) {
              console.error('Failed to rediscover API endpoint:', rediscoverError);
            }
          }

          throw new APIError('Network error - unable to connect to server', 0, null);
        } else {
          console.error('API Setup Error:', error);
          throw new APIError('Request setup error', 0, null);
        }
      }
    );
  }

  /**
   * Rediscover API endpoint if connection fails
   */
  async _rediscoverApiEndpoint() {
    console.log('Rediscovering API endpoint...');

    // Force configuration refresh
    await configService.refresh();

    // Update axios client base URL
    const newBaseURL = configService.getApiBaseUrl();
    this.client.defaults.baseURL = newBaseURL;

    console.log(`API endpoint updated to: ${newBaseURL}`);
  }

  /**
   * Delay utility for retries
   */
  _delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Execute request with retries
   */
  async _executeWithRetry(requestConfig, retries = null) {
    if (!this.initialized) {
      await this.initialize();
    }

    const maxRetries = retries ?? configService.get('api.retries', 3);
    let lastError;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const response = await this.client(requestConfig);
        return response.data;
      } catch (error) {
        lastError = error;

        // Don't retry certain errors
        if (error instanceof APIError) {
          if (error.status === 400 || error.status === 401 || error.status === 404) {
            throw error;
          }
        }

        // Last attempt
        if (attempt === maxRetries) {
          break;
        }

        // Calculate backoff delay
        const backoffDelay = Math.min(1000 * Math.pow(2, attempt), 10000);
        console.warn(`Request failed (attempt ${attempt + 1}/${maxRetries + 1}), retrying in ${backoffDelay}ms`);

        await this._delay(backoffDelay);
      }
    }

    throw lastError;
  }

  /**
   * Generate cache key for request
   */
  _getCacheKey(method, url, params) {
    return `${method}:${url}:${JSON.stringify(params || {})}`;
  }

  /**
   * Get cached response if available and valid
   */
  _getCachedResponse(cacheKey, ttl = 60000) {
    const cached = this.requestCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < ttl) {
      console.debug('Using cached response for:', cacheKey);
      return cached.data;
    }
    return null;
  }

  /**
   * Cache response
   */
  _setCachedResponse(cacheKey, data) {
    this.requestCache.set(cacheKey, {
      data,
      timestamp: Date.now()
    });

    // Clean up old cache entries
    if (this.requestCache.size > 100) {
      const entries = Array.from(this.requestCache.entries());
      entries.sort((a, b) => a[1].timestamp - b[1].timestamp);

      // Remove oldest 20 entries
      for (let i = 0; i < 20; i++) {
        this.requestCache.delete(entries[i][0]);
      }
    }
  }

  // Story API methods

  /**
   * Generate a new story
   */
  async generateStory(topic, age) {
    const data = await this._executeWithRetry({
      method: 'POST',
      url: '/stories',
      data: { topic, age }
    });

    return data;
  }

  /**
   * Get a specific story by ID
   */
  async getStory(storyId, useCache = true) {
    const cacheKey = this._getCacheKey('GET', `/stories/${storyId}`);

    if (useCache) {
      const cached = this._getCachedResponse(cacheKey);
      if (cached) return cached;
    }

    const data = await this._executeWithRetry({
      method: 'GET',
      url: `/stories/${storyId}`
    });

    if (useCache) {
      this._setCachedResponse(cacheKey, data);
    }

    return data;
  }

  /**
   * List stories with pagination and filtering
   */
  async listStories(options = {}) {
    const {
      page = 1,
      limit = 20,
      age = null,
      topic = null,
      useCache = true
    } = options;

    const params = { page, limit };
    if (age !== null) params.age = age;
    if (topic) params.topic = topic;

    const cacheKey = this._getCacheKey('GET', '/stories', params);

    if (useCache) {
      const cached = this._getCachedResponse(cacheKey, 30000); // 30 second cache
      if (cached) return cached;
    }

    const data = await this._executeWithRetry({
      method: 'GET',
      url: '/stories',
      params
    });

    if (useCache) {
      this._setCachedResponse(cacheKey, data);
    }

    return data;
  }

  /**
   * Delete a story
   */
  async deleteStory(storyId) {
    const data = await this._executeWithRetry({
      method: 'DELETE',
      url: `/stories/${storyId}`
    });

    // Clear related cache entries
    for (const key of this.requestCache.keys()) {
      if (key.includes('/stories')) {
        this.requestCache.delete(key);
      }
    }

    return data;
  }

  // Translation API methods

  /**
   * Translate a word
   */
  async translateWord(word, storyId = null) {
    // Check cache first for translations
    const cacheKey = this._getCacheKey('POST', '/translate', { word: word.toLowerCase() });
    const cached = this._getCachedResponse(cacheKey, 300000); // 5 minute cache
    if (cached) {
      return { ...cached, cached: true };
    }

    const data = await this._executeWithRetry({
      method: 'POST',
      url: '/translate',
      data: { word, story_id: storyId }
    });

    // Cache successful translations
    this._setCachedResponse(cacheKey, data);

    return data;
  }

  /**
   * List cached translations
   */
  async listTranslations(options = {}) {
    const {
      page = 1,
      limit = 20,
      word = null,
      storyId = null
    } = options;

    const params = { page, limit };
    if (word) params.word = word;
    if (storyId) params.story_id = storyId;

    const data = await this._executeWithRetry({
      method: 'GET',
      url: '/translations',
      params
    });

    return data;
  }

  // Health and monitoring methods

  /**
   * Check API health
   */
  async checkHealth() {
    const data = await this._executeWithRetry({
      method: 'GET',
      url: '/health'
    }, 1); // Only 1 retry for health checks

    return data;
  }

  /**
   * Get detailed health information
   */
  async getDetailedHealth() {
    const data = await this._executeWithRetry({
      method: 'GET',
      url: '/health/detailed'
    }, 1);

    return data;
  }

  /**
   * Clear request cache
   */
  clearCache() {
    this.requestCache.clear();
    console.log('API request cache cleared');
  }

  /**
   * Get cache statistics
   */
  getCacheStats() {
    return {
      size: this.requestCache.size,
      keys: Array.from(this.requestCache.keys())
    };
  }
}

// Global API service instance
const apiService = new ApiService();

export default apiService;