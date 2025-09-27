"""
Test Configuration and Fixtures

Central configuration for all backend tests:
- Database setup and teardown
- Mock configurations
- Common test data
- Shared test utilities
"""

import os
import tempfile
from unittest.mock import Mock, patch

import pytest

from backend.app import create_app
from backend.models import Story, Translation, Base


@pytest.fixture(scope="session")
def app():
    """Create application for testing"""
    # Create temporary database
    db_fd, db_path = tempfile.mkstemp()

    app = create_app(
        {
            "TESTING": True,
            "DATABASE_URI": f"sqlite:///{db_path}",
            "WTF_CSRF_ENABLED": False,
            "OPENAI_API_KEY": "test_key_for_testing",
        }
    )

    # Create database tables
    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker

    engine = create_engine(f"sqlite:///{db_path}")
    Base.metadata.create_all(engine)

    with app.app_context():
        yield app

    os.close(db_fd)
    os.unlink(db_path)


@pytest.fixture
def client(app):
    """Create test client"""
    return app.test_client()


@pytest.fixture
def app_context(app):
    """Provide application context for tests"""
    with app.app_context():
        yield


@pytest.fixture
def db_session(app_context):
    """Provide database session for tests"""
    from sqlalchemy.orm import scoped_session, sessionmaker
    from sqlalchemy import create_engine

    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    session = scoped_session(sessionmaker(bind=engine))

    yield session

    session.rollback()
    session.close()


@pytest.fixture
def sample_story():
    """Sample story for testing"""
    return {
        "topic": "space adventure",
        "age": 8,
        "content": (
            "Once upon a time, a brave astronaut named Sam discovered a mysterious "
            "planet filled with friendly alien creatures who loved to play games "
            "and share stories about their colorful world."
        ),
    }


@pytest.fixture
def sample_stories():
    """Multiple sample stories for testing"""
    return [
        {
            "topic": "dragons",
            "age": 5,
            "content": (
                "A friendly dragon lived in a magical castle and loved to help "
                "children learn new things."
            ),
        },
        {
            "topic": "ocean adventure",
            "age": 10,
            "content": (
                "Deep beneath the ocean waves, marine biologist Dr. Sarah discovered "
                "a hidden underwater city populated by intelligent sea creatures who "
                "had developed their own advanced technology."
            ),
        },
        {
            "topic": "time travel",
            "age": 14,
            "content": (
                "When sixteen-year-old Alex accidentally activated her grandmother's "
                "mysterious pocket watch, she found herself transported to ancient "
                "Rome "
                "where she had to use her modern knowledge to help solve a historical "
                "mystery while finding a way back to her own time."
            ),
        },
    ]


@pytest.fixture
def hebrew_translations():
    """Sample Hebrew translations for testing"""
    return {
        "adventure": "הרפתקה",
        "dragon": "דרקון",
        "castle": "טירה",
        "ocean": "אוקיינוס",
        "planet": "כוכב לכת",
        "astronaut": "אסטרונאוט",
        "magical": "קסום",
        "friendly": "ידידותי",
        "mysterious": "מסתורי",
        "brave": "אמיץ",
    }


@pytest.fixture
def mock_openai_responses():
    """Mock OpenAI API responses for consistent testing"""
    return {
        "story_age_3": (
            "A little cat played in the garden. The cat was happy. The sun was "
            "bright. The cat slept under a tree."
        ),
        "story_age_8": (
            "Once upon a time, there was a brave young explorer named Maya who "
            "discovered a hidden cave filled with sparkling crystals that glowed "
            "with magical light."
        ),
        "story_age_15": (
            "In the year 2157, Dr. Elena Vasquez made a groundbreaking discovery "
            "that would change humanity's understanding of quantum physics forever. "
            "While conducting experiments in her laboratory on Mars Colony Beta, "
            "she observed particles behaving in ways that defied all known "
            "scientific principles."
        ),
        "translation_adventure": "הרפתקה",
        "translation_dragon": "דרקון",
        "translation_error": "ERROR: Cannot translate non-English word",
    }


@pytest.fixture
def mock_openai_client():
    """Mock OpenAI client for service testing"""
    with patch("openai.OpenAI") as mock_client:
        mock_instance = Mock()
        mock_client.return_value = mock_instance
        yield mock_instance


@pytest.fixture
def create_story_in_db(db_session):
    """Helper to create stories in test database"""

    def _create_story(topic="test", age=8, content="Test story content"):
        story = Story(topic=topic, age=age, content=content)
        db_session.add(story)
        db_session.commit()
        return story

    return _create_story


@pytest.fixture
def create_translation_in_db(db_session):
    """Helper to create translations in test database"""

    def _create_translation(word="test", translation="בדיקה", story_id=None):
        translation = Translation(word=word, translation=translation, story_id=story_id)
        db_session.add(translation)
        db_session.commit()
        return translation

    return _create_translation


@pytest.fixture
def valid_story_data():
    """Valid story data for API testing"""
    return {"topic": "space adventure", "age": 8}


@pytest.fixture
def valid_translation_data():
    """Valid translation data for API testing"""
    return {"word": "adventure", "story_id": 1}


