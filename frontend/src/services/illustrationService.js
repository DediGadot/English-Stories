/**
 * Frontend Illustration Service - Manages illustration display and fallback logic
 * Handles requests to backend, caching, and fallback illustrations for story scenes
 */

class IllustrationService {
  constructor() {
    this.cache = new Map();
    this.pendingRequests = new Map();
    this.fallbackIllustrations = this.initializeFallbackIllustrations();

    // Configuration
    this.config = {
      enableGeneration: true,
      useCache: true,
      cacheTimeout: 24 * 60 * 60 * 1000, // 24 hours
      requestTimeout: 30000, // 30 seconds
      retryAttempts: 2,
      fallbackDelay: 3000, // Show fallback after 3 seconds
    };
  }

  /**
   * Initialize fallback illustrations for different themes and scenes
   */
  initializeFallbackIllustrations() {
    return {
      adventure: [
        {
          id: 'adventure-1',
          url: '/images/fallback/adventure-treasure.svg',
          description: 'Treasure chest in a magical forest',
          keywords: ['treasure', 'forest', 'adventure', 'magic']
        },
        {
          id: 'adventure-2',
          url: '/images/fallback/adventure-mountain.svg',
          description: 'Mountain adventure with friendly animals',
          keywords: ['mountain', 'animals', 'climbing', 'nature']
        },
        {
          id: 'adventure-3',
          url: '/images/fallback/adventure-ocean.svg',
          description: 'Underwater adventure with sea creatures',
          keywords: ['ocean', 'underwater', 'fish', 'diving']
        },
        {
          id: 'adventure-4',
          url: '/images/fallback/adventure-space.svg',
          description: 'Space adventure with rockets and planets',
          keywords: ['space', 'rocket', 'planets', 'stars']
        }
      ],
      friendship: [
        {
          id: 'friendship-1',
          url: '/images/fallback/friendship-playground.svg',
          description: 'Children playing together in a playground',
          keywords: ['friends', 'playground', 'playing', 'children']
        },
        {
          id: 'friendship-2',
          url: '/images/fallback/friendship-picnic.svg',
          description: 'Friends having a picnic in the park',
          keywords: ['picnic', 'park', 'sharing', 'together']
        }
      ],
      learning: [
        {
          id: 'learning-1',
          url: '/images/fallback/learning-books.svg',
          description: 'Colorful books and learning materials',
          keywords: ['books', 'reading', 'school', 'education']
        },
        {
          id: 'learning-2',
          url: '/images/fallback/learning-science.svg',
          description: 'Fun science experiments and discovery',
          keywords: ['science', 'experiment', 'discovery', 'lab']
        }
      ],
      nature: [
        {
          id: 'nature-1',
          url: '/images/fallback/nature-garden.svg',
          description: 'Beautiful garden with flowers and butterflies',
          keywords: ['garden', 'flowers', 'butterflies', 'plants']
        },
        {
          id: 'nature-2',
          url: '/images/fallback/nature-forest.svg',
          description: 'Peaceful forest with trees and wildlife',
          keywords: ['forest', 'trees', 'animals', 'wildlife']
        }
      ],
      home: [
        {
          id: 'home-1',
          url: '/images/fallback/home-family.svg',
          description: 'Happy family at home',
          keywords: ['family', 'home', 'house', 'together']
        },
        {
          id: 'home-2',
          url: '/images/fallback/home-cozy.svg',
          description: 'Cozy room with books and toys',
          keywords: ['room', 'cozy', 'books', 'toys']
        }
      ],
      animals: [
        {
          id: 'animals-1',
          url: '/images/fallback/animals-farm.svg',
          description: 'Friendly farm animals',
          keywords: ['farm', 'animals', 'cow', 'pig', 'chicken']
        },
        {
          id: 'animals-2',
          url: '/images/fallback/animals-pets.svg',
          description: 'Cute pets playing together',
          keywords: ['pets', 'dog', 'cat', 'playing']
        }
      ],
      general: [
        {
          id: 'general-1',
          url: '/images/fallback/general-rainbow.svg',
          description: 'Bright rainbow with clouds and sun',
          keywords: ['rainbow', 'sun', 'clouds', 'colorful']
        },
        {
          id: 'general-2',
          url: '/images/fallback/general-castle.svg',
          description: 'Magical castle in the clouds',
          keywords: ['castle', 'magic', 'clouds', 'fantasy']
        }
      ]
    };
  }

