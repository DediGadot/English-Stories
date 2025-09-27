"""
Performance and Load Tests

Tests application performance under realistic load conditions:
- Story generation throughput
- Translation caching performance
- Database query performance
- Memory usage stability
- Response time requirements
- Concurrent user simulation
"""

import os
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from unittest.mock import Mock, patch

import psutil
import pytest

from backend.app import create_app
from backend.services.openai_service import OpenAIService


class TestPerformanceRequirements:
    """Test that performance requirements are met"""

    @pytest.fixture
    def app(self):
        """Create app with performance testing configuration"""
        app = create_app(
            {
                "TESTING": True,
                "DATABASE_URI": "sqlite:///:memory:",
                "OPENAI_API_KEY": "test_key",
            }
        )
        return app

    @pytest.fixture
    def client(self, app):
        """Create test client"""
        return app.test_client()

    @pytest.fixture
    def mock_fast_openai(self):
        """Mock OpenAI with fast responses"""
        with patch.object(
            OpenAIService, "generate_story"
        ) as mock_generate, patch.object(
            OpenAIService, "translate_word"
        ) as mock_translate:
            mock_generate.return_value = (
                "Fast generated story content for performance testing."
            )
            mock_translate.return_value = "תרגום מהיר"

            yield mock_generate, mock_translate

    def test_story_generation_response_time(self, client, mock_fast_openai):
        """Story generation should complete within 2 seconds"""
        mock_generate, _ = mock_fast_openai

        request_data = {"topic": "adventure", "age": 8}

        start_time = time.time()
        response = client.post("/api/stories", json=request_data)
        end_time = time.time()

        response_time = end_time - start_time

        assert response.status_code == 201
        assert (
            response_time < 2.0
        ), f"Response time {response_time:.2f}s exceeds 2s requirement"

    def test_translation_response_time(self, client, mock_fast_openai):
        """Translation should complete within 1 second"""
        _, mock_translate = mock_fast_openai

        request_data = {"word": "adventure", "story_id": 1}

        start_time = time.time()
        response = client.post("/api/translate", json=request_data)
        end_time = time.time()

        response_time = end_time - start_time

        assert response.status_code == 200
        assert (
            response_time < 1.0
        ), f"Response time {response_time:.2f}s exceeds 1s requirement"

    def test_translation_cache_performance(self, client, mock_fast_openai):
        """Cached translations should return in under 100ms"""
        _, mock_translate = mock_fast_openai

        request_data = {"word": "adventure", "story_id": 1}

        # First request - should call OpenAI
        response1 = client.post("/api/translate", json=request_data)
        assert response1.status_code == 200

        # Second request - should use cache
        start_time = time.time()
        response2 = client.post("/api/translate", json=request_data)
        end_time = time.time()

        cache_response_time = end_time - start_time

        assert response2.status_code == 200
        assert (
            cache_response_time < 0.1
        ), f"Cache response time {cache_response_time:.3f}s exceeds 100ms"

    def test_concurrent_story_generation_throughput(self, client, mock_fast_openai):
        """Should handle 50 concurrent story generations within 30 seconds"""
        mock_generate, _ = mock_fast_openai

        def generate_story(story_id):
            """Generate a single story"""
            request_data = {"topic": f"adventure_{story_id}", "age": 8}
            response = client.post("/api/stories", json=request_data)
            return response.status_code, story_id

        start_time = time.time()

        # Use ThreadPoolExecutor for concurrent requests
        with ThreadPoolExecutor(max_workers=10) as executor:
            futures = [executor.submit(generate_story, i) for i in range(50)]
            results = []

            for future in as_completed(futures):
                status_code, story_id = future.result()
                results.append((status_code, story_id))

        end_time = time.time()
        total_time = end_time - start_time

        # All requests should succeed
        successful_requests = [r for r in results if r[0] == 201]
        assert (
            len(successful_requests) == 50
        ), f"Only {len(successful_requests)}/50 requests succeeded"

        # Should complete within 30 seconds
        assert (
            total_time < 30.0
        ), f"Total time {total_time:.2f}s exceeds 30s requirement"

        # Calculate throughput
        throughput = 50 / total_time
        assert (
            throughput > 1.5
        ), f"Throughput {throughput:.2f} req/s below minimum 1.5 req/s"

    def test_database_query_performance_with_many_stories(
        self, client, mock_fast_openai
    ):
        """Database queries should remain fast even with many stories"""
        mock_generate, _ = mock_fast_openai

        # Create 1000 stories
        for i in range(1000):
            request_data = {"topic": f"story_{i}", "age": 8}
            response = client.post("/api/stories", json=request_data)
            assert response.status_code == 201

        # Test story retrieval performance
        start_time = time.time()
        response = client.get("/api/stories")
        end_time = time.time()

        query_time = end_time - start_time

        assert response.status_code == 200
        assert (
            query_time < 0.5
        ), f"Query time {query_time:.3f}s exceeds 500ms with 1000 stories"

        # Test individual story retrieval
        start_time = time.time()
        response = client.get("/api/stories/500")
        end_time = time.time()

        individual_query_time = end_time - start_time

        assert response.status_code == 200
        assert (
            individual_query_time < 0.05
        ), f"Individual query time {individual_query_time:.3f}s exceeds 50ms"

    def test_memory_usage_stability(self, client, mock_fast_openai):
        """Memory usage should remain stable during extended operation"""
        mock_generate, _ = mock_fast_openai

        process = psutil.Process(os.getpid())
        initial_memory = process.memory_info().rss / 1024 / 1024  # MB

        # Generate 100 stories to simulate extended usage
        for i in range(100):
            request_data = {"topic": f"memory_test_{i}", "age": 8}
            response = client.post("/api/stories", json=request_data)
            assert response.status_code == 201

            # Check memory every 20 requests
            if i % 20 == 0:
                current_memory = process.memory_info().rss / 1024 / 1024  # MB
                memory_increase = current_memory - initial_memory

                # Memory should not increase by more than 50MB
                assert (
                    memory_increase < 50
                ), f"Memory increased by {memory_increase:.1f}MB after {i} requests"

    def test_translation_cache_memory_efficiency(self, client, mock_fast_openai):
        """Translation cache should not consume excessive memory"""
        _, mock_translate = mock_fast_openai

        process = psutil.Process(os.getpid())
        initial_memory = process.memory_info().rss / 1024 / 1024  # MB

        # Create many unique translations
        for i in range(1000):
            request_data = {"word": f"word_{i}", "story_id": 1}
            response = client.post("/api/translate", json=request_data)
            assert response.status_code == 200

        final_memory = process.memory_info().rss / 1024 / 1024  # MB
        memory_increase = final_memory - initial_memory

        # Cache should not use more than 10MB for 1000 translations
        assert (
            memory_increase < 10
        ), f"Translation cache used {memory_increase:.1f}MB for 1000 entries"

    def test_response_time_under_load(self, client, mock_fast_openai):
        """Response times should remain reasonable under sustained load"""
        mock_generate, mock_translate = mock_fast_openai

        response_times = []

        def make_request():
            """Make a request and measure response time"""
            start_time = time.time()
            response = client.post(
                "/api/stories", json={"topic": "load_test", "age": 8}
            )
            end_time = time.time()
            return end_time - start_time, response.status_code

        # Simulate sustained load with multiple threads
        with ThreadPoolExecutor(max_workers=5) as executor:
            # Submit 100 requests over time
            futures = []
            for i in range(100):
                future = executor.submit(make_request)
                futures.append(future)

                # Add small delay to simulate realistic traffic
                time.sleep(0.05)

            # Collect results
            for future in as_completed(futures):
                response_time, status_code = future.result()
                if status_code == 201:
                    response_times.append(response_time)

        # Analyze response times
        avg_response_time = sum(response_times) / len(response_times)
        max_response_time = max(response_times)
        p95_response_time = sorted(response_times)[int(len(response_times) * 0.95)]

        assert (
            avg_response_time < 1.0
        ), f"Average response time {avg_response_time:.3f}s exceeds 1s"
        assert (
            max_response_time < 5.0
        ), f"Max response time {max_response_time:.3f}s exceeds 5s"
        assert (
            p95_response_time < 2.0
        ), f"95th percentile {p95_response_time:.3f}s exceeds 2s"

    def test_database_connection_pool_performance(self, client, mock_fast_openai):
        """Database connection pool should handle concurrent requests efficiently"""
        mock_generate, _ = mock_fast_openai

        def concurrent_database_operation(thread_id):
            """Perform database operations concurrently"""
            results = []

            for i in range(10):
                # Create story
                start_time = time.time()
                response = client.post(
                    "/api/stories",
                    json={"topic": f"thread_{thread_id}_story_{i}", "age": 8},
                )
                create_time = time.time() - start_time
                results.append(("create", create_time, response.status_code))

                if response.status_code == 201:
                    story_id = response.get_json()["id"]

                    # Retrieve story
                    start_time = time.time()
                    response = client.get(f"/api/stories/{story_id}")
                    retrieve_time = time.time() - start_time
                    results.append(("retrieve", retrieve_time, response.status_code))

            return results

        # Run concurrent database operations
        with ThreadPoolExecutor(max_workers=10) as executor:
            futures = [
                executor.submit(concurrent_database_operation, i) for i in range(10)
            ]
            all_results = []

            for future in as_completed(futures):
                thread_results = future.result()
                all_results.extend(thread_results)

        # Analyze database operation times
        create_times = [r[1] for r in all_results if r[0] == "create" and r[2] == 201]
        retrieve_times = [
            r[1] for r in all_results if r[0] == "retrieve" and r[2] == 200
        ]

        avg_create_time = sum(create_times) / len(create_times) if create_times else 0
        avg_retrieve_time = (
            sum(retrieve_times) / len(retrieve_times) if retrieve_times else 0
        )

        assert (
            avg_create_time < 0.5
        ), f"Average create time {avg_create_time:.3f}s exceeds 500ms"
        assert (
            avg_retrieve_time < 0.1
        ), f"Average retrieve time {avg_retrieve_time:.3f}s exceeds 100ms"

    def test_openai_service_performance_with_retries(self):
        """OpenAI service should handle retries efficiently"""
        mock_config = Mock()
        mock_config.get.side_effect = lambda key, default=None: {
            "openai": {
                "api_key": "sk-test123",
                "model": "gpt-3.5-turbo",
                "max_retries": 3,
                "retry_delay_base": 1.0,
                "retry_delay_multiplier": 2.0,
                "timeout": 30,
                "requests_per_minute": 50
            }
        }.get(key, default)
        mock_config.get_word_count_for_age.return_value = {"min": 100, "max": 200}

        with patch("backend.services.openai_service.get_config", return_value=mock_config), \
             patch("backend.services.openai_service.openai.OpenAI") as mock_openai:
            mock_client = Mock()
            mock_openai.return_value = mock_client
            service = OpenAIService()

        # Import openai for proper exception types
        import openai

        # Mock openai.Timeout as a proper exception class
        class MockTimeout(Exception):
            pass

        # Patch the openai.Timeout to use our mock
        with patch("openai.Timeout", MockTimeout):
            # First set up the client to be used inside the service
            service._client = Mock()

            # Set up side effects - first two fail, third succeeds
            def side_effect_func(*args, **kwargs):
                call_count = getattr(side_effect_func, 'call_count', 0)
                side_effect_func.call_count = call_count + 1

                if call_count < 2:
                    raise MockTimeout("Timeout")
                else:
                    return Mock(choices=[Mock(message=Mock(content="Success story"))])

            service._client.chat.completions.create.side_effect = side_effect_func

            with patch("time.sleep"):
                start_time = time.time()
                story = service.generate_story("adventure", 8)
                end_time = time.time()

            total_time = end_time - start_time

            assert story == "Success story"
            assert (
                total_time < 1.0
            ), f"Retry logic took {total_time:.3f}s, should be under 1s"

    def test_large_story_content_handling(self, client, mock_fast_openai):
        """Should handle large story content efficiently"""
        mock_generate, _ = mock_fast_openai

        # Mock very long story
        large_story = "word " * 2000  # ~4000 words
        mock_generate.return_value = large_story

        start_time = time.time()
        response = client.post("/api/stories", json={"topic": "epic", "age": 16})
        end_time = time.time()

        processing_time = end_time - start_time

        assert response.status_code == 201
        assert (
            processing_time < 3.0
        ), f"Large story processing took {processing_time:.3f}s"

        # Verify storage and retrieval of large content
        story_id = response.get_json()["id"]

        start_time = time.time()
        response = client.get(f"/api/stories/{story_id}")
        end_time = time.time()

        retrieval_time = end_time - start_time

        assert response.status_code == 200
        assert retrieval_time < 0.2, f"Large story retrieval took {retrieval_time:.3f}s"


