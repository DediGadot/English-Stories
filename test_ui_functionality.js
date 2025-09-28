/**
 * UI Functionality Test for StorySpark
 * Tests the JavaScript functionality by simulating DOM interactions
 */

const fs = require('fs');
const { JSDOM } = require('jsdom');

// Mock fetch for testing
global.fetch = async (url, options) => {
    if (url.includes('/backend_port.json')) {
        return {
            ok: true,
            json: async () => ({ port: 5010 })
        };
    }

    if (url.includes('/api/stories') && options?.method === 'POST') {
        return {
            ok: true,
            json: async () => ({
                id: 1,
                title: "Test Robot Adventure",
                content: "Once upon a time, there was a friendly robot named Beep who loved to explore...",
                age: 7,
                topic: "robots",
                word_count: 150,
                vocabulary_words: [
                    { english: "robot", hebrew: "רובוט" },
                    { english: "adventure", hebrew: "הרפתקה" }
                ]
            })
        };
    }

    throw new Error(`Unmocked fetch: ${url}`);
};

/**
 * Load HTML and JS for testing
 */
async function setupTestEnvironment() {
    // Read the HTML file
    const htmlContent = fs.readFileSync('/home/fiod/english-stories/frontend/public/index.html', 'utf8');

    // Create DOM
    const dom = new JSDOM(htmlContent, {
        runScripts: 'dangerously',
        resources: 'usable',
        url: 'http://localhost:8080'
    });

    global.window = dom.window;
    global.document = dom.window.document;
    global.console = console;

    // Add main.js functionality by reading and evaluating it
    const jsContent = fs.readFileSync('/home/fiod/english-stories/frontend/public/main.js', 'utf8');

    // Execute the JavaScript in the DOM context
    const script = dom.window.document.createElement('script');
    script.textContent = jsContent;
    dom.window.document.head.appendChild(script);

    // Wait for initialization
    await new Promise(resolve => setTimeout(resolve, 100));

    return dom;
}

/**
 * Test theme selection functionality
 */
function testThemeSelection(dom) {
    const themeCards = dom.window.document.querySelectorAll('.theme-card');
    const robotTheme = Array.from(themeCards).find(card => card.dataset.theme === 'robots');

    if (!robotTheme) {
        throw new Error('Robot theme card not found');
    }

    // Simulate click
    robotTheme.click();

    // Check if selected class is added
    if (!robotTheme.classList.contains('selected')) {
        throw new Error('Theme card should have selected class after click');
    }

    // Check if other themes are deselected
    const otherThemes = Array.from(themeCards).filter(card => card !== robotTheme);
    if (otherThemes.some(card => card.classList.contains('selected'))) {
        throw new Error('Other theme cards should not be selected');
    }
}

/**
 * Test age selection functionality
 */
function testAgeSelection(dom) {
    const ageButtons = dom.window.document.querySelectorAll('.age-btn');
    const age7Button = Array.from(ageButtons).find(btn => btn.dataset.age === '7');

    if (!age7Button) {
        throw new Error('Age 7 button not found');
    }

    // Simulate click
    age7Button.click();

    // Check if selected class is added
    if (!age7Button.classList.contains('selected')) {
        throw new Error('Age button should have selected class after click');
    }

    // Check if other ages are deselected
    const otherAges = Array.from(ageButtons).filter(btn => btn !== age7Button);
    if (otherAges.some(btn => btn.classList.contains('selected'))) {
        throw new Error('Other age buttons should not be selected');
    }
}

/**
 * Test preview update functionality
 */
function testPreviewUpdate(dom) {
    const previewContent = dom.window.document.getElementById('previewContent');

    if (!previewContent) {
        throw new Error('Preview content element not found');
    }

    // After theme and age selection, preview should update
    const previewText = previewContent.textContent;

    if (!previewText.includes('Robot') && !previewText.includes('robot')) {
        throw new Error('Preview should mention robots after robot theme selection');
    }

    if (!previewText.includes('age 7') && !previewText.includes('Age 7')) {
        throw new Error('Preview should mention age 7 after age selection');
    }
}

/**
 * Test generate button state
 */
function testGenerateButtonState(dom) {
    const generateBtn = dom.window.document.getElementById('generateBtn');

    if (!generateBtn) {
        throw new Error('Generate button not found');
    }

    // After theme and age selection, button should be enabled
    if (generateBtn.disabled) {
        throw new Error('Generate button should be enabled after theme and age selection');
    }
}

/**
 * Test story generation flow
 */
async function testStoryGeneration(dom) {
    const generateBtn = dom.window.document.getElementById('generateBtn');
    const previewContent = dom.window.document.getElementById('previewContent');

    if (!generateBtn || !previewContent) {
        throw new Error('Required elements not found');
    }

    // Simulate click on generate button
    generateBtn.click();

    // Wait for async operations
    await new Promise(resolve => setTimeout(resolve, 500));

    // Check if story content appears in preview
    const updatedContent = previewContent.textContent;

    if (!updatedContent.includes('Beep') && !updatedContent.includes('robot')) {
        throw new Error('Generated story should appear in preview');
    }
}

/**
 * Run UI functionality tests
 */
async function runUITests() {
    console.log('🎨 Starting StorySpark UI Functionality Tests\n');

    try {
        console.log('🏗️ Setting up test environment...');
        const dom = await setupTestEnvironment();

        console.log('🧪 Testing theme selection...');
        testThemeSelection(dom);
        console.log('✅ Theme selection works');

        console.log('🧪 Testing age selection...');
        testAgeSelection(dom);
        console.log('✅ Age selection works');

        console.log('🧪 Testing preview update...');
        testPreviewUpdate(dom);
        console.log('✅ Preview update works');

        console.log('🧪 Testing generate button state...');
        testGenerateButtonState(dom);
        console.log('✅ Generate button state works');

        console.log('🧪 Testing story generation...');
        await testStoryGeneration(dom);
        console.log('✅ Story generation works');

        console.log('\n🎉 All UI functionality tests passed!');
        return true;

    } catch (error) {
        console.error(`❌ UI test failed: ${error.message}`);
        return false;
    }
}

// Run tests if this file is executed directly
if (require.main === module) {
    runUITests()
        .then((success) => {
            process.exit(success ? 0 : 1);
        })
        .catch((error) => {
            console.error('💥 UI test runner error:', error);
            process.exit(1);
        });
}

module.exports = { runUITests };