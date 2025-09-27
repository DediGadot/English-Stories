# Testing Strategy - English Stories App

## Testing Philosophy

### Core Principles
1. **Test what can break** - Every API call, every user input, every external dependency
2. **Fail fast and loud** - No silent failures, no mysterious errors
3. **Real-world conditions** - Network timeouts, API limits, malformed data
4. **Isolation** - Each test is independent and can run alone
5. **Deterministic** - Same input = same result, every time

### Testing Pyramid
```
    /\     E2E Tests (Few)
   /  \    - Full user workflows
  /____\   - Critical path validation
 /      \
/        \  Integration Tests (Some)
|        |  - API + Database
|        |  - Service communication
|________|
|        |  Unit Tests (Many)
|        |  - Pure functions
|        |  - Component logic
|________|  - Error handling
```

## Backend Testing Strategy

### API Layer Tests (`backend/tests/test_api/`)

#### Story Generation Endpoint Tests
```python
# test_stories_api.py
class TestStoriesAPI:
    def test_create_story_success(self):
        """Valid topic and age should generate story"""

    def test_create_story_invalid_age(self):
        """Age < 3 or > 99 should return 400"""

    def test_create_story_empty_topic(self):
        """Empty/whitespace topic should return 400"""

    def test_create_story_openai_timeout(self):
        """OpenAI timeout should return 503 with retry-after"""

    def test_create_story_openai_rate_limit(self):
        """Rate limit should return 429 with proper headers"""

    def test_create_story_malicious_input(self):
        """XSS/injection attempts should be sanitized"""

    def test_get_story_exists(self):
        """Valid story ID should return story"""

    def test_get_story_not_found(self):
        """Invalid story ID should return 404"""

    def test_list_stories_empty(self):
        """Empty database should return empty array"""

    def test_list_stories_pagination(self):
        """Large story list should paginate properly"""
```

#### Translation Endpoint Tests
```python
# test_translation_api.py
class TestTranslationAPI:
    def test_translate_word_success(self):
        """Valid English word should return Hebrew"""

    def test_translate_word_cache_hit(self):
        """Repeated translation should use cache"""

    def test_translate_empty_word(self):
        """Empty word should return 400"""

    def test_translate_non_english(self):
        """Non-English input should handle gracefully"""

    def test_translate_profanity(self):
        """Inappropriate words should be filtered"""

    def test_translate_openai_failure(self):
        """OpenAI failure should fallback or error clearly"""
```

### Service Layer Tests (`backend/tests/test_services/`)

#### OpenAI Service Tests
```python
# test_openai_service.py
class TestOpenAIService:
    def test_generate_story_age_3(self):
        """Age 3 should produce 50-100 word story"""

    def test_generate_story_age_15(self):
        """Age 15 should produce 300-500 word story"""

    def test_story_content_appropriate(self):
        """Generated content should be age-appropriate"""

    def test_api_key_missing(self):
        """Missing API key should fail initialization"""

    def test_rate_limit_handling(self):
        """Rate limits should trigger exponential backoff"""

    def test_translate_word_accuracy(self):
        """Known words should translate correctly"""

    def test_malformed_response_handling(self):
        """Malformed OpenAI response should error cleanly"""
```

#### Database Service Tests
```python
# test_database_service.py
class TestDatabaseService:
    def test_save_story_success(self):
        """Valid story should save with ID returned"""

    def test_save_story_duplicate(self):
        """Duplicate stories should be allowed"""

    def test_get_story_by_id(self):
        """Saved story should be retrievable by ID"""

    def test_database_connection_failure(self):
        """DB connection failure should raise specific error"""

    def test_concurrent_writes(self):
        """Multiple simultaneous writes should not corrupt"""

    def test_translation_cache_storage(self):
        """Translations should be cached in database"""
```

### Model Layer Tests (`backend/tests/test_models/`)

#### Story Model Tests
```python
# test_story_model.py
class TestStoryModel:
    def test_story_validation_valid(self):
        """Valid story data should pass validation"""

    def test_story_validation_invalid_age(self):
        """Invalid age should fail validation"""

    def test_story_serialization(self):
        """Story should serialize to JSON correctly"""

    def test_story_word_count_calculation(self):
        """Word count should be calculated accurately"""
```

## Frontend Testing Strategy

### Component Unit Tests (`frontend/src/tests/components/`)

#### StoryGenerator Component Tests
```javascript
// StoryGenerator.test.jsx
describe('StoryGenerator', () => {
  test('renders topic input and age selector', () => {
    // Component should display form elements
  });

  test('validates topic input is not empty', () => {
    // Empty topic should show validation error
  });

  test('validates age is within range', () => {
    // Age < 3 or > 99 should show error
  });

  test('submits form with valid data', () => {
    // Valid form should call onSubmit prop
  });

  test('shows loading state during generation', () => {
    // Loading spinner should appear during API call
  });

  test('handles API error gracefully', () => {
    // API error should show user-friendly message
  });
});
```

#### StoryDisplay Component Tests
```javascript
// StoryDisplay.test.jsx
describe('StoryDisplay', () => {
  test('renders story content correctly', () => {
    // Story text should be displayed
  });

  test('makes words selectable on click', () => {
    // Clicking word should highlight it
  });

  test('shows translate button when word selected', () => {
    // Translate button should appear
  });

  test('handles word selection edge cases', () => {
    // Punctuation, numbers, special chars
  });

  test('clears selection on story change', () => {
    // New story should clear previous selection
  });
});
```