@pytest.fixture
def invalid_story_data():
    """Invalid story data for validation testing"""
    return [
        {"topic": "", "age": 8},  # Empty topic
        {"topic": "test", "age": 2},  # Age too young
        {"topic": "test", "age": 101},  # Age too old
        {"topic": "a" * 101, "age": 8},  # Topic too long
        {"age": 8},  # Missing topic
        {"topic": "test"},  # Missing age
        {"topic": 123, "age": 8},  # Invalid topic type
        {"topic": "test", "age": "eight"},  # Invalid age type
    ]


@pytest.fixture
def invalid_translation_data():
    """Invalid translation data for validation testing"""
    return [
        {"word": "", "story_id": 1},  # Empty word
        {"word": "   ", "story_id": 1},  # Whitespace word
        {"word": "test"},  # Missing story_id
        {"story_id": 1},  # Missing word
        {"word": "a" * 101, "story_id": 1},  # Word too long
        {"word": 123, "story_id": 1},  # Invalid word type
        {"word": "test", "story_id": "one"},  # Invalid story_id type
    ]


@pytest.fixture
def mock_time():
    """Mock time for testing timeouts and delays"""
    with patch("time.time") as mock_time_func:
        mock_time_func.return_value = 1640995200.0  # Fixed timestamp
        yield mock_time_func


@pytest.fixture
def mock_sleep():
    """Mock sleep for testing retry logic"""
    with patch("time.sleep") as mock_sleep_func:
        yield mock_sleep_func


@pytest.fixture
def capture_logs():
    """Capture log messages for testing"""
    import logging
    from io import StringIO

    log_stream = StringIO()
    handler = logging.StreamHandler(log_stream)
    logger = logging.getLogger("backend")
    logger.addHandler(handler)
    logger.setLevel(logging.DEBUG)

    yield log_stream

    logger.removeHandler(handler)


@pytest.fixture
def temp_config_file():
    """Create temporary configuration file for testing"""
    import yaml

    config_data = {
        "openai": {
            "api_key": "test_api_key",
            "model": "gpt-3.5-turbo",
            "temperature": 0.7,
        },
        "database": {"path": ":memory:"},
        "story_generation": {"max_length_by_age": {3: 100, 6: 200, 9: 300, 13: 500}},
    }

    fd, path = tempfile.mkstemp(suffix=".yaml")
    with os.fdopen(fd, "w") as f:
        yaml.dump(config_data, f)

    yield path

    os.unlink(path)


@pytest.fixture
def performance_timer():
    """Timer for performance testing"""
    import time

    class Timer:
        def __init__(self):
            self.start_time = None
            self.end_time = None

        def start(self):
            self.start_time = time.time()

        def stop(self):
            self.end_time = time.time()

        @property
        def elapsed(self):
            if self.start_time is None or self.end_time is None:
                return None
            return self.end_time - self.start_time

    return Timer()


# Helper functions for tests
def assert_valid_story_response(response_data):
    """Assert that story response has all required fields"""
    required_fields = ["id", "topic", "age", "content", "created_at"]
    for field in required_fields:
        assert field in response_data, f"Missing required field: {field}"

    assert isinstance(response_data["id"], int)
    assert isinstance(response_data["topic"], str)
    assert isinstance(response_data["age"], int)
    assert isinstance(response_data["content"], str)
    assert len(response_data["content"]) > 0


def assert_valid_translation_response(response_data):
    """Assert that translation response has all required fields"""
    required_fields = ["word", "translation", "cached"]
    for field in required_fields:
        assert field in response_data, f"Missing required field: {field}"

    assert isinstance(response_data["word"], str)
    assert isinstance(response_data["translation"], str)
    assert isinstance(response_data["cached"], bool)
    assert len(response_data["word"]) > 0
    assert len(response_data["translation"]) > 0


def assert_error_response(response_data, expected_status=None):
    """Assert that error response has proper structure"""
    assert "error" in response_data, "Error response missing 'error' field"
    assert isinstance(response_data["error"], str)
    assert len(response_data["error"]) > 0

    if expected_status:
        assert "status" in response_data
        assert response_data["status"] == expected_status


# Test data generators
def generate_story_content(word_count):
    """Generate story content with specific word count"""
    words = [
        "adventure",
        "magical",
        "forest",
        "dragon",
        "castle",
        "princess",
        "knight",
        "quest",
        "treasure",
        "brave",
        "mysterious",
        "enchanted",
    ]

    content = []
    while len(content) < word_count:
        content.extend(words)

    return " ".join(content[:word_count])


def generate_age_appropriate_content(age):
    """Generate age-appropriate story content"""
    if age <= 5:
        return "A cat played. The cat was happy. The sun was bright."
    elif age <= 8:
        return (
            "Once upon a time, there was a brave cat who went on a magical "
            "adventure through the forest."
        )
    elif age <= 12:
        return (
            "In a land far away, a young explorer discovered an ancient temple "
            "filled with mysterious artifacts that held the key to saving her "
            "village from an approaching storm."
        )
    else:
        return (
            "Dr. Sarah Mitchell, a renowned archaeologist, uncovered evidence of "
            "an advanced civilization that had mastered sustainable technology "
            "centuries before the industrial revolution, leading her to question "
            "everything she thought she knew about human history."
        )
