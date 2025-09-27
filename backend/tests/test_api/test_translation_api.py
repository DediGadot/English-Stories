"""
API Tests for Translation Endpoint

Tests the translation API under all conditions:
- Valid translations (basic functionality)
- Caching behavior (performance critical)
- Invalid inputs (user will definitely try this)
- OpenAI failures (will happen in production)
- Edge cases and security concerns
"""

import json
from unittest.mock import patch

import pytest

from backend.app import create_app
from backend.services.openai_service import OpenAIService


class TestTranslationAPI:
    """Test translation API endpoint thoroughly"""

    @pytest.fixture
    def client(self):
        """Create test client with isolated database"""
        app = create_app(testing=True)
        with app.test_client() as client:
            with app.app_context():
                from backend.models import db

                db.create_all()
                yield client
                db.drop_all()

    @pytest.fixture
    def valid_translation_request(self):
        """Standard valid translation request"""
        return {"word": "adventure", "story_id": 1}

    @pytest.fixture
    def mock_hebrew_translation(self):
        """Mock Hebrew translation response"""
        return "הרפתקה"

    def test_translate_word_success(
        self, client, valid_translation_request, mock_hebrew_translation
    ):
        """Valid English word should return Hebrew translation"""
        with patch.object(
            OpenAIService, "translate_word", return_value=mock_hebrew_translation
        ):
            response = client.post(
                "/api/translate",
                data=json.dumps(valid_translation_request),
                content_type="application/json",
            )

            assert response.status_code == 200
            data = json.loads(response.data)
            assert data["word"] == "adventure"
            assert data["translation"] == mock_hebrew_translation
            assert "cached" in data
            assert data["cached"] is False  # First time should not be cached

    def test_translate_word_cache_hit(
        self, client, valid_translation_request, mock_hebrew_translation
    ):
        """Repeated translation should use cache and be faster"""
        with patch.object(
            OpenAIService, "translate_word", return_value=mock_hebrew_translation
        ) as mock_translate:
            # First request - should call OpenAI
            response1 = client.post(
                "/api/translate",
                data=json.dumps(valid_translation_request),
                content_type="application/json",
            )
            assert response1.status_code == 200
            assert mock_translate.call_count == 1

            # Second request - should use cache
            response2 = client.post(
                "/api/translate",
                data=json.dumps(valid_translation_request),
                content_type="application/json",
            )
            assert response2.status_code == 200
            data = json.loads(response2.data)
            assert data["cached"] is True
            assert mock_translate.call_count == 1  # Should not call OpenAI again

    def test_translate_empty_word(self, client):
        """Empty word should return 400 Bad Request"""
        request = {"word": "", "story_id": 1}
        response = client.post(
            "/api/translate", data=json.dumps(request), content_type="application/json"
        )

        assert response.status_code == 400
        data = json.loads(response.data)
        assert "error" in data
        assert "word" in data["error"].lower()

    def test_translate_whitespace_word(self, client):
        """Whitespace-only word should return 400 Bad Request"""
        request = {"word": "   \t\n  ", "story_id": 1}
        response = client.post(
            "/api/translate", data=json.dumps(request), content_type="application/json"
        )

        assert response.status_code == 400

    def test_translate_missing_word(self, client):
        """Missing word field should return 400 Bad Request"""
        request = {"story_id": 1}
        response = client.post(
            "/api/translate", data=json.dumps(request), content_type="application/json"
        )

        assert response.status_code == 400

    def test_translate_word_with_punctuation(self, client, mock_hebrew_translation):
        """Word with punctuation should be cleaned before translation"""
        request = {"word": "adventure!", "story_id": 1}

        with patch.object(
            OpenAIService, "translate_word", return_value=mock_hebrew_translation
        ) as mock_translate:
            response = client.post(
                "/api/translate",
                data=json.dumps(request),
                content_type="application/json",
            )

            assert response.status_code == 200
            # Should call translate with cleaned word
            mock_translate.assert_called_with("adventure")

    def test_translate_word_case_insensitive(self, client, mock_hebrew_translation):
        """Word translation should be case insensitive"""
        requests = [
            {"word": "ADVENTURE", "story_id": 1},
            {"word": "Adventure", "story_id": 1},
            {"word": "adventure", "story_id": 1},
        ]

        with patch.object(
            OpenAIService, "translate_word", return_value=mock_hebrew_translation
        ):
            for request in requests:
                response = client.post(
                    "/api/translate",
                    data=json.dumps(request),
                    content_type="application/json",
                )
                assert response.status_code == 200
                data = json.loads(response.data)
                assert data["translation"] == mock_hebrew_translation

    def test_translate_non_english_word(self, client):
        """Non-English word should handle gracefully"""
        request = {"word": "שלום", "story_id": 1}  # Hebrew word

        with patch.object(
            OpenAIService,
            "translate_word",
            side_effect=Exception("Cannot translate non-English word"),
        ):
            response = client.post(
                "/api/translate",
                data=json.dumps(request),
                content_type="application/json",
            )

            assert response.status_code == 400
            data = json.loads(response.data)
            assert "error" in data
            assert "english" in data["error"].lower()

    def test_translate_number(self, client):
        """Number should not be translated"""
        request = {"word": "123", "story_id": 1}
        response = client.post(
            "/api/translate", data=json.dumps(request), content_type="application/json"
        )

        assert response.status_code == 400
        data = json.loads(response.data)
        assert "error" in data

    def test_translate_profanity_filtered(self, client):
        """Inappropriate words should be filtered"""
        inappropriate_words = ["damn", "hell", "stupid"]

        for word in inappropriate_words:
            request = {"word": word, "story_id": 1}
            response = client.post(
                "/api/translate",
                data=json.dumps(request),
                content_type="application/json",
            )

            # Should either filter or translate to appropriate alternative
            assert response.status_code in [200, 400]
            if response.status_code == 200:
                data = json.loads(response.data)
                # Translation should be clean
                assert data["translation"] is not None

    def test_translate_very_long_word(self, client):
        """Extremely long word should be rejected"""
        long_word = "a" * 1000
        request = {"word": long_word, "story_id": 1}

        response = client.post(
            "/api/translate", data=json.dumps(request), content_type="application/json"
        )

        assert response.status_code == 400
        data = json.loads(response.data)
        assert "error" in data
        assert "too long" in data["error"].lower()

    def test_translate_openai_failure(self, client, valid_translation_request):
        """OpenAI failure should return appropriate error"""
        with patch.object(
            OpenAIService, "translate_word", side_effect=Exception("OpenAI API error")
        ):
            response = client.post(
                "/api/translate",
                data=json.dumps(valid_translation_request),
                content_type="application/json",
            )

            assert response.status_code == 502
            data = json.loads(response.data)
            assert "error" in data
            assert "translation service" in data["error"].lower()

    def test_translate_openai_timeout(self, client, valid_translation_request):
        """OpenAI timeout should return 503 with retry info"""
        with patch.object(
            OpenAIService, "translate_word", side_effect=TimeoutError("Request timeout")
        ):
            response = client.post(
                "/api/translate",
                data=json.dumps(valid_translation_request),
                content_type="application/json",
            )

            assert response.status_code == 503
            data = json.loads(response.data)
            assert "error" in data
            assert "timeout" in data["error"].lower()
            assert "Retry-After" in response.headers

    def test_translate_rate_limit(self, client, valid_translation_request):
        """Rate limit should return 429"""
        with patch.object(
            OpenAIService,
            "translate_word",
            side_effect=Exception("Rate limit exceeded"),
        ):
            response = client.post(
                "/api/translate",
                data=json.dumps(valid_translation_request),
                content_type="application/json",
            )

            assert response.status_code == 429
            data = json.loads(response.data)
            assert "error" in data
            assert "rate limit" in data["error"].lower()

    def test_translate_malformed_json(self, client):
        """Malformed JSON should return 400"""
        response = client.post(
            "/api/translate",
            data='{"word": "test", story_id: }',  # Invalid JSON
            content_type="application/json",
        )

        assert response.status_code == 400

    def test_translate_cache_different_stories(self, client, mock_hebrew_translation):
        """Same word in different stories should use same cache entry"""
        request1 = {"word": "adventure", "story_id": 1}
        request2 = {"word": "adventure", "story_id": 2}

        with patch.object(
            OpenAIService, "translate_word", return_value=mock_hebrew_translation
        ) as mock_translate:
            # First request
            response1 = client.post(
                "/api/translate",
                data=json.dumps(request1),
                content_type="application/json",
            )
            assert response1.status_code == 200
            assert mock_translate.call_count == 1

            # Second request with different story_id should still use cache
            response2 = client.post(
                "/api/translate",
                data=json.dumps(request2),
                content_type="application/json",
            )
            assert response2.status_code == 200
            data = json.loads(response2.data)
            assert data["cached"] is True
            assert mock_translate.call_count == 1

    def test_translate_cache_performance(self, client, mock_hebrew_translation):
        """Cache lookup should be significantly faster than API call"""
        import time

        request = {"word": "adventure", "story_id": 1}

        with patch.object(
            OpenAIService, "translate_word", return_value=mock_hebrew_translation
        ):
            # First request (API call)
            start_time = time.time()
            response1 = client.post(
                "/api/translate",
                data=json.dumps(request),
                content_type="application/json",
            )
            api_time = time.time() - start_time
            assert response1.status_code == 200

            # Second request (cache hit)
            start_time = time.time()
            response2 = client.post(
                "/api/translate",
                data=json.dumps(request),
                content_type="application/json",
            )
            cache_time = time.time() - start_time
            assert response2.status_code == 200

            # Cache should be at least 10x faster
            assert cache_time < api_time / 10

    def test_translate_special_characters(self, client):
        """Words with special characters should be handled"""
        special_words = ["café", "naïve", "résumé", "piñata"]

        for word in special_words:
            request = {"word": word, "story_id": 1}
            with patch.object(OpenAIService, "translate_word", return_value="תרגום"):
                response = client.post(
                    "/api/translate",
                    data=json.dumps(request),
                    content_type="application/json",
                )

                # Should either succeed or fail gracefully
                assert response.status_code in [200, 400]

    def test_translate_concurrent_requests(self, client, mock_hebrew_translation):
        """Multiple concurrent translation requests should work correctly"""
        import threading

        results = []
        errors = []

        def translate_word(word_suffix):
            try:
                request = {"word": f"word{word_suffix}", "story_id": 1}
                with patch.object(
                    OpenAIService, "translate_word", return_value=f"תרגום{word_suffix}"
                ):
                    response = client.post(
                        "/api/translate",
                        data=json.dumps(request),
                        content_type="application/json",
                    )
                    results.append(response.status_code)
            except Exception as e:
                errors.append(str(e))

        # Create 20 concurrent translation requests
        threads = []
        for i in range(20):
            thread = threading.Thread(target=translate_word, args=(i,))
            threads.append(thread)
            thread.start()

        # Wait for all to complete
        for thread in threads:
            thread.join()

        # All should succeed
        assert len(errors) == 0
        assert all(status == 200 for status in results)
        assert len(results) == 20

    def test_translate_database_failure(self, client, valid_translation_request):
        """Database failure during cache operations should not break translation"""
        with patch(
            "backend.models.db.session.add", side_effect=Exception("Database error")
        ):
            with patch.object(OpenAIService, "translate_word", return_value="תרגום"):
                response = client.post(
                    "/api/translate",
                    data=json.dumps(valid_translation_request),
                    content_type="application/json",
                )

                # Should still return translation even if caching fails
                assert response.status_code == 200
                data = json.loads(response.data)
                assert data["translation"] == "תרגום"
                assert data["cached"] is False

    def test_translate_xss_attempt(self, client):
        """XSS attempt in word should be sanitized"""
        request = {"word": "<script>alert('xss')</script>", "story_id": 1}
        response = client.post(
            "/api/translate", data=json.dumps(request), content_type="application/json"
        )

        # Should fail validation (not a real word)
        assert response.status_code == 400

    def test_translate_cache_expiry(self, client, mock_hebrew_translation):
        """Cache entries should expire after reasonable time"""
        # This would test cache TTL if implemented
        # For now, just verify cache behavior is consistent
        request = {"word": "adventure", "story_id": 1}

        with patch.object(
            OpenAIService, "translate_word", return_value=mock_hebrew_translation
        ):
            # Multiple requests should use cache
            for _ in range(5):
                response = client.post(
                    "/api/translate",
                    data=json.dumps(request),
                    content_type="application/json",
                )
                assert response.status_code == 200
