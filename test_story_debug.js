/**
 * Comprehensive Playwright Test for Debugging Story Display Issue
 *
 * This test automates the story creation workflow and captures detailed
 * debugging information to identify why stories aren't displaying.
 */

const { test, expect } = require('@playwright/test');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

class StoryDebugTest {
    constructor(page) {
        this.page = page;
        this.logs = [];
        this.networkRequests = [];
        this.networkResponses = [];
        this.errors = [];
        this.screenshots = [];
        this.serviceProcess = null;
        this.debugInfo = {
            steps: [],
            apiCalls: [],
            domStates: [],
            finalDiagnosis: null
        };
    }

    async setupLogging() {
        // Capture console logs
        this.page.on('console', msg => {
            const logEntry = {
                timestamp: new Date().toISOString(),
                type: msg.type(),
                text: msg.text(),
                location: msg.location()
            };
            this.logs.push(logEntry);
            console.log(`[${logEntry.timestamp}] CONSOLE ${logEntry.type.toUpperCase()}: ${logEntry.text}`);
        });

        // Capture JavaScript errors
        this.page.on('pageerror', error => {
            const errorEntry = {
                timestamp: new Date().toISOString(),
                message: error.message,
                stack: error.stack
            };
            this.errors.push(errorEntry);
            console.log(`[${errorEntry.timestamp}] PAGE ERROR: ${errorEntry.message}`);
        });

        // Capture network requests
        this.page.on('request', request => {
            const requestEntry = {
                timestamp: new Date().toISOString(),
                method: request.method(),
                url: request.url(),
                headers: request.headers(),
                postData: request.postData()
            };
            this.networkRequests.push(requestEntry);
            console.log(`[${requestEntry.timestamp}] REQUEST: ${requestEntry.method} ${requestEntry.url}`);
        });

        // Capture network responses
        this.page.on('response', response => {
            const responseEntry = {
                timestamp: new Date().toISOString(),
                status: response.status(),
                statusText: response.statusText(),
                url: response.url(),
                headers: response.headers()
            };
            this.networkResponses.push(responseEntry);
            console.log(`[${responseEntry.timestamp}] RESPONSE: ${responseEntry.status} ${responseEntry.url}`);
        });
    }

    async startService() {
        console.log('🚀 Starting service with: python run.py --public --force-kill --wait --static');

        return new Promise((resolve, reject) => {
            this.serviceProcess = spawn('python3', ['run.py', '--public', '--force-kill', '--wait', '--static'], {
                cwd: '/home/fiod/english-stories',
                stdio: ['pipe', 'pipe', 'pipe']
            });

            let output = '';
            let errorOutput = '';

            this.serviceProcess.stdout.on('data', (data) => {
                const text = data.toString();
                output += text;
                console.log(`[SERVICE] ${text.trim()}`);

                // Look for service ready indicators
                if (text.includes('✅ Static frontend health check PASSED') ||
                    text.includes('English Stories is now running!')) {
                    console.log('🎯 Service ready indicator detected, waiting 8 seconds for full startup...');
                    setTimeout(() => resolve(), 8000); // Give extra time for full startup
                }
            });

            this.serviceProcess.stderr.on('data', (data) => {
                const text = data.toString();
                errorOutput += text;
                console.log(`[SERVICE ERROR] ${text.trim()}`);
            });

            this.serviceProcess.on('close', (code) => {
                if (code !== 0) {
                    reject(new Error(`Service exited with code ${code}. Error: ${errorOutput}`));
                }
            });

            this.serviceProcess.on('error', (error) => {
                reject(error);
            });

            // Timeout after 45 seconds
            setTimeout(() => {
                if (this.serviceProcess && this.serviceProcess.pid) {
                    reject(new Error('Service startup timeout after 45 seconds'));
                }
            }, 45000);
        });
    }

    async stopService() {
        if (this.serviceProcess) {
            console.log('🛑 Stopping service...');
            this.serviceProcess.kill('SIGTERM');

            // Wait a bit for graceful shutdown
            await new Promise(resolve => setTimeout(resolve, 2000));

            if (this.serviceProcess.killed === false) {
                console.log('🔨 Force killing service...');
                this.serviceProcess.kill('SIGKILL');
            }
        }
    }

    async takeScreenshot(name) {
        const filename = `debug_${Date.now()}_${name}.png`;
        const filepath = path.join('/home/fiod/english-stories', 'playwright', filename);

        // Ensure directory exists
        const dir = path.dirname(filepath);
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }

