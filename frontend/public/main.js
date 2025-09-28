/**
 * StorySpark Main JavaScript File
 * Handles UI interactions and backend API communication
 */

// Configuration
const CONFIG = {
    apiBaseUrl: '', // Will be set from backend_port.json
    maxRetries: 3,
    retryDelay: 1000,
    requestTimeout: 30000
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
    previewContent: null
};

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
        const response = await fetch('/backend_port.json');
        if (response.ok) {
            const config = await response.json();

            // Use the same hostname as the frontend is being accessed from
            // This allows the app to work both locally and when accessed remotely
            const currentHost = window.location.hostname;
            const backendPort = config.port || 5000;

            CONFIG.apiBaseUrl = `http://${currentHost}:${backendPort}/api`;
            console.log('🔗 Backend API URL:', CONFIG.apiBaseUrl);
            console.log('🌐 Frontend host:', currentHost, 'Backend port:', backendPort);
        } else {
            // Fallback to default port using current hostname
            const currentHost = window.location.hostname;
            CONFIG.apiBaseUrl = `http://${currentHost}:5000/api`;
            console.warn('⚠️ Using fallback API URL:', CONFIG.apiBaseUrl);
        }
    } catch (error) {
        console.warn('⚠️ Could not load backend config, using fallback:', error);
        const currentHost = window.location.hostname;
        CONFIG.apiBaseUrl = `http://${currentHost}:5000/api`;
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
 * Handle story generation
 */
async function handleGenerateStory() {
    if (APP_STATE.isGenerating || !APP_STATE.selectedTheme || !APP_STATE.selectedAge) {
        return;
    }

    try {
        // Update UI state
        APP_STATE.isGenerating = true;
        showLoadingState();
        hideMessages();

        // Prepare story request
        const storyRequest = {
            topic: APP_STATE.selectedTheme.replace('-', ' '),
            age: APP_STATE.selectedAge
        };

        // Add character name if provided
        if (APP_STATE.characterName) {
            storyRequest.character_name = APP_STATE.characterName;
        }

        console.log('🚀 Generating story:', storyRequest);

        // Make API request
        const story = await generateStory(storyRequest);

        // Update state
        APP_STATE.currentStory = story;

        // Update UI
        showStoryInPreview(story);
        showSuccessMessage();

        console.log('✅ Story generated successfully');

    } catch (error) {
        console.error('❌ Story generation failed:', error);
        showError(error.message || 'Failed to generate story. Please try again.');
    } finally {
        // Reset UI state
        APP_STATE.isGenerating = false;
        hideLoadingState();
        updateGenerateButtonState();
    }
}

/**
 * Generate story via API
 */
async function generateStory(storyRequest) {
    let lastError;

    for (let attempt = 1; attempt <= CONFIG.maxRetries; attempt++) {
        try {
            console.log(`📡 API request attempt ${attempt}/${CONFIG.maxRetries}`);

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

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                throw new Error(errorData.message || `HTTP ${response.status}: ${response.statusText}`);
            }

            const story = await response.json();
            return story;

        } catch (error) {
            lastError = error;
            console.warn(`⚠️ Attempt ${attempt} failed:`, error.message);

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
 * Show story in preview panel
 */
function showStoryInPreview(story) {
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
                <p class="text-gray-800 leading-relaxed text-lg">${story.content || story.englishText || 'Story content not available'}</p>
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

    ELEMENTS.previewContent.innerHTML = storyHTML;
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
    ELEMENTS.successMessage.style.display = 'block';
    setTimeout(() => {
        ELEMENTS.successMessage.style.display = 'none';
    }, 5000);
}

/**
 * Show error message
 */
function showError(message) {
    ELEMENTS.errorText.textContent = message;
    ELEMENTS.errorMessage.style.display = 'block';
    setTimeout(() => {
        ELEMENTS.errorMessage.style.display = 'none';
    }, 8000);
}

/**
 * Hide all messages
 */
function hideMessages() {
    ELEMENTS.successMessage.style.display = 'none';
    ELEMENTS.errorMessage.style.display = 'none';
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