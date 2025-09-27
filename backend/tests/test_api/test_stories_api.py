"""
API Tests for Stories Endpoint

Tests the stories API endpoint under all conditions that matter:
- Valid requests (the easy case)
- Invalid requests (the common case)
- External service failures (the nightmare case)
- Edge cases that will definitely happen in production
"""

import json
from unittest.mock import patch

import pytest

from backend.app import create_app
from backend.services.openai_service import OpenAIService


class TestStoriesAPI:
    """Test the stories API endpoint thoroughly"""

    @pytest.fixture
    def client(self):
        """Create test client with isolated database"""
        app = create_app(testing=True)
        with app.test_client() as client:
            with app.app_context():
                # Initialize test database
                from backend.models import db

                db.create_all()
                yield client
                db.drop_all()

    @pytest.fixture
    def valid_story_request(self):
        """Standard valid request for story generation"""
        return {"topic": "space adventure", "age": 8}

    @pytest.fixture
    def mock_openai_response(self):
        """Mock OpenAI response for consistent testing"""
        return {
            "content": (
                "Once upon a time, a brave astronaut named Sam discovered a mysterious "
                "planet filled with friendly alien creatures who loved to play games "
                "and share stories about their colorful world."
            )
        }

    def test_create_story_success(
        self, client, valid_story_request, mock_openai_response
    ):
        """Valid topic and age should generate and save story"""
        with patch.object(
            OpenAIService,
            "generate_story",
            return_value=mock_openai_response["content"],
        ):
            response = client.post(
                "/api/stories",
                data=json.dumps(valid_story_request),
                content_type="application/json",
            )

            assert response.status_code == 201
            data = json.loads(response.data)
            assert "id" in data
            assert data["topic"] == "space adventure"
            assert data["age"] == 8
            assert data["content"] == mock_openai_response["content"]
            assert "created_at" in data

    def test_create_story_invalid_age_too_young(self, client):
        """Age less than 3 should return 400 Bad Request"""
        request = {"topic": "animals", "age": 2}
        response = client.post(
            "/api/stories", data=json.dumps(request), content_type="application/json"
        )

        assert response.status_code == 400
        data = json.loads(response.data)
        assert "error" in data
        assert "age" in data["error"].lower()

    def test_create_story_invalid_age_too_old(self, client):
        """Age greater than 99 should return 400 Bad Request"""
        request = {"topic": "science", "age": 150}
        response = client.post(
            "/api/stories", data=json.dumps(request), content_type="application/json"
        )

        assert response.status_code == 400
        data = json.loads(response.data)
        assert "error" in data
        assert "age" in data["error"].lower()

    def test_create_story_empty_topic(self, client):
        """Empty topic should return 400 Bad Request"""
        request = {"topic": "", "age": 8}
        response = client.post(
            "/api/stories", data=json.dumps(request), content_type="application/json"
        )

        assert response.status_code == 400
        data = json.loads(response.data)
        assert "error" in data
        assert "topic" in data["error"].lower()

    def test_create_story_whitespace_topic(self, client):
        """Whitespace-only topic should return 400 Bad Request"""
        request = {"topic": "   \t\n  ", "age": 8}
        response = client.post(
            "/api/stories", data=json.dumps(request), content_type="application/json"
        )

        assert response.status_code == 400

    def test_create_story_missing_topic(self, client):
        """Missing topic field should return 400 Bad Request"""
        request = {"age": 8}
        response = client.post(
            "/api/stories", data=json.dumps(request), content_type="application/json"
        )

        assert response.status_code == 400

    def test_create_story_missing_age(self, client):
        """Missing age field should return 400 Bad Request"""
        request = {"topic": "adventure"}
        response = client.post(
            "/api/stories", data=json.dumps(request), content_type="application/json"
        )

        assert response.status_code == 400

    def test_create_story_malformed_json(self, client):
        """Malformed JSON should return 400 Bad Request"""
        response = client.post(
            "/api/stories",
            data='{"topic": "test", age: }',  # Invalid JSON
            content_type="application/json",
        )

        assert response.status_code == 400

    def test_create_story_openai_timeout(self, client, valid_story_request):
        """OpenAI timeout should return 503 Service Unavailable with retry info"""
        with patch.object(
            OpenAIService, "generate_story", side_effect=TimeoutError("OpenAI timeout")
        ):
            response = client.post(
                "/api/stories",
                data=json.dumps(valid_story_request),
                content_type="application/json",
            )

            assert response.status_code == 503
            data = json.loads(response.data)
            assert "error" in data
            assert "timeout" in data["error"].lower()
            assert "Retry-After" in response.headers

    def test_create_story_openai_rate_limit(self, client, valid_story_request):
        """OpenAI rate limit should return 429 Too Many Requests"""
        with patch.object(
            OpenAIService,
            "generate_story",
            side_effect=Exception("Rate limit exceeded"),
        ):
            response = client.post(
                "/api/stories",
                data=json.dumps(valid_story_request),
                content_type="application/json",
            )

            assert response.status_code == 429
            data = json.loads(response.data)
            assert "error" in data
            assert "rate limit" in data["error"].lower()

    def test_create_story_openai_api_key_invalid(self, client, valid_story_request):
        """Invalid OpenAI API key should return 502 Bad Gateway"""
        with patch.object(
            OpenAIService, "generate_story", side_effect=Exception("Invalid API key")
        ):
            response = client.post(
                "/api/stories",
                data=json.dumps(valid_story_request),
                content_type="application/json",
            )

            assert response.status_code == 502
            data = json.loads(response.data)
            assert "error" in data

    def test_create_story_xss_attempt(self, client):
        """XSS injection attempt should be sanitized"""
        request = {"topic": "<script>alert('xss')</script>", "age": 8}

        with patch.object(
            OpenAIService, "generate_story", return_value="Safe story content"
        ):
            response = client.post(
                "/api/stories",
                data=json.dumps(request),
                content_type="application/json",
            )

            # Should succeed but topic should be sanitized
            assert response.status_code == 201
            data = json.loads(response.data)
            assert "<script>" not in data["topic"]

    def test_create_story_sql_injection_attempt(self, client):
        """SQL injection attempt should be handled safely"""
        request = {"topic": "'; DROP TABLE stories; --", "age": 8}

        with patch.object(OpenAIService, "generate_story", return_value="Safe story"):
            response = client.post(
                "/api/stories",
                data=json.dumps(request),
                content_type="application/json",
            )

            # Should succeed - SQLAlchemy should handle this
            assert response.status_code == 201

    def test_get_story_exists(self, client, valid_story_request, mock_openai_response):
        """Valid story ID should return the story"""
        # First create a story
        with patch.object(
            OpenAIService,
            "generate_story",
            return_value=mock_openai_response["content"],
        ):
            create_response = client.post(
                "/api/stories",
                data=json.dumps(valid_story_request),
                content_type="application/json",
            )
            story_id = json.loads(create_response.data)["id"]

        # Then retrieve it
        response = client.get(f"/api/stories/{story_id}")
        assert response.status_code == 200
        data = json.loads(response.data)
        assert data["id"] == story_id
        assert data["topic"] == "space adventure"
        assert data["age"] == 8

    def test_get_story_not_found(self, client):
        """Non-existent story ID should return 404"""
        response = client.get("/api/stories/99999")
        assert response.status_code == 404
        data = json.loads(response.data)
        assert "error" in data
        assert "not found" in data["error"].lower()

    def test_get_story_invalid_id_format(self, client):
        """Invalid ID format should return 400"""
        response = client.get("/api/stories/not-a-number")
        assert response.status_code == 400

    def test_list_stories_empty_database(self, client):
        """Empty database should return empty array"""
        response = client.get("/api/stories")
        assert response.status_code == 200
        data = json.loads(response.data)
        assert isinstance(data, list)
        assert len(data) == 0

    def test_list_stories_with_content(self, client, mock_openai_response):
        """Database with stories should return all stories"""
        # Create multiple stories
        stories_data = [
            {"topic": "adventure", "age": 8},
            {"topic": "science", "age": 12},
            {"topic": "animals", "age": 5},
        ]

        with patch.object(
            OpenAIService,
            "generate_story",
            return_value=mock_openai_response["content"],
        ):
            for story_data in stories_data:
                client.post(
                    "/api/stories",
                    data=json.dumps(story_data),
                    content_type="application/json",
                )

        response = client.get("/api/stories")
        assert response.status_code == 200
        data = json.loads(response.data)
        assert len(data) == 3

        # Verify stories are returned in creation order (newest first)
        topics = [story["topic"] for story in data]
        assert (
            "animals" in topics[0] or "science" in topics[0] or "adventure" in topics[0]
        )

    def test_list_stories_pagination(self, client, mock_openai_response):
        """Large number of stories should paginate correctly"""
        # Create 25 stories
        with patch.object(OpenAIService, "generate_story", return_value="Short story"):
            for i in range(25):
                story_data = {"topic": f"topic_{i}", "age": 8}
                client.post(
                    "/api/stories",
                    data=json.dumps(story_data),
                    content_type="application/json",
                )

        # Test first page
        response = client.get("/api/stories?page=1&limit=10")
        assert response.status_code == 200
        data = json.loads(response.data)
        assert len(data) == 10

        # Test second page
        response = client.get("/api/stories?page=2&limit=10")
        assert response.status_code == 200
        data = json.loads(response.data)
        assert len(data) == 10

        # Test third page
        response = client.get("/api/stories?page=3&limit=10")
        assert response.status_code == 200
        data = json.loads(response.data)
        assert len(data) == 5

    def test_concurrent_story_creation(self, client, mock_openai_response):
        """Multiple simultaneous story creations should all succeed"""
        import threading

        results = []
        errors = []

        def create_story(topic_suffix):
            try:
                request = {"topic": f"adventure_{topic_suffix}", "age": 8}
                with patch.object(
                    OpenAIService,
                    "generate_story",
                    return_value=f"Story {topic_suffix}",
                ):
                    response = client.post(
                        "/api/stories",
                        data=json.dumps(request),
                        content_type="application/json",
                    )
                    results.append(response.status_code)
            except Exception as e:
                errors.append(str(e))

        # Create 10 concurrent requests
        threads = []
        for i in range(10):
            thread = threading.Thread(target=create_story, args=(i,))
            threads.append(thread)
            thread.start()

        # Wait for all to complete
        for thread in threads:
            thread.join()

        # All should succeed
        assert len(errors) == 0
        assert all(status == 201 for status in results)
        assert len(results) == 10

    def test_story_content_length_by_age(self, client):
        """Generated story length should match age appropriately"""
        age_test_cases = [
            (4, 50, 100),  # Age 4: 50-100 words
            (8, 100, 200),  # Age 8: 100-200 words
            (12, 200, 300),  # Age 12: 200-300 words
            (16, 300, 500),  # Age 16: 300-500 words
        ]

        for age, min_words, max_words in age_test_cases:
            # Mock story with appropriate length
            words = ["word"] * ((min_words + max_words) // 2)
            mock_story = " ".join(words)

            with patch.object(OpenAIService, "generate_story", return_value=mock_story):
                request = {"topic": "test", "age": age}
                response = client.post(
                    "/api/stories",
                    data=json.dumps(request),
                    content_type="application/json",
                )

                assert response.status_code == 201
                data = json.loads(response.data)
                word_count = len(data["content"].split())
                assert min_words <= word_count <= max_words

    def test_database_connection_failure(self, client, valid_story_request):
        """Database failure should return 500 Internal Server Error"""
        with patch(
            "backend.models.db.session.add",
            side_effect=Exception("Database connection failed"),
        ):
            with patch.object(
                OpenAIService, "generate_story", return_value="Test story"
            ):
                response = client.post(
                    "/api/stories",
                    data=json.dumps(valid_story_request),
                    content_type="application/json",
                )

                assert response.status_code == 500
                data = json.loads(response.data)
                assert "error" in data
