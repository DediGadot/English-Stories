/**
 * StorySpark Main JavaScript File
 * Handles UI interactions and backend API communication
 */

// Configuration
const CONFIG = {
    apiBaseUrl: '', // Will be set from backend_port.json
    maxRetries: 3,
    retryDelay: 1000,
    requestTimeout: 180000,
    debug: true // Enable debug logging
};

// Application state
const APP_STATE = {
    selectedTheme: null,
    selectedAge: null,
    selectedLength: 'medium',
    characterName: '',
    isGenerating: false,
    currentStory: null
};

// Translation state for Hebrew word translations
const TRANSLATION_STATE = {
    cache: new Map(), // word -> translation cache
    currentTranslations: new Map(), // DOM element -> original text
    isTranslating: false
};

// DOM elements
const ELEMENTS = {
    themeCards: null,
    ageButtons: null,
    lengthRadios: null,
    characterNameInput: null,
    generateBtn: null,
    loadingSpinner: null,
    generateText: null,
    successMessage: null,
    errorMessage: null,
    errorText: null,
    previewContent: null,
    debugPanel: null,
    debugContent: null,
    debugToggle: null,
    debugShowButton: null
};

/**
 * Debug logging utility
 */
function debugLog(message, data = null) {
    if (CONFIG.debug) {
        const timestamp = new Date().toISOString();
        console.log(`[${timestamp}] ${message}`, data ? data : '');
    }
}

/**
 * Error logging utility
 */
function errorLog(message, error = null) {
    const timestamp = new Date().toISOString();
    console.error(`[${timestamp}] ERROR: ${message}`, error ? error : '');
}

/**
 * Initialize the application
 */
async function initializeApp() {
    try {
        // Get DOM elements
        cacheDOMElements();

        // Set up event listeners
        setupEventListeners();

        // Load backend configuration
        await loadBackendConfig();

        // Initialize UI state
        updateGenerateButtonState();

        console.log('✅ StorySpark initialized successfully');
    } catch (error) {
        console.error('❌ Failed to initialize StorySpark:', error);
        showError('Failed to initialize application. Please refresh the page.');
    }
}

/**
 * Cache DOM elements for better performance
 */
function cacheDOMElements() {
    ELEMENTS.themeCards = document.querySelectorAll('.theme-card');
    ELEMENTS.ageButtons = document.querySelectorAll('.age-btn');
    ELEMENTS.lengthRadios = document.querySelectorAll('input[name="length"]');
    ELEMENTS.characterNameInput = document.getElementById('characterName');
    ELEMENTS.generateBtn = document.getElementById('generateBtn');
    ELEMENTS.loadingSpinner = document.querySelector('.loading-spinner');
    ELEMENTS.generateText = document.querySelector('.generate-text');
    ELEMENTS.successMessage = document.querySelector('.success-message');
    ELEMENTS.errorMessage = document.querySelector('.error-message');
    ELEMENTS.errorText = document.getElementById('errorText');
    ELEMENTS.previewContent = document.getElementById('previewContent');

    // Debug panel elements
    ELEMENTS.debugPanel = document.getElementById('debugPanel');
    ELEMENTS.debugContent = document.getElementById('debugContent');
    ELEMENTS.debugToggle = document.getElementById('debugToggle');
    ELEMENTS.debugShowButton = document.getElementById('debugShowButton');
}

/**
 * Set up all event listeners
 */
function setupEventListeners() {
    // Theme selection
    ELEMENTS.themeCards.forEach(card => {
        card.addEventListener('click', handleThemeSelection);
    });

    // Age selection
    ELEMENTS.ageButtons.forEach(button => {
        button.addEventListener('click', handleAgeSelection);
    });

    // Story length selection
    ELEMENTS.lengthRadios.forEach(radio => {
        radio.addEventListener('change', handleLengthSelection);
    });

    // Character name input
    ELEMENTS.characterNameInput.addEventListener('input', handleCharacterNameInput);

    // Generate button
    ELEMENTS.generateBtn.addEventListener('click', handleGenerateStory);

    // Debug panel controls
    ELEMENTS.debugShowButton.addEventListener('click', showDebugPanel);
    ELEMENTS.debugToggle.addEventListener('click', hideDebugPanel);

    // Translation event listeners - use event delegation for dynamically created story words
    document.addEventListener('dblclick', function(event) {
        if (event.target.classList.contains('story-word')) {
            handleWordDoubleClick(event);
        }
    });

    // Document click to restore all translations to English
    document.addEventListener('click', function(event) {
        // Don't restore if clicking on a story word or its parent elements
        if (!event.target.closest('.story-word')) {
            restoreAllTranslations();
        }
    });

    // Initialize default length selection
    const defaultLength = document.querySelector('input[name="length"]:checked');
    if (defaultLength) {
        APP_STATE.selectedLength = defaultLength.value;
    }
}

/**
 * Load backend configuration from backend_port.json
 */