#### TranslationPopup Component Tests
```javascript
// TranslationPopup.test.jsx
describe('TranslationPopup', () => {
  test('displays translation result', () => {
    // Hebrew translation should be shown
  });

  test('positions popup near selected word', () => {
    // Popup should appear near clicked word
  });

  test('closes on outside click', () => {
    // Clicking outside should close popup
  });

  test('handles translation loading state', () => {
    // Loading indicator during translation
  });

  test('shows error for failed translation', () => {
    // Translation failure should show error
  });
});
```

### Service Layer Tests (`frontend/src/tests/services/`)

#### API Service Tests
```javascript
// apiService.test.js
describe('ApiService', () => {
  test('generates story with correct parameters', () => {
    // Should call POST /api/stories with topic/age
  });

  test('handles network timeout gracefully', () => {
    // Timeout should return meaningful error
  });

  test('retries failed requests appropriately', () => {
    // Transient failures should trigger retry
  });

  test('translates word with caching', () => {
    // Should call POST /api/translate and cache result
  });

  test('validates response structure', () => {
    // Malformed responses should be rejected
  });
});
```

## Integration Testing

### API-Database Integration (`backend/tests/integration/`)

```python
# test_api_integration.py
class TestAPIIntegration:
    def test_story_creation_end_to_end(self):
        """Story creation should persist to database"""

    def test_translation_caching_works(self):
        """Translation should be cached and retrieved"""

    def test_concurrent_story_generation(self):
        """Multiple simultaneous generations should work"""

    def test_database_rollback_on_error(self):
        """Failed operations should not corrupt database"""
```

### Frontend-Backend Integration (`e2e/tests/`)

```javascript
// e2e.test.js
describe('Full Application Flow', () => {
  test('complete story generation workflow', async () => {
    // 1. Enter topic and age
    // 2. Generate story
    // 3. Select word
    // 4. Get translation
    // 5. View story in history
  });

  test('handles backend unavailable', async () => {
    // Frontend should show appropriate error
  });

  test('works with slow network conditions', async () => {
    // App should remain responsive during delays
  });
});
```

## Performance Testing

### Load Testing (`backend/tests/performance/`)

```python
# test_performance.py
class TestPerformance:
    def test_story_generation_under_load(self):
        """50 concurrent story generations should complete in <30s"""

    def test_translation_cache_performance(self):
        """1000 cached translations should return in <100ms"""

    def test_database_query_performance(self):
        """Story retrieval should be <50ms with 10k stories"""

    def test_memory_usage_stable(self):
        """Memory should not leak during extended use"""
```

## Error Scenario Testing

### Chaos Engineering Tests
```python
# test_chaos.py
class TestChaosScenarios:
    def test_openai_api_down(self):
        """App should degrade gracefully when OpenAI unavailable"""

    def test_database_corruption(self):
        """Corrupted database should be detected and handled"""

    def test_disk_full(self):
        """Full disk should not crash application"""

    def test_network_partitions(self):
        """Network issues should not cause data loss"""
```

## Test Data Management

### Fixtures and Mocks
```python
# conftest.py
@pytest.fixture
def sample_stories():
    """Realistic test stories for different age groups"""

@pytest.fixture
def mock_openai_responses():
    """Canned OpenAI responses for consistent testing"""

@pytest.fixture
def hebrew_translations():
    """Known good English-Hebrew word pairs"""
```

## Continuous Integration

### Test Pipeline
```yaml
# .github/workflows/test.yml
name: Test Suite
on: [push, pull_request]
jobs:
  backend-tests:
    - Unit tests (fast)
    - Integration tests (medium)
    - Performance tests (slow)

  frontend-tests:
    - Component tests
    - Service tests
    - E2E tests

  security-tests:
    - Dependency scanning
    - Static analysis
    - Input validation tests
```

### Quality Gates
- **Unit tests**: 95% coverage minimum
- **Integration tests**: All critical paths covered
- **Performance tests**: Response time < 2s for story generation
- **Security tests**: Zero high/critical vulnerabilities

## Testing Tools

### Backend
- **pytest**: Test framework
- **pytest-mock**: Mocking OpenAI/external services
- **pytest-benchmark**: Performance testing
- **hypothesis**: Property-based testing for edge cases
- **factory_boy**: Test data generation

### Frontend
- **Jest**: Test framework
- **React Testing Library**: Component testing
- **MSW**: API mocking
- **Playwright**: E2E testing
- **@testing-library/user-event**: User interaction simulation

## Failure Scenarios We Must Test

### External Dependencies
- OpenAI API rate limits exceeded
- OpenAI API returns malformed responses
- OpenAI API completely unavailable
- Network timeouts and connection failures

### User Input Edge Cases
- Unicode characters in topics
- Extremely long topic strings
- Age values outside normal ranges
- Malicious input attempts (XSS, injection)

### System Resource Limits
- Database connection pool exhaustion
- Memory limits reached
- Disk space exhaustion
- CPU overload scenarios

### Data Integrity
- Concurrent database access
- Partial writes due to crashes
- Database corruption scenarios
- Cache inconsistency

This testing strategy ensures we catch failures before users do. Every component is tested in isolation and in combination. We test the happy path, the sad path, and the "what the hell just happened" path.

No shortcuts. Test everything. Trust nothing.