  /**
   * Get illustration for a story scene
   * @param {Object} scene - Scene object with text and visual_description
   * @param {Object} options - Additional options
   * @returns {Promise<Object>} Illustration data with URL and metadata
   */
  async getSceneIllustration(scene, options = {}) {
    try {
      const {
        storyContext = '',
        ageGroup = 10,
        forceGenerate = false,
        allowFallback = true
      } = options;

      // Generate cache key
      const cacheKey = this.generateCacheKey(scene, storyContext, ageGroup);

      // Check cache first (unless forcing generation)
      if (!forceGenerate && this.config.useCache) {
        const cached = this.getCachedIllustration(cacheKey);
        if (cached) {
          return {
            ...cached,
            source: 'cache',
            cached: true
          };
        }
      }

      // Check if there's already a pending request for this scene
      if (this.pendingRequests.has(cacheKey)) {
        return await this.pendingRequests.get(cacheKey);
      }

      // Start generation request
      const requestPromise = this.requestIllustrationGeneration(scene, {
        storyContext,
        ageGroup,
        allowFallback
      });

      this.pendingRequests.set(cacheKey, requestPromise);

      try {
        const result = await requestPromise;

        // Cache successful result
        if (result && result.url && this.config.useCache) {
          this.cacheIllustration(cacheKey, result);
        }

        return result;

      } finally {
        this.pendingRequests.delete(cacheKey);
      }

    } catch (error) {
      console.error('Error getting scene illustration:', error);

      // Return fallback if allowed
      if (options.allowFallback !== false) {
        return this.getFallbackIllustration(scene);
      }

      throw error;
    }
  }

  /**
   * Request illustration generation from backend
   */
  async requestIllustrationGeneration(scene, options) {
    if (!this.config.enableGeneration) {
      return this.getFallbackIllustration(scene);
    }

    try {
      const requestBody = {
        scene_description: scene.visual_description || scene.text || '',
        story_context: options.storyContext,
        age_group: options.ageGroup,
        scene_number: scene.scene_number
      };

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), this.config.requestTimeout);