async function loadBackendConfig() {
    try {
        debugLog('🔄 Loading backend configuration...');

        const response = await fetch('/backend_port.json', {
            cache: 'no-cache',
            headers: {
                'Cache-Control': 'no-cache'
            }
        });

        debugLog('📄 Backend config response status:', response.status);

        if (response.ok) {
            const config = await response.json();
            debugLog('📋 Backend config loaded:', config);

            // Use the same hostname as the frontend is being accessed from
            // This allows the app to work both locally and when accessed remotely
            const currentHost = window.location.hostname;
            const backendPort = config.port || 5000;

            // Check if we're accessing from a different host than the backend
            const backendHost = config.host || currentHost;

            // If backend is bound to 0.0.0.0, use the current frontend host
            // Otherwise, use the backend host from config
            const targetHost = backendHost === '0.0.0.0' ? currentHost : backendHost;

            CONFIG.apiBaseUrl = `http://${targetHost}:${backendPort}/api`;

            debugLog('🔗 Backend API URL configured:', CONFIG.apiBaseUrl);
            debugLog('🌐 Frontend host:', currentHost);
            debugLog('🖥️ Backend host from config:', backendHost);
            debugLog('🎯 Target host (resolved):', targetHost);
            debugLog('🔌 Backend port:', backendPort);

            // Test backend connectivity
            await testBackendConnectivity();

        } else {
            errorLog('Failed to load backend config', `HTTP ${response.status}`);
            // Fallback to default port using current hostname
            const currentHost = window.location.hostname;
            CONFIG.apiBaseUrl = `http://${currentHost}:5000/api`;
            debugLog('⚠️ Using fallback API URL:', CONFIG.apiBaseUrl);
        }
    } catch (error) {
        errorLog('Could not load backend config, using fallback', error);
        const currentHost = window.location.hostname;
        CONFIG.apiBaseUrl = `http://${currentHost}:5000/api`;
        debugLog('🔗 Fallback API URL:', CONFIG.apiBaseUrl);
    }
}

/**
 * Test backend connectivity
 */
async function testBackendConnectivity() {
    try {
        debugLog('🔍 Testing backend connectivity...');

        const healthUrl = `${CONFIG.apiBaseUrl.replace('/api', '')}/api/health`;
        debugLog('📊 Health check URL:', healthUrl);

        const response = await fetch(healthUrl, {
            method: 'GET',
            timeout: 5000
        });

        if (response.ok) {
            const health = await response.json();
            debugLog('✅ Backend health check passed:', health);
        } else {
            errorLog('Backend health check failed', `HTTP ${response.status}`);
        }
    } catch (error) {
        errorLog('Backend connectivity test failed', error);
    }
}

/**
 * Handle theme card selection
 */
function handleThemeSelection(event) {
    // Remove previous selection
    ELEMENTS.themeCards.forEach(card => card.classList.remove('selected'));

    // Add selection to clicked card
    const selectedCard = event.currentTarget;
    selectedCard.classList.add('selected');

    // Update state
    APP_STATE.selectedTheme = selectedCard.dataset.theme;

    // Update UI
    updateGenerateButtonState();
    updatePreview();

    console.log('🎭 Theme selected:', APP_STATE.selectedTheme);
}

/**
 * Handle age button selection
 */
function handleAgeSelection(event) {
    // Remove previous selection
    ELEMENTS.ageButtons.forEach(button => button.classList.remove('selected'));

    // Add selection to clicked button
    const selectedButton = event.currentTarget;
    selectedButton.classList.add('selected');

    // Update state
    APP_STATE.selectedAge = parseInt(selectedButton.dataset.age);

    // Update UI
    updateGenerateButtonState();
    updatePreview();

    console.log('👶 Age selected:', APP_STATE.selectedAge);
}

/**
 * Handle story length selection
 */
function handleLengthSelection(event) {
    APP_STATE.selectedLength = event.target.value;
    console.log('📖 Length selected:', APP_STATE.selectedLength);
}

/**
 * Handle character name input
 */
function handleCharacterNameInput(event) {
    APP_STATE.characterName = event.target.value.trim();
    updateGenerateButtonState();
}

/**
 * Update the generate button state based on current selections
 */
function updateGenerateButtonState() {
    const canGenerate = APP_STATE.selectedTheme &&
                       APP_STATE.selectedAge &&
                       !APP_STATE.isGenerating;

    ELEMENTS.generateBtn.disabled = !canGenerate;
}

/**
 * Update the preview panel based on current selections
 */
function updatePreview() {
    if (!APP_STATE.selectedTheme || !APP_STATE.selectedAge) {
        return;
    }

    const previewHTML = `
        <div class="text-center">
            <div class="w-32 h-32 mx-auto mb-6 bg-gradient-to-br from-coral to-peach rounded-full flex items-center justify-center">
                <span class="text-6xl">${getThemeEmoji(APP_STATE.selectedTheme)}</span>
            </div>
            <h3 class="story-title text-2xl font-bold mb-4">Your ${capitalizeFirst(APP_STATE.selectedTheme)} Adventure</h3>
            <p class="text-gray-600 mb-6">Perfect for age ${APP_STATE.selectedAge}! Click "Create My Story" to begin your magical adventure.</p>
            <div class="space-y-3 text-sm text-gray-600">
                <div class="flex items-center justify-center space-x-2">
                    <span>🎯</span>
                    <span>Age ${APP_STATE.selectedAge} vocabulary</span>
                </div>
                <div class="flex items-center justify-center space-x-2">
                    <span>📏</span>
                    <span>${capitalizeFirst(APP_STATE.selectedLength)} story length</span>
                </div>
                <div class="flex items-center justify-center space-x-2">
                    <span>🎨</span>
                    <span>Beautiful illustrations</span>
                </div>
                <div class="flex items-center justify-center space-x-2">
                    <span>📚</span>
                    <span>Learning vocabulary</span>
                </div>
            </div>
        </div>
    `;

    ELEMENTS.previewContent.innerHTML = previewHTML;
}

/**
 * Get emoji for theme
 */
function getThemeEmoji(theme) {
    const emojis = {
        'fairy-tales': '🏰',
        'space': '🚀',
        'dinosaurs': '🦕',
        'animals': '🐾',
        'robots': '🤖',
        'pirates': '🏴‍☠️'
    };
    return emojis[theme] || '📖';
}

/**
 * Capitalize first letter of string
 */
function capitalizeFirst(str) {
    return str.charAt(0).toUpperCase() + str.slice(1).replace('-', ' ');
}

/**
 * Convert text to clickable words for Hebrew translation
 * Linus approach: Simple, efficient, works every time
 */