class TestChaosEngineering:
    """Test system behavior under adverse conditions"""

    @pytest.fixture
    def client(self):
        """Create test client for chaos testing"""
        app = create_app({"TESTING": True, "DATABASE_URI": "sqlite:///:memory:"})
        return app.test_client()

    def test_openai_service_completely_unavailable(self, client):
        """System should degrade gracefully when OpenAI is completely down"""
        with patch.object(
            OpenAIService,
            "generate_story",
            side_effect=Exception("Service unavailable"),
        ):
            response = client.post(
                "/api/stories", json={"topic": "adventure", "age": 8}
            )

            # Should return proper error code and message
            assert response.status_code in [502, 503]
            data = response.get_json()
            assert "error" in data
            assert "service unavailable" in data["error"].lower()

    def test_database_corruption_simulation(self, client):
        """System should handle database corruption gracefully"""
        with patch(
            "backend.models.db.session.commit",
            side_effect=Exception("Database corruption detected"),
        ):
            with patch.object(
                OpenAIService, "generate_story", return_value="Test story"
            ):
                response = client.post(
                    "/api/stories", json={"topic": "adventure", "age": 8}
                )

                # Should return database error
                assert response.status_code == 500
                data = response.get_json()
                assert "error" in data

    def test_memory_pressure_simulation(self, client, mock_fast_openai):
        """System should handle memory pressure without crashing"""
        mock_generate, _ = mock_fast_openai

        # Simulate memory pressure by creating many large objects
        memory_hogs = []

        try:
            # Create memory pressure
            for i in range(100):
                large_object = ["x" * 10000] * 100  # ~1MB each
                memory_hogs.append(large_object)

            # Try to generate story under memory pressure
            response = client.post(
                "/api/stories", json={"topic": "pressure_test", "age": 8}
            )

            # Should still work despite memory pressure
            assert response.status_code in [201, 503]  # Success or service unavailable

        finally:
            # Clean up memory
            del memory_hogs

    def test_network_partition_simulation(self, client):
        """System should handle network partitions to external services"""
        import socket

        def connection_error(*args, **kwargs):
            raise socket.timeout("Network partition")

        with patch.object(
            OpenAIService, "generate_story", side_effect=connection_error
        ):
            response = client.post(
                "/api/stories", json={"topic": "adventure", "age": 8}
            )

            # Should return appropriate error
            assert response.status_code in [502, 503, 504]
            data = response.get_json()
            assert "error" in data

    def test_disk_full_simulation(self, client):
        """System should handle disk full scenarios"""

        def disk_full_error(*args, **kwargs):
            raise OSError("No space left on device")

        with patch("backend.models.db.session.add", side_effect=disk_full_error):
            with patch.object(
                OpenAIService, "generate_story", return_value="Test story"
            ):
                response = client.post(
                    "/api/stories", json={"topic": "adventure", "age": 8}
                )

                # Should return storage error
                assert response.status_code == 507  # Insufficient Storage
                data = response.get_json()
                assert "error" in data
                assert (
                    "storage" in data["error"].lower()
                    or "disk" in data["error"].lower()
                )