      const response = await fetch('/api/illustrations/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody),
        signal: controller.signal
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const result = await response.json();

      if (result.illustration_url) {
        return {
          url: result.illustration_url,
          source: 'generated',
          generated: true,
          provider: result.provider || 'unknown',
          cached: false,
          metadata: {
            prompt: result.prompt,
            generation_time: result.generation_time,
            scene_number: scene.scene_number
          }
        };
      } else {
        // Backend returned success but no URL, use fallback
        console.warn('No illustration URL in backend response');
        return this.getFallbackIllustration(scene);
      }

    } catch (error) {
      console.warn('Illustration generation failed, using fallback:', error.message);

      if (options.allowFallback !== false) {
        return this.getFallbackIllustration(scene);
      }

      throw error;
    }
  }

  /**
   * Get appropriate fallback illustration for a scene
   */
  getFallbackIllustration(scene) {
    try {
      // Analyze scene content to determine best fallback theme
      const theme = this.detectSceneTheme(scene);
      const themeIllustrations = this.fallbackIllustrations[theme] || this.fallbackIllustrations.general;

      // Pick illustration based on scene number or random selection
      const index = scene.scene_number ?
        (scene.scene_number - 1) % themeIllustrations.length :
        Math.floor(Math.random() * themeIllustrations.length);

      const fallback = themeIllustrations[index];

      return {
        url: fallback.url,
        source: 'fallback',
        fallback: true,
        cached: false,
        metadata: {
          fallback_id: fallback.id,
          fallback_description: fallback.description,
          theme: theme,
          scene_number: scene.scene_number
        }
      };

    } catch (error) {
      console.error('Error getting fallback illustration:', error);

      // Ultimate fallback - return a simple placeholder
      return {
        url: '/images/fallback/placeholder.svg',
        source: 'placeholder',
        fallback: true,
        cached: false,
        metadata: {
          error: error.message
        }
      };
    }
  }

  /**
   * Detect the theme of a scene based on its content
   */
  detectSceneTheme(scene) {
    const text = (scene.text || scene.visual_description || '').toLowerCase();
    const keywords = scene.key_vocabulary || [];
    const allText = text + ' ' + keywords.join(' ');

    // Theme detection patterns
    const themePatterns = {
      adventure: /\b(adventure|journey|quest|explore|treasure|mountain|cave|forest|discover)\b/,
      friendship: /\b(friend|together|help|share|play|team|group|companion)\b/,
      learning: /\b(learn|school|book|read|study|teach|classroom|homework|knowledge)\b/,
      nature: /\b(tree|flower|garden|park|forest|butterfly|bird|plant|nature|outdoor)\b/,
      home: /\b(home|house|family|room|kitchen|bedroom|cozy|comfortable|safe)\b/,
      animals: /\b(dog|cat|horse|cow|pig|chicken|animal|pet|farm|zoo|wild)\b/
    };

    // Check each theme pattern
    for (const [theme, pattern] of Object.entries(themePatterns)) {
      if (pattern.test(allText)) {
        return theme;
      }
    }

    return 'general';
  }

  /**
   * Generate cache key for an illustration request
   */
  generateCacheKey(scene, storyContext, ageGroup) {
    const content = (scene.visual_description || scene.text || '').substring(0, 100);
    const context = storyContext.substring(0, 50);
    return `ill_${btoa(content + context + ageGroup).replace(/[^a-zA-Z0-9]/g, '').substring(0, 32)}`;
  }

  /**
   * Get cached illustration if available and not expired
   */
  getCachedIllustration(cacheKey) {
    if (!this.cache.has(cacheKey)) {
      return null;
    }

    const cached = this.cache.get(cacheKey);
    const now = Date.now();

    // Check if cache entry has expired
    if (now - cached.timestamp > this.config.cacheTimeout) {
      this.cache.delete(cacheKey);
      return null;
    }

    return cached.data;
  }

  /**
   * Cache illustration data
   */
  cacheIllustration(cacheKey, illustrationData) {
    this.cache.set(cacheKey, {
      data: illustrationData,
      timestamp: Date.now()
    });

    // Limit cache size (keep last 100 entries)
    if (this.cache.size > 100) {
      const firstKey = this.cache.keys().next().value;
      this.cache.delete(firstKey);
    }
  }

  /**
   * Preload fallback images for better performance
   */
  preloadFallbackImages() {
    const allFallbacks = Object.values(this.fallbackIllustrations).flat();

    allFallbacks.forEach(fallback => {
      const img = new Image();
      img.onload = () => console.log(`Preloaded fallback: ${fallback.id}`);
      img.onerror = () => console.warn(`Failed to preload fallback: ${fallback.id}`);
      img.src = fallback.url;
    });
  }

  /**
   * Get service statistics
   */
  getStats() {
    return {
      cacheSize: this.cache.size,
      pendingRequests: this.pendingRequests.size,
      fallbackThemes: Object.keys(this.fallbackIllustrations).length,
      totalFallbacks: Object.values(this.fallbackIllustrations).reduce((sum, arr) => sum + arr.length, 0),
      config: this.config
    };
  }

  /**
   * Clear cache
   */
  clearCache() {
    this.cache.clear();
    console.log('Illustration cache cleared');
  }

  /**
   * Update configuration
   */
  updateConfig(newConfig) {
    this.config = { ...this.config, ...newConfig };
    console.log('Illustration service config updated:', this.config);
  }
}

// Create and export singleton instance
const illustrationService = new IllustrationService();

export default illustrationService;