function makeTextClickable(text) {
    if (!text || typeof text !== 'string') return text;

    // Split text preserving spaces and punctuation
    const words = text.split(/(\s+)/);

    return words.map((word, index) => {
        // Skip whitespace
        if (/^\s+$/.test(word)) return word;

        // Extract clean word for translation (no punctuation)
        const cleanWord = word.replace(/[^\w'-]/g, '').toLowerCase();

        // Skip very short words or non-words
        if (cleanWord.length < 2) return word;

        // Create clickable word span
        return `<span class="story-word" data-original="${word}" data-clean="${cleanWord}" data-index="${index}" title="Double-click to translate to Hebrew">${word}</span>`;
    }).join('');
}

/**
 * Handle double-click on word for Hebrew translation
 */
async function handleWordDoubleClick(event) {
    const wordElement = event.target;
    const cleanWord = wordElement.dataset.clean;
    const originalText = wordElement.dataset.original;

    if (!cleanWord || cleanWord.length < 2) return;

    // Prevent event bubbling to avoid document click
    event.stopPropagation();

    debugLog(`🔤 Word double-clicked: "${cleanWord}"`);

    // If already translated, restore to English
    if (TRANSLATION_STATE.currentTranslations.has(wordElement)) {
        restoreWordTranslation(wordElement);
        return;
    }

    // Show loading state
    wordElement.classList.add('story-word-loading');
    wordElement.style.opacity = '0.6';

    try {
        const translation = await getHebrewTranslation(cleanWord);
        showInlineTranslation(wordElement, translation, originalText);
        debugLog(`✅ Translation displayed: "${cleanWord}" -> "${translation}"`);
    } catch (error) {
        errorLog(`❌ Translation failed for "${cleanWord}":`, error);
        showTranslationError(wordElement, `Translation failed for "${cleanWord}"`);
    } finally {
        wordElement.classList.remove('story-word-loading');
        wordElement.style.opacity = '1';
    }
}

/**
 * Get Hebrew translation for word using backend API
 */
async function getHebrewTranslation(word) {
    // Check cache first - because we're not idiots
    if (TRANSLATION_STATE.cache.has(word)) {
        debugLog(`📋 Cache hit for word: "${word}"`);
        return TRANSLATION_STATE.cache.get(word);
    }

    debugLog(`🌐 Fetching translation for: "${word}"`);

    const response = await fetch(`${CONFIG.apiBaseUrl}/translate`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ word: word }),
        timeout: CONFIG.requestTimeout
    });

    if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || `HTTP ${response.status}: ${response.statusText}`);
    }

    const result = await response.json();
    const translation = result.translation;

    // Cache the result
    TRANSLATION_STATE.cache.set(word, translation);
    debugLog(`💾 Translation cached: "${word}" -> "${translation}"`);

    return translation;
}

/**
 * Show Hebrew translation inline replacing English word
 */
function showInlineTranslation(wordElement, translation, originalText) {
    // Store original text for restoration
    TRANSLATION_STATE.currentTranslations.set(wordElement, originalText);

    // Replace with Hebrew translation
    wordElement.textContent = translation;
    wordElement.classList.add('story-word-translated');
    wordElement.style.color = '#4F46E5'; // Blue to indicate Hebrew
    wordElement.style.fontWeight = 'bold';
    wordElement.style.direction = 'rtl'; // Right-to-left for Hebrew
    wordElement.title = `Hebrew: ${translation}\nClick to restore: ${originalText}`;
}

/**
 * Restore word from Hebrew back to English
 */
function restoreWordTranslation(wordElement) {
    const originalText = TRANSLATION_STATE.currentTranslations.get(wordElement);
    if (originalText) {
        wordElement.textContent = originalText;
        wordElement.classList.remove('story-word-translated');
        wordElement.style.color = '';
        wordElement.style.fontWeight = '';
        wordElement.style.direction = '';
        wordElement.title = 'Double-click to translate to Hebrew';
        TRANSLATION_STATE.currentTranslations.delete(wordElement);
        debugLog(`🔄 Word restored to English: "${originalText}"`);
    }
}

/**
 * Restore all translated words back to English when clicking outside
 */
function restoreAllTranslations() {
    TRANSLATION_STATE.currentTranslations.forEach((originalText, wordElement) => {
        restoreWordTranslation(wordElement);
    });
    debugLog(`🔄 All translations restored to English`);
}

/**
 * Show translation error message
 */
function showTranslationError(wordElement, message) {
    wordElement.style.color = '#EF4444'; // Red for error
    wordElement.title = message;
    setTimeout(() => {
        wordElement.style.color = '';
        wordElement.title = 'Double-click to translate to Hebrew';
    }, 3000);
}

/**
 * Handle story generation
 */