        await this.page.screenshot({ path: filepath, fullPage: true });
        this.screenshots.push({ name, filepath });
        console.log(`📸 Screenshot saved: ${filepath}`);
        return filepath;
    }

    async captureDOMState(stepName) {
        const domState = {
            step: stepName,
            timestamp: new Date().toISOString(),
            url: this.page.url(),
            title: await this.page.title(),
            previewContent: await this.page.locator('#previewContent').innerHTML().catch(() => 'Element not found'),
            previewVisible: await this.page.locator('#previewContent').isVisible().catch(() => false),
            generateBtnState: await this.page.locator('#generateBtn').getAttribute('disabled').catch(() => null),
            loadingVisible: await this.page.locator('.loading-spinner').isVisible().catch(() => false),
            errorVisible: await this.page.locator('.error-message').isVisible().catch(() => false),
            successVisible: await this.page.locator('.success-message').isVisible().catch(() => false)
        };

        this.debugInfo.domStates.push(domState);
        console.log(`📊 DOM State captured for: ${stepName}`);
        return domState;
    }

    async waitForAPICall(urlPattern, timeout = 30000) {
        console.log(`⏳ Waiting for API call matching: ${urlPattern}`);

        const startTime = Date.now();
        while (Date.now() - startTime < timeout) {
            const matchingRequest = this.networkRequests.find(req =>
                req.url.includes(urlPattern) && req.method === 'POST'
            );

            if (matchingRequest) {
                console.log(`✅ Found API call: ${matchingRequest.url}`);

                // Wait a bit more for the response
                await new Promise(resolve => setTimeout(resolve, 2000));

                const matchingResponse = this.networkResponses.find(resp =>
                    resp.url.includes(urlPattern)
                );

                return { request: matchingRequest, response: matchingResponse };
            }

            await new Promise(resolve => setTimeout(resolve, 100));
        }

        throw new Error(`API call to ${urlPattern} not found within ${timeout}ms`);
    }

    async debugStoryCreationWorkflow() {
        console.log('🔍 Starting story creation workflow debug...');

        // Step 1: Navigate and initial setup
        await this.recordStep('Navigate to frontend', async () => {
            await this.page.goto('http://localhost:3000');
            await this.page.waitForLoadState('networkidle');
            await this.takeScreenshot('01_initial_load');
            await this.captureDOMState('initial_load');
        });

        // Step 2: Click Space theme
        await this.recordStep('Select Space theme', async () => {
            await this.page.click('[data-theme="space"]');
            await this.takeScreenshot('02_space_selected');
            await this.captureDOMState('space_selected');
        });

        // Step 3: Select age
        await this.recordStep('Select 6-8 years age', async () => {
            await this.page.click('[data-age="7"]');
            await this.takeScreenshot('03_age_selected');
            await this.captureDOMState('age_selected');
        });

        // Step 4: Verify generate button is enabled
        await this.recordStep('Verify generate button state', async () => {
            const isDisabled = await this.page.locator('#generateBtn').getAttribute('disabled');
            console.log(`Generate button disabled: ${isDisabled}`);

            if (isDisabled !== null) {
                throw new Error('Generate button is still disabled after theme and age selection');
            }
        });

        // Step 5: Click generate story
        await this.recordStep('Click Create My Story', async () => {
            await this.page.click('#generateBtn');
            await this.takeScreenshot('04_generate_clicked');
            await this.captureDOMState('generate_clicked');
        });

        // Step 6: Monitor API call
        await this.recordStep('Wait for story API call', async () => {
            try {
                const { request, response } = await this.waitForAPICall('/stories');

                console.log('📡 API Request Details:', {
                    url: request.url,
                    method: request.method,
                    body: request.postData
                });

                if (response) {
                    console.log('📨 API Response Details:', {
                        status: response.status,
                        statusText: response.statusText
                    });

                    // Try to get response body
                    try {
                        const responseBody = await this.page.evaluate(async (url) => {
                            const responses = window.__playwright_responses || [];
                            const matching = responses.find(r => r.url.includes('/stories'));
                            return matching ? matching.body : null;
                        }, response.url);

                        if (responseBody) {
                            console.log('📄 Response Body:', responseBody);
                            this.debugInfo.apiCalls.push({
                                request,
                                response,
                                responseBody
                            });
                        }
                    } catch (e) {
                        console.log('Could not extract response body:', e.message);
                    }
                }
            } catch (error) {
                console.log('❌ API call monitoring failed:', error.message);
                await this.takeScreenshot('05_api_error');
            }
        });

        // Step 7: Wait for story to appear
        await this.recordStep('Wait for story to appear', async () => {
            console.log('⏳ Waiting for story to appear in preview...');

            // Wait up to 120 seconds for story content
            try {
                await this.page.waitForFunction(() => {
                    const previewContent = document.getElementById('previewContent');
                    if (!previewContent) return false;

                    const html = previewContent.innerHTML;
                    return html.includes('story-') || html.includes('scene-') || html.length > 1000;
                }, { timeout: 120000 });

                console.log('✅ Story content appeared!');
                await this.takeScreenshot('06_story_appeared');

            } catch (error) {
                console.log('❌ Story did not appear within timeout');
                await this.takeScreenshot('06_story_timeout');

                // Capture final state for analysis
                const finalDOM = await this.captureDOMState('story_timeout');

                // Try to extract any console logs related to story generation
                const storyLogs = this.logs.filter(log =>
                    log.text.includes('story') ||
                    log.text.includes('API') ||
                    log.text.includes('preview')
                );

                console.log('📋 Story-related console logs:', storyLogs);
            }
        });

        // Step 8: Final analysis
        await this.recordStep('Final analysis', async () => {
            await this.captureDOMState('final_state');
            await this.takeScreenshot('07_final_state');

            // Check if debug panel exists and try to open it
            try {
                const debugButton = this.page.locator('#debugShowButton');
                if (await debugButton.isVisible()) {
                    await debugButton.click();
                    await this.takeScreenshot('08_debug_panel');

                    // Capture debug panel content
                    const debugContent = await this.page.locator('#debugContent').innerHTML().catch(() => 'Not found');
                    console.log('🐛 Debug panel content:', debugContent);
                }
            } catch (e) {
                console.log('Debug panel not available:', e.message);
            }
        });
    }

    async recordStep(stepName, stepFunction) {
        console.log(`\n🔄 Step: ${stepName}`);
        const startTime = Date.now();

        try {
            await stepFunction();
            const duration = Date.now() - startTime;
            this.debugInfo.steps.push({
                name: stepName,
                status: 'success',
                duration,
                timestamp: new Date().toISOString()
            });
            console.log(`✅ Step completed: ${stepName} (${duration}ms)`);
        } catch (error) {
            const duration = Date.now() - startTime;
            this.debugInfo.steps.push({
                name: stepName,
                status: 'error',
                error: error.message,
                duration,
                timestamp: new Date().toISOString()
            });
            console.log(`❌ Step failed: ${stepName} - ${error.message}`);
            throw error;
        }
    }

    async generateReport() {
        const reportData = {
            testRun: {
                timestamp: new Date().toISOString(),
                success: !this.debugInfo.steps.some(step => step.status === 'error')
            },
            steps: this.debugInfo.steps,
            consoleLogs: this.logs,
            networkRequests: this.networkRequests,
            networkResponses: this.networkResponses,
            errors: this.errors,
            domStates: this.debugInfo.domStates,
            apiCalls: this.debugInfo.apiCalls,
            screenshots: this.screenshots,
            diagnosis: this.generateDiagnosis()
        };

        const reportPath = path.join('/home/fiod/english-stories', 'story_debug_report.json');
        fs.writeFileSync(reportPath, JSON.stringify(reportData, null, 2));

        console.log(`\n📄 Debug report saved to: ${reportPath}`);
        console.log('\n🔍 DIAGNOSIS:');
        console.log(reportData.diagnosis);

        return reportData;
    }

    generateDiagnosis() {
        const storyAPI = this.networkRequests.find(req => req.url.includes('/stories') && req.method === 'POST');
        const storyResponse = this.networkResponses.find(resp => resp.url.includes('/stories'));
        const finalDOM = this.debugInfo.domStates[this.debugInfo.domStates.length - 1];
        const hasErrors = this.errors.length > 0;
        const hasStoryContent = finalDOM && finalDOM.previewContent.length > 100;

        let diagnosis = [];

        if (!storyAPI) {
            diagnosis.push('❌ CRITICAL: No API request to /stories endpoint detected');
            diagnosis.push('   - Frontend may not be making the API call');
            diagnosis.push('   - Check if generate button click handler is working');
        } else {
            diagnosis.push('✅ API request was made to /stories endpoint');

            if (!storyResponse) {
                diagnosis.push('❌ CRITICAL: No response received from /stories endpoint');
                diagnosis.push('   - Backend may not be responding');
                diagnosis.push('   - Check backend logs for errors');
            } else if (storyResponse.status !== 200) {
                diagnosis.push(`❌ CRITICAL: API returned error status ${storyResponse.status}`);
                diagnosis.push('   - Backend rejected the request');
                diagnosis.push('   - Check backend logs for validation errors');
            } else {
                diagnosis.push('✅ API response received with status 200');

                if (!hasStoryContent) {
                    diagnosis.push('❌ CRITICAL: Story content not displayed in DOM');
                    diagnosis.push('   - API response may be malformed');
                    diagnosis.push('   - Frontend display logic may have issues');
                    diagnosis.push('   - Check console for JavaScript errors');
                } else {
                    diagnosis.push('✅ Story content found in DOM');
                }
            }
        }

        if (hasErrors) {
            diagnosis.push(`⚠️  JavaScript errors detected (${this.errors.length})`);
            this.errors.forEach(error => {
                diagnosis.push(`   - ${error.message}`);
            });
        }

        const errorLogs = this.logs.filter(log => log.type === 'error');
        if (errorLogs.length > 0) {
            diagnosis.push(`⚠️  Console errors detected (${errorLogs.length})`);
            errorLogs.forEach(log => {
                diagnosis.push(`   - ${log.text}`);
            });
        }

        return diagnosis.join('\n');
    }
}

test.describe('Story Display Debug Test', () => {
    let debugTest;

    test('Debug story creation workflow', async ({ page }) => {
        debugTest = new StoryDebugTest(page);

        try {
            // Setup logging and monitoring
            await debugTest.setupLogging();

            // Start the service
            await debugTest.startService();

            // Run the debug workflow
            await debugTest.debugStoryCreationWorkflow();

        } catch (error) {
            console.log(`❌ Test failed: ${error.message}`);
        } finally {
            // Generate comprehensive report
            await debugTest.generateReport();

            // Stop the service
            await debugTest.stopService();
        }
    });
});