async function handleGenerateStory() {
    debugLog('🎬 Story generation initiated', {
        isGenerating: APP_STATE.isGenerating,
        selectedTheme: APP_STATE.selectedTheme,
        selectedAge: APP_STATE.selectedAge
    });

    if (APP_STATE.isGenerating || !APP_STATE.selectedTheme || !APP_STATE.selectedAge) {
        debugLog('⚠️ Story generation aborted - preconditions not met');
        return;
    }

    try {
        // Update UI state
        APP_STATE.isGenerating = true;
        debugLog('🔄 Updated isGenerating state to true');

        showLoadingState();
        initializeProgress();
        debugLog('🔄 Loading state displayed with progress tracking');

        hideMessages();
        debugLog('🔄 Messages hidden');

        // Prepare story request
        const storyRequest = {
            topic: APP_STATE.selectedTheme.replace('-', ' '),
            age: APP_STATE.selectedAge
        };

        // Add character name if provided
        if (APP_STATE.characterName) {
            storyRequest.character_name = APP_STATE.characterName;
        }

        debugLog('🚀 Generating story with request:', storyRequest);
        debugLog('📡 API endpoint will be:', `${CONFIG.apiBaseUrl}/stories`);

        // Progress: Start generating
        setTimeout(() => updateProgress(25, 'generating'), 500);

        // Make API request
        const story = await generateStory(storyRequest);

        // Progress: Story received, preparing visuals
        updateProgress(75, 'illustrating');

        // Simulate brief processing time for better UX
        await new Promise(resolve => setTimeout(resolve, 800));

        // Progress: Finalizing
        updateProgress(90, 'finalizing');

        debugLog('📖 Story response received from API:', {
            type: typeof story,
            isNull: story === null,
            isUndefined: story === undefined,
            hasScenes: !!(story && story.scenes),
            sceneCount: story && story.scenes ? story.scenes.length : 0,
            hasTitle: !!(story && story.title),
            keys: story ? Object.keys(story) : [],
            story: story
        });

        // Validate story response
        if (!story) {
            throw new Error('Received null or undefined story response');
        }

        // Update state
        APP_STATE.currentStory = story;
        debugLog('💾 Story saved to APP_STATE.currentStory');

        // Update UI
        debugLog('🎨 About to display story in preview...');

        try {
            showStoryInPreview(story);
            debugLog('✅ showStoryInPreview completed successfully');
        } catch (displayError) {
            errorLog('❌ Error in showStoryInPreview:', displayError);
            throw displayError;
        }

        // Progress: Complete!
        updateProgress(100, null);
        completeStep('finalizing');

        // Brief delay to show completion
        await new Promise(resolve => setTimeout(resolve, 500));

        try {
            showSuccessMessage();
            debugLog('✅ Success message displayed');
        } catch (successError) {
            errorLog('⚠️ Error showing success message:', successError);
            // Don't throw here, story display is more important
        }

        debugLog('✅ Story generation workflow completed successfully');

    } catch (error) {
        errorLog('❌ Story generation failed with error:', {
            name: error.name,
            message: error.message,
            stack: error.stack,
            error: error
        });

        // Show user-friendly error
        const userMessage = error.message || 'Failed to generate story. Please try again.';
        showError(userMessage);

        debugLog('💥 Error details for debugging:', {
            apiBaseUrl: CONFIG.apiBaseUrl,
            selectedTheme: APP_STATE.selectedTheme,
            selectedAge: APP_STATE.selectedAge,
            isGenerating: APP_STATE.isGenerating,
            errorType: typeof error,
            errorConstructor: error.constructor.name
        });

    } finally {
        // Reset UI state
        debugLog('🧹 Cleaning up UI state...');
        APP_STATE.isGenerating = false;
        hideLoadingState();
        resetProgress();
        updateGenerateButtonState();
        debugLog('✅ UI state cleanup completed');
    }
}

/**
 * Generate story via API
 */
async function generateStory(storyRequest) {
    let lastError;

    for (let attempt = 1; attempt <= CONFIG.maxRetries; attempt++) {
        try {
            debugLog(`📡 API request attempt ${attempt}/${CONFIG.maxRetries}`, {
                url: `${CONFIG.apiBaseUrl}/stories`,
                request: storyRequest
            });

            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), CONFIG.requestTimeout);

            const response = await fetch(`${CONFIG.apiBaseUrl}/stories`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(storyRequest),
                signal: controller.signal
            });

            clearTimeout(timeoutId);

            debugLog(`📨 API response received:`, {
                status: response.status,
                statusText: response.statusText,
                headers: Object.fromEntries(response.headers.entries())
            });

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                const errorMessage = errorData.message || `HTTP ${response.status}: ${response.statusText}`;
                errorLog(`API request failed on attempt ${attempt}`, errorMessage);
                throw new Error(errorMessage);
            }

            const story = await response.json();
            debugLog(`📚 Story data parsed successfully:`, {
                hasTitle: !!story.title,
                hasScenes: !!(story.scenes && story.scenes.length),
                sceneCount: story.scenes ? story.scenes.length : 0,
                hasContent: !!story.content
            });
            return story;

        } catch (error) {
            lastError = error;
            errorLog(`⚠️ Attempt ${attempt} failed:`, {
                errorName: error.name,
                errorMessage: error.message,
                attempt: attempt,
                maxRetries: CONFIG.maxRetries,
                apiUrl: `${CONFIG.apiBaseUrl}/stories`,
                requestBody: storyRequest
            });

            // Don't retry on certain errors
            if (error.name === 'AbortError') {
                throw new Error('Request timed out. Please try again.');
            }

            if (error.message.includes('400')) {
                throw error; // Bad request, don't retry
            }

            // Wait before retrying
            if (attempt < CONFIG.maxRetries) {
                await new Promise(resolve => setTimeout(resolve, CONFIG.retryDelay * attempt));
            }
        }
    }

    throw lastError;
}

/**
 * Initialize progress tracking
 */
function initializeProgress() {
    updateProgress(0, 'analyzing');
    activateStep('analyzing');
}

/**
 * Update progress bar and activate next step
 */
function updateProgress(percentage, activeStep) {
    const progressFill = document.getElementById('progressFill');
    const progressPercent = document.getElementById('progressPercent');

    if (progressFill) {
        progressFill.style.width = `${percentage}%`;
    }

    if (progressPercent) {
        progressPercent.textContent = `${percentage}%`;
    }

    if (activeStep) {
        activateStep(activeStep);
    }
}

/**
 * Activate a specific progress step
 */
function activateStep(stepName) {
    // Reset all steps to inactive state
    const allSteps = document.querySelectorAll('.progress-step');
    allSteps.forEach(step => {
        const stepIcon = step.querySelector('.step-icon');
        const stepText = step.querySelector('.step-text');
        const spinner = step.querySelector('.step-spinner');
        const check = step.querySelector('.step-check');

        // Reset to inactive state
        stepIcon.classList.remove('border-white');
        stepIcon.classList.add('border-white', 'border-opacity-50');
        stepText.classList.add('opacity-50');
        spinner.classList.add('hidden');
        check.classList.add('hidden');
    });

    // Activate current step
    const currentStep = document.getElementById(`step-${stepName}`);
    if (currentStep) {
        const stepIcon = currentStep.querySelector('.step-icon');
        const stepText = currentStep.querySelector('.step-text');
        const spinner = currentStep.querySelector('.step-spinner');

        stepIcon.classList.remove('border-opacity-50');
        stepIcon.classList.add('border-white');
        stepText.classList.remove('opacity-50');
        spinner.classList.remove('hidden');
    }

    // Mark previous steps as completed
    const steps = ['analyzing', 'generating', 'illustrating', 'finalizing'];
    const currentIndex = steps.indexOf(stepName);

    for (let i = 0; i < currentIndex; i++) {
        completeStep(steps[i]);
    }
}

/**
 * Mark a step as completed
 */
function completeStep(stepName) {
    const step = document.getElementById(`step-${stepName}`);
    if (step) {
        const stepIcon = step.querySelector('.step-icon');
        const stepText = step.querySelector('.step-text');
        const spinner = step.querySelector('.step-spinner');
        const check = step.querySelector('.step-check');

        // Show as completed
        stepIcon.classList.remove('border-opacity-50');
        stepIcon.classList.add('border-white');
        stepText.classList.remove('opacity-50');
        spinner.classList.add('hidden');
        check.classList.remove('hidden');
    }
}

/**
 * Reset all progress steps
 */
function resetProgress() {
    updateProgress(0, null);

    const allSteps = document.querySelectorAll('.progress-step');
    allSteps.forEach(step => {
        const stepIcon = step.querySelector('.step-icon');
        const stepText = step.querySelector('.step-text');
        const spinner = step.querySelector('.step-spinner');
        const check = step.querySelector('.step-check');

        // Reset to initial state
        stepIcon.classList.remove('border-white');
        stepIcon.classList.add('border-white', 'border-opacity-50');
        stepText.classList.add('opacity-50');
        spinner.classList.add('hidden');
        check.classList.add('hidden');
    });
}

/**
 * Show story in preview panel
 */
function showStoryInPreview(story) {
    debugLog('🎭 Displaying story in preview panel', {
        hasStory: !!story,
        hasScenes: !!(story && story.scenes && story.scenes.length),
        sceneCount: story && story.scenes ? story.scenes.length : 0,
        hasTitle: !!(story && story.title),
        hasContent: !!(story && story.content)
    });

    // Check if we have scenes for storyboard layout
    if (story.scenes && story.scenes.length > 0) {
        debugLog('📋 Using storyboard layout with scenes');
        showStoryInStoryboard(story);
    } else {
        debugLog('📄 Using original layout (no scenes available)');
        // Fallback to original layout if no scenes
        showStoryInOriginalLayout(story);
    }
}

/**
 * Show story in storyboard layout with scenes and illustrations
 */
function showStoryInStoryboard(story) {
    const storyHTML = `
        <div class="storyboard-container">
            <!-- Story Header -->
            <div class="story-header text-center mb-8">
                <div class="w-24 h-24 mx-auto mb-4 bg-gradient-to-br from-coral to-peach rounded-full flex items-center justify-center">
                    <span class="text-4xl">${getThemeEmoji(APP_STATE.selectedTheme)}</span>
                </div>
                <h2 class="story-title text-3xl font-bold mb-3 text-charcoal">${story.title || `Your ${capitalizeFirst(APP_STATE.selectedTheme)} Adventure`}</h2>
                <div class="story-meta flex items-center justify-center space-x-4 text-sm text-gray-600 mb-6">
                    <span class="bg-blue-50 px-3 py-1 rounded-full">👶 Age ${story.age}</span>
                    <span class="bg-green-50 px-3 py-1 rounded-full">📝 ${story.word_count || 0} words</span>
                    <span class="bg-purple-50 px-3 py-1 rounded-full">⏱️ ${story.estimated_reading_time || 1} min read</span>
                    <span class="bg-orange-50 px-3 py-1 rounded-full">🎬 ${story.scenes.length} scenes</span>
                </div>
            </div>

            <!-- Storyboard Grid -->
            <div class="storyboard-grid grid gap-6 mb-8">
                ${story.scenes.map((scene, index) => `
                    <div class="scene-panel bg-white border-2 border-gray-100 rounded-xl overflow-hidden shadow-lg hover:shadow-xl transition-all duration-300 hover:scale-105 relative" data-scene="${scene.scene_number}">
                        <!-- Scene Number Badge -->
                        <div class="scene-badge absolute top-3 left-3 bg-gradient-to-r from-blue-500 to-purple-600 text-white px-3 py-1 rounded-full text-sm font-bold z-10">
                            Scene ${scene.scene_number}
                        </div>

                        <!-- Illustration Panel -->
                        <div class="illustration-box relative h-64 bg-gradient-to-br from-blue-50 to-purple-50 flex items-center justify-center">
                            ${scene.illustration_url ?
                                `<img src="${scene.illustration_url}" alt="Scene ${scene.scene_number} illustration" class="w-full h-full object-cover" loading="lazy" />` :
                                `<div class="illustration-placeholder text-center p-6">
                                    <div class="animate-pulse">
                                        <div class="text-6xl mb-3">🎨</div>
                                        <div class="text-gray-500 font-medium">Creating magical illustration...</div>
                                        <div class="w-full bg-gray-200 rounded-full h-2 mt-3">
                                            <div class="bg-gradient-to-r from-blue-400 to-purple-500 h-2 rounded-full" style="width: ${Math.random() * 70 + 30}%"></div>
                                        </div>
                                    </div>
                                </div>`
                            }
                        </div>

                        <!-- Text Panel -->
                        <div class="scene-content p-6">
                            <p class="scene-text text-gray-800 leading-relaxed text-base mb-4">${makeTextClickable(scene.text)}</p>

                            <!-- Vocabulary Highlights -->
                            ${scene.key_vocabulary && scene.key_vocabulary.length > 0 ? `
                                <div class="scene-vocabulary">
                                    <h5 class="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Key Words</h5>
                                    <div class="flex flex-wrap gap-2">
                                        ${scene.key_vocabulary.map(word =>
                                            `<span class="vocab-chip bg-gradient-to-r from-yellow-200 to-yellow-300 text-yellow-800 px-2 py-1 rounded-full text-xs font-medium">${word}</span>`
                                        ).join('')}
                                    </div>
                                </div>
                            ` : ''}
                        </div>
                    </div>
                `).join('')}
            </div>

            <!-- Complete Vocabulary Section -->
            ${story.vocabulary_words && story.vocabulary_words.length > 0 ? `
                <div class="vocabulary-section bg-gradient-to-r from-yellow-50 to-orange-50 rounded-xl p-6 border-2 border-yellow-200">
                    <h4 class="font-bold text-xl mb-4 text-gray-800 flex items-center">
                        <span class="text-2xl mr-2">📚</span>
                        Complete Vocabulary List
                    </h4>
                    <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                        ${story.vocabulary_words.map(word => `
                            <div class="bg-white px-4 py-3 rounded-lg shadow-sm border border-yellow-300">
                                <span class="font-semibold text-gray-800">${word.english || word}</span>
                                ${word.hebrew ? `<div class="text-gray-600 text-sm mt-1">${word.hebrew}</div>` : ''}
                            </div>
                        `).join('')}
                    </div>
                </div>
            ` : ''}
        </div>
    `;

    debugLog('🖼️ About to insert storyboard HTML into preview content', {
        previewContentExists: !!ELEMENTS.previewContent,
        previewContentElement: ELEMENTS.previewContent,
        htmlLength: storyHTML.length,
        htmlPreview: storyHTML.substring(0, 200) + '...'
    });

    if (!ELEMENTS.previewContent) {
        errorLog('❌ ELEMENTS.previewContent is null or undefined');
        throw new Error('Preview content element not found');
    }

    try {
        ELEMENTS.previewContent.innerHTML = storyHTML;
        debugLog('✅ Storyboard HTML inserted successfully', {
            newInnerHTMLLength: ELEMENTS.previewContent.innerHTML.length,
            childElementCount: ELEMENTS.previewContent.childElementCount
        });
    } catch (htmlError) {
        errorLog('❌ Error setting innerHTML:', htmlError);
        throw htmlError;
    }

    // Start progressive illustration loading for scenes without illustrations
    startProgressiveIllustrationLoading(story);
}

/**
 * Start progressive loading of illustrations for scenes that don't have them yet
 */
function startProgressiveIllustrationLoading(story) {
    if (!story.scenes || story.scenes.length === 0) return;

    // Find scenes without illustrations
    const scenesNeedingIllustrations = story.scenes.filter(scene => !scene.illustration_url);

    if (scenesNeedingIllustrations.length === 0) {
        console.log('✅ All scenes already have illustrations');
        return;
    }

    console.log(`🎨 Starting progressive loading for ${scenesNeedingIllustrations.length} scenes`);

    // Configuration for progressive loading
    const LOADING_CONFIG = {
        checkInterval: 3000, // Check every 3 seconds
        maxAttempts: 20, // Max 20 attempts (1 minute total)
        timeoutPerScene: 60000 // 60 seconds timeout per scene
    };

    let attempts = 0;

    const checkIllustrations = async () => {
        attempts++;

        try {
            // Fetch updated story data from backend
            const response = await fetch(`${CONFIG.apiBaseUrl}/stories/${story.id}`);
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}: ${response.statusText}`);
            }

            const updatedStory = await response.json();
            let illustrationsUpdated = false;

            // Check each scene for new illustrations
            for (const scene of scenesNeedingIllustrations) {
                const updatedScene = updatedStory.scenes?.find(s => s.scene_number === scene.scene_number);

                if (updatedScene && updatedScene.illustration_url && !scene.illustration_url) {
                    // New illustration available!
                    console.log(`🎨 Illustration ready for scene ${scene.scene_number}: ${updatedScene.illustration_url}`);

                    // Update scene data
                    scene.illustration_url = updatedScene.illustration_url;

                    // Update UI for this specific scene
                    updateSceneIllustration(scene.scene_number, updatedScene.illustration_url);
                    illustrationsUpdated = true;
                }
            }

            // Remove scenes that now have illustrations from the pending list
            const stillPendingScenes = scenesNeedingIllustrations.filter(scene => !scene.illustration_url);
            scenesNeedingIllustrations.length = 0;
            scenesNeedingIllustrations.push(...stillPendingScenes);

            // Continue checking if there are still pending scenes and we haven't exceeded max attempts
            if (scenesNeedingIllustrations.length > 0 && attempts < LOADING_CONFIG.maxAttempts) {
                setTimeout(checkIllustrations, LOADING_CONFIG.checkInterval);
            } else if (scenesNeedingIllustrations.length === 0) {
                console.log('✅ All illustrations loaded successfully');
            } else {
                console.log(`⏰ Progressive loading timeout after ${attempts} attempts`);
                // Mark remaining scenes as failed
                scenesNeedingIllustrations.forEach(scene => {
                    markSceneIllustrationFailed(scene.scene_number);
                });
            }

        } catch (error) {
            console.error(`❌ Error checking illustrations (attempt ${attempts}):`, error);

            // Continue trying unless we've exceeded max attempts
            if (attempts < LOADING_CONFIG.maxAttempts) {
                setTimeout(checkIllustrations, LOADING_CONFIG.checkInterval);
            } else {
                console.log('❌ Progressive loading failed after max attempts');
                // Mark all remaining scenes as failed
                scenesNeedingIllustrations.forEach(scene => {
                    markSceneIllustrationFailed(scene.scene_number);
                });
            }
        }
    };

    // Start the progressive loading process
    setTimeout(checkIllustrations, LOADING_CONFIG.checkInterval);
}

/**
 * Update illustration for a specific scene
 */
function updateSceneIllustration(sceneNumber, illustrationUrl) {
    const scenePanel = document.querySelector(`[data-scene="${sceneNumber}"]`);
    if (!scenePanel) return;

    const illustrationBox = scenePanel.querySelector('.illustration-box');
    if (!illustrationBox) return;

    // Create new image element with fade-in animation
    const img = document.createElement('img');
    img.src = illustrationUrl;
    img.alt = `Scene ${sceneNumber} illustration`;
    img.className = 'w-full h-full object-cover opacity-0 transition-opacity duration-500';
    img.loading = 'lazy';

    // Add success animation
    img.onload = () => {
        // Remove placeholder and show image with fade-in
        illustrationBox.innerHTML = '';
        illustrationBox.appendChild(img);

        // Trigger fade-in
        setTimeout(() => {
            img.classList.remove('opacity-0');
            img.classList.add('opacity-100');
        }, 50);

        // Add success indicator briefly
        const successBadge = document.createElement('div');
        successBadge.className = 'absolute top-3 right-3 bg-green-500 text-white px-2 py-1 rounded-full text-xs font-bold z-20 animate-pulse';
        successBadge.textContent = '✓ Loaded';
        illustrationBox.appendChild(successBadge);

        // Remove success badge after 2 seconds
        setTimeout(() => {
            if (successBadge.parentNode) {
                successBadge.remove();
            }
        }, 2000);

        console.log(`✅ Scene ${sceneNumber} illustration loaded and displayed`);
    };

    // Handle loading errors
    img.onerror = () => {
        console.error(`❌ Failed to load illustration for scene ${sceneNumber}`);
        markSceneIllustrationFailed(sceneNumber);
    };
}

/**
 * Mark scene illustration as failed and show error state
 */
function markSceneIllustrationFailed(sceneNumber) {
    const scenePanel = document.querySelector(`[data-scene="${sceneNumber}"]`);
    if (!scenePanel) return;

    const illustrationBox = scenePanel.querySelector('.illustration-box');
    if (!illustrationBox) return;

    // Replace placeholder with error state
    illustrationBox.innerHTML = `
        <div class="illustration-error text-center p-6">
            <div class="text-4xl mb-3 text-gray-400">🎭</div>
            <div class="text-gray-500 font-medium text-sm">Illustration unavailable</div>
            <div class="text-gray-400 text-xs mt-1">Story continues without image</div>
        </div>
    `;

    console.log(`❌ Scene ${sceneNumber} illustration marked as failed`);
}

/**
 * Show story in original layout (fallback)
 */
function showStoryInOriginalLayout(story) {
    debugLog('📄 Creating original layout HTML for story', {
        hasTitle: !!story.title,
        hasContent: !!(story.content || story.englishText),
        hasVocabulary: !!(story.vocabulary_words && story.vocabulary_words.length)
    });

    const storyHTML = `
        <div class="story-display">
            <div class="text-center mb-6">
                <div class="w-24 h-24 mx-auto mb-4 bg-gradient-to-br from-coral to-peach rounded-full flex items-center justify-center">
                    <span class="text-4xl">${getThemeEmoji(APP_STATE.selectedTheme)}</span>
                </div>
                <h3 class="story-title text-2xl font-bold mb-2">${story.title || `Your ${capitalizeFirst(APP_STATE.selectedTheme)} Adventure`}</h3>
                <div class="flex items-center justify-center space-x-4 text-sm text-gray-600 mb-4">
                    <span>👶 Age ${story.age}</span>
                    <span>📝 ${story.word_count || story.wordCount || 0} words</span>
                    <span>⏱️ ${story.estimated_reading_time || 1} min read</span>
                </div>
            </div>

            <div class="story-content bg-gray-50 rounded-xl p-6 mb-6">
                <p class="text-gray-800 leading-relaxed text-lg">${makeTextClickable(story.content || story.englishText || 'Story content not available')}</p>
            </div>

            ${story.vocabulary_words && story.vocabulary_words.length > 0 ? `
                <div class="vocabulary-section">
                    <h4 class="font-bold text-lg mb-3 text-charcoal">📚 New Words to Learn</h4>
                    <div class="grid grid-cols-2 gap-2">
                        ${story.vocabulary_words.map(word => `
                            <div class="bg-yellow-50 px-3 py-2 rounded-lg text-sm">
                                <span class="font-semibold">${word.english || word}</span>
                                ${word.hebrew ? `<span class="text-gray-600"> - ${word.hebrew}</span>` : ''}
                            </div>
                        `).join('')}
                    </div>
                </div>
            ` : ''}
        </div>
    `;

    debugLog('📝 About to insert original layout HTML into preview content', {
        previewContentExists: !!ELEMENTS.previewContent,
        htmlLength: storyHTML.length,
        htmlPreview: storyHTML.substring(0, 200) + '...'
    });

    if (!ELEMENTS.previewContent) {
        errorLog('❌ ELEMENTS.previewContent is null or undefined in original layout');
        throw new Error('Preview content element not found in original layout');
    }

    try {
        ELEMENTS.previewContent.innerHTML = storyHTML;
        debugLog('✅ Original layout HTML inserted successfully', {
            newInnerHTMLLength: ELEMENTS.previewContent.innerHTML.length,
            childElementCount: ELEMENTS.previewContent.childElementCount
        });
    } catch (htmlError) {
        errorLog('❌ Error setting innerHTML in original layout:', htmlError);
        throw htmlError;
    }
}

/**
 * Show loading state
 */
function showLoadingState() {
    ELEMENTS.generateText.style.display = 'none';
    ELEMENTS.loadingSpinner.style.display = 'inline-flex';
    ELEMENTS.generateBtn.disabled = true;
}

/**
 * Hide loading state
 */
function hideLoadingState() {
    ELEMENTS.generateText.style.display = 'inline';
    ELEMENTS.loadingSpinner.style.display = 'none';
}

/**
 * Show success message
 */
function showSuccessMessage() {
    if (!ELEMENTS.successMessage) {
        console.log('🎉', 'Story created!');
        return;
    }

    ELEMENTS.successMessage.style.display = 'block';
    setTimeout(() => {
        if (ELEMENTS.successMessage) {
            ELEMENTS.successMessage.style.display = 'none';
        }
    }, 5000);
}

/**
 * Show error message
 */
function showError(message) {
    if (ELEMENTS.errorText) {
        ELEMENTS.errorText.textContent = message;
    }

    if (ELEMENTS.errorMessage) {
        ELEMENTS.errorMessage.style.display = 'block';
        setTimeout(() => {
            if (ELEMENTS.errorMessage) {
                ELEMENTS.errorMessage.style.display = 'none';
            }
        }, 8000);
    } else {
        console.error('❌', message);
    }
}

/**
 * Hide all messages
 */
function hideMessages() {
    if (ELEMENTS.successMessage) {
        ELEMENTS.successMessage.style.display = 'none';
    }

    if (ELEMENTS.errorMessage) {
        ELEMENTS.errorMessage.style.display = 'none';
    }
}

/**
 * Test API connectivity
 */
async function testApiConnection() {
    try {
        const response = await fetch(`${CONFIG.apiBaseUrl}/health`, {
            method: 'GET',
            timeout: 5000
        });

        if (response.ok) {
            console.log('✅ API connection successful');
            return true;
        } else {
            console.warn('⚠️ API health check failed:', response.status);
            return false;
        }
    } catch (error) {
        console.warn('⚠️ API connection test failed:', error);
        return false;
    }
}

/**
 * Show debug panel
 */
function showDebugPanel() {
    ELEMENTS.debugPanel.classList.remove('hidden');
    ELEMENTS.debugShowButton.classList.add('hidden');
    updateDebugInfo();
}

/**
 * Hide debug panel
 */
function hideDebugPanel() {
    ELEMENTS.debugPanel.classList.add('hidden');
    ELEMENTS.debugShowButton.classList.remove('hidden');
}

/**
 * Update debug information
 */
function updateDebugInfo() {
    const debugInfo = {
        timestamp: new Date().toISOString(),
        config: {
            apiBaseUrl: CONFIG.apiBaseUrl,
            debug: CONFIG.debug,
            maxRetries: CONFIG.maxRetries
        },
        state: {
            selectedTheme: APP_STATE.selectedTheme,
            selectedAge: APP_STATE.selectedAge,
            selectedLength: APP_STATE.selectedLength,
            characterName: APP_STATE.characterName,
            isGenerating: APP_STATE.isGenerating,
            hasCurrentStory: !!APP_STATE.currentStory
        },
        browser: {
            userAgent: navigator.userAgent,
            hostname: window.location.hostname,
            port: window.location.port,
            protocol: window.location.protocol
        }
    };

    const debugHTML = `
        <div class="space-y-2">
            <div>
                <span class="text-blue-400">API URL:</span>
                <span class="text-white">${debugInfo.config.apiBaseUrl}</span>
            </div>
            <div>
                <span class="text-blue-400">Theme:</span>
                <span class="text-white">${debugInfo.state.selectedTheme || 'None'}</span>
            </div>
            <div>
                <span class="text-blue-400">Age:</span>
                <span class="text-white">${debugInfo.state.selectedAge || 'None'}</span>
            </div>
            <div>
                <span class="text-blue-400">Status:</span>
                <span class="text-white">${debugInfo.state.isGenerating ? 'Generating...' : 'Ready'}</span>
            </div>
            <div>
                <span class="text-blue-400">Story:</span>
                <span class="text-white">${debugInfo.state.hasCurrentStory ? 'Loaded' : 'None'}</span>
            </div>
            <div class="pt-2">
                <button onclick="testAPI()" class="bg-blue-600 text-white px-2 py-1 rounded text-xs hover:bg-blue-500">
                    Test API
                </button>
                <button onclick="clearLogs()" class="bg-red-600 text-white px-2 py-1 rounded text-xs hover:bg-red-500 ml-2">
                    Clear Logs
                </button>
            </div>
        </div>
    `;

    ELEMENTS.debugContent.innerHTML = debugHTML;
}

/**
 * Test API connectivity
 */
async function testAPI() {
    debugLog('🧪 Manual API test initiated');
    try {
        const healthUrl = `${CONFIG.apiBaseUrl.replace('/api', '')}/api/health`;
        const response = await fetch(healthUrl);
        const data = await response.json();

        if (response.ok) {
            debugLog('✅ API test successful', data);
            alert('✅ API test successful!\nCheck console for details.');
        } else {
            errorLog('❌ API test failed', `HTTP ${response.status}`);
            alert('❌ API test failed!\nCheck console for details.');
        }
    } catch (error) {
        errorLog('❌ API test error', error);
        alert('❌ API test error!\nCheck console for details.');
    }
    updateDebugInfo();
}

/**
 * Clear console logs
 */
function clearLogs() {
    console.clear();
    debugLog('🧹 Console logs cleared');
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', initializeApp);

// Export for testing
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        APP_STATE,
        CONFIG,
        generateStory,
        testApiConnection,
        capitalizeFirst,
        getThemeEmoji
    };
}
