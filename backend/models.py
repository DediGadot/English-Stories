"""
Database Models

SQLAlchemy models for stories and translations.
All constraints and sizes come from configuration.
"""

import logging
from datetime import datetime, timedelta
from typing import Any, Dict

from flask import current_app

from sqlalchemy import (Column, DateTime, ForeignKey, Index, Integer, String,
                        Text, JSON, Float, Boolean)
from sqlalchemy.orm import declarative_base, scoped_session
from sqlalchemy.orm import relationship, validates
from sqlalchemy.sql import func

from backend.config import get_config

Base = declarative_base()
logger = logging.getLogger(__name__)


class _DBProxy:
    """Minimal Flask-SQLAlchemy like proxy used in tests."""

    def __init__(self):
        self._session = _SessionProxy()

    @property
    def session(self):
        return self._session

    def create_all(self):
        manager = getattr(current_app, "db_manager", None)
        if manager:
            manager.create_tables()

    def drop_all(self):
        manager = getattr(current_app, "db_manager", None)
        if manager:
            manager.drop_tables()


class _SessionProxy:
    """Proxy that forwards attribute access to scoped session."""

    def _get_real_session(self):
        manager = getattr(current_app, "db_manager", None)
        if not manager:
            raise RuntimeError("Database manager not initialized")
        return manager.get_scoped_session()

    def __getattr__(self, item):
        session = self._get_real_session()
        return getattr(session, item)

    def __setattr__(self, key, value):
        if key.startswith("_"):
            object.__setattr__(self, key, value)
        else:
            session = self._get_real_session()
            setattr(session, key, value)


db = _DBProxy()


class Story(Base):
    """Story model for storing generated stories"""

    __tablename__ = "stories"

    id = Column(Integer, primary_key=True, autoincrement=True)
    topic = Column(String, nullable=False)
    age = Column(Integer, nullable=False)
    content = Column(Text, nullable=False)
    created_at = Column(DateTime, default=func.now(), nullable=False)

    # Relationships
    translations = relationship(
        "Translation", back_populates="story", cascade="all, delete-orphan"
    )
    scenes = relationship(
        "StoryScene", back_populates="story", cascade="all, delete-orphan", order_by="StoryScene.scene_number"
    )

    # Indexes for performance
    __table_args__ = (
        Index("idx_story_age", "age"),
        Index("idx_story_created_at", "created_at"),
        Index("idx_story_topic", "topic"),
    )

    @validates("topic")
    def validate_topic(self, key: str, topic: str) -> str:
        """Validate topic against configuration"""
        if not topic or not topic.strip():
            raise ValueError("Topic cannot be empty")

        topic = topic.strip()
        config = get_config()
        ui_config = config.get("ui.topic", {})

        min_length = ui_config.get("min_length", 2)
        max_length = ui_config.get("max_length", 100)

        if len(topic) < min_length:
            raise ValueError(f"Topic must be at least {min_length} characters")

        if len(topic) > max_length:
            raise ValueError(f"Topic must be no more than {max_length} characters")

        return topic

    @validates("age")
    def validate_age(self, key: str, age: int) -> int:
        """Validate age against configuration"""
        if not isinstance(age, int):
            raise ValueError("Age must be an integer")

        config = get_config()
        ui_config = config.get("ui.age", {})

        min_age = ui_config.get("min_value", 3)
        max_age = ui_config.get("max_value", 99)

        if age < min_age:
            raise ValueError(f"Age must be at least {min_age}")

        if age > max_age:
            raise ValueError(f"Age must be no more than {max_age}")

        return age

    @validates("content")
    def validate_content(self, key: str, content: str) -> str:
        """Validate story content"""
        if not content or not content.strip():
            raise ValueError("Story content cannot be empty")

        content = content.strip()

        # Check content length against age-appropriate ranges
        config = get_config()
        word_count_range = (
            config.get_word_count_for_age(self.age)
            if hasattr(self, "age") and self.age
            else None
        )

        if word_count_range:
            word_count = len(content.split())
            min_words = word_count_range.get("min", 0)
            max_words = word_count_range.get("max", 1000)

            if word_count < min_words:
                logger.warning(
                    "Story shorter than configured minimum: %s words (minimum %s)",
                    word_count,
                    min_words,
                )

            if word_count > max_words * 1.5:  # Allow some flexibility
                logger.warning(
                    "Story longer than configured maximum: %s words (maximum ~%s)",
                    word_count,
                    max_words,
                )

        return content

    def to_dict(self) -> Dict[str, Any]:
        """Convert story to dictionary"""
        return {
            "id": self.id,
            "topic": self.topic,
            "age": self.age,
            "content": self.content,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "word_count": len(self.content.split()) if self.content else 0,
        }

    def get_word_count(self) -> int:
        """Get word count of story content"""
        return len(self.content.split()) if self.content else 0

    def is_age_appropriate(self) -> bool:
        """Check if story length is appropriate for age"""
        config = get_config()
        word_count_range = config.get_word_count_for_age(self.age)
        word_count = self.get_word_count()

        return word_count_range["min"] <= word_count <= word_count_range["max"]

    def has_scenes(self) -> bool:
        """Check if story has scene data"""
        return bool(self.scenes)

    def needs_illustrations(self) -> bool:
        """Check if story has scenes that need illustrations"""
        if not self.has_scenes():
            return False
        return any(scene.needs_illustration() for scene in self.scenes)

    def get_scenes_needing_illustrations(self) -> list:
        """Get list of scenes that need illustration generation"""
        if not self.has_scenes():
            return []
        return [scene for scene in self.scenes if scene.needs_illustration()]

    def __repr__(self) -> str:
        return (
            f"<Story(id={self.id}, topic='{self.topic}', age={self.age}, "
            f"words={self.get_word_count()})>"
        )


class StoryScene(Base):
    """Story Scene model for visual storytelling"""

    __tablename__ = "story_scenes"

    id = Column(Integer, primary_key=True, autoincrement=True)
    story_id = Column(Integer, ForeignKey("stories.id"), nullable=False)
    scene_number = Column(Integer, nullable=False)
    text = Column(Text, nullable=False)
    visual_description = Column(Text, nullable=True)
    key_vocabulary = Column(JSON, nullable=True)  # List of important words for this scene
    illustration_url = Column(String, nullable=True)  # URL to generated illustration
    illustration_generated = Column(Boolean, default=False, nullable=False)  # Track if illustration exists
    illustration_attempted_at = Column(DateTime, nullable=True)  # Track generation attempts
    created_at = Column(DateTime, default=func.now(), nullable=False)

    # Relationship to story
    story = relationship("Story", back_populates="scenes")

    # Indexes for performance
    __table_args__ = (
        Index("idx_story_scene_story_id", "story_id"),
        Index("idx_story_scene_number", "story_id", "scene_number"),
    )

    @validates("scene_number")
    def validate_scene_number(self, key: str, scene_number: int) -> int:
        """Validate scene number"""
        if not isinstance(scene_number, int):
            raise ValueError("Scene number must be an integer")

        if scene_number < 1:
            raise ValueError("Scene number must be at least 1")

        return scene_number

    @validates("text")
    def validate_text(self, key: str, text: str) -> str:
        """Validate scene text"""
        if not text or not text.strip():
            raise ValueError("Scene text cannot be empty")

        return text.strip()

    @validates("key_vocabulary")
    def validate_key_vocabulary(self, key: str, vocabulary) -> list:
        """Validate vocabulary list"""
        if vocabulary is None:
            return []

        if not isinstance(vocabulary, list):
            raise ValueError("Key vocabulary must be a list")

        # Ensure all items are strings
        return [str(word) for word in vocabulary if word]

    def to_dict(self) -> Dict[str, Any]:
        """Convert scene to dictionary"""
        return {
            "id": self.id,
            "story_id": self.story_id,
            "scene_number": self.scene_number,
            "text": self.text,
            "visual_description": self.visual_description,
            "key_vocabulary": self.key_vocabulary or [],
            "illustration_url": self.illustration_url,
            "illustration_generated": self.illustration_generated,
            "illustration_attempted_at": self.illustration_attempted_at.isoformat() if self.illustration_attempted_at else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }

    def needs_illustration(self) -> bool:
        """Check if scene needs illustration generation"""
        # No illustration URL and hasn't been attempted yet
        return not self.illustration_url and not self.illustration_generated and not self.illustration_attempted_at

    def mark_illustration_attempted(self):
        """Mark that illustration generation was attempted"""
        from datetime import datetime
        self.illustration_attempted_at = datetime.utcnow()

    def mark_illustration_generated(self, url: str):
        """Mark that illustration was successfully generated"""
        from datetime import datetime
        self.illustration_url = url
        self.illustration_generated = True
        self.illustration_attempted_at = datetime.utcnow()

    def __repr__(self) -> str:
        return (
            f"<StoryScene(id={self.id}, story_id={self.story_id}, "
            f"scene_number={self.scene_number})>"
        )


class StoryCache(Base):
    """Story cache for topic/age combinations to avoid duplicate API calls"""

    __tablename__ = "story_cache"

    id = Column(Integer, primary_key=True, autoincrement=True)
    topic_normalized = Column(String, nullable=False)  # Normalized topic for matching
    age = Column(Integer, nullable=False)
    story_id = Column(Integer, ForeignKey("stories.id"), nullable=False)
    cache_key = Column(String, nullable=False, unique=True)  # MD5 hash of topic+age
    hit_count = Column(Integer, default=0, nullable=False)  # Track usage
    last_accessed = Column(DateTime, default=func.now(), nullable=False)
    created_at = Column(DateTime, default=func.now(), nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)  # For soft delete

    # Relationship to the cached story
    story = relationship("Story", backref="cache_entries")

    # Indexes for performance
    __table_args__ = (
        Index("idx_cache_key", "cache_key"),
        Index("idx_cache_topic_age", "topic_normalized", "age"),
        Index("idx_cache_created", "created_at"),
        Index("idx_cache_active", "is_active"),
    )

    @validates("topic_normalized")
    def validate_topic_normalized(self, key: str, topic: str) -> str:
        """Validate normalized topic"""
        if not topic or not topic.strip():
            raise ValueError("Topic cannot be empty")
        return topic.strip().lower()

    @validates("age")
    def validate_age(self, key: str, age: int) -> int:
        """Validate age"""
        if not isinstance(age, int):
            raise ValueError("Age must be an integer")
        if age < 3 or age > 99:
            raise ValueError("Age must be between 3 and 99")
        return age

    def is_expired(self) -> bool:
        """Check if cache entry is expired based on TTL"""
        if not self.created_at:
            return True

        config = get_config()
        cache_ttl = config.get("story_generation", {}).get("cache_ttl", 3600)  # Default 1 hour

        age_seconds = (datetime.utcnow() - self.created_at).total_seconds()
        return age_seconds > cache_ttl

    def update_hit_count(self) -> None:
        """Update hit count and last accessed time"""
        self.hit_count += 1
        self.last_accessed = datetime.utcnow()

    def to_dict(self) -> Dict[str, Any]:
        """Convert cache entry to dictionary"""
        return {
            "id": self.id,
            "topic_normalized": self.topic_normalized,
            "age": self.age,
            "story_id": self.story_id,
            "cache_key": self.cache_key,
            "hit_count": self.hit_count,
            "last_accessed": self.last_accessed.isoformat() if self.last_accessed else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "is_expired": self.is_expired(),
            "is_active": self.is_active,
        }

    @classmethod
    def cleanup_expired(cls, session) -> int:
        """Remove expired cache entries"""
        config = get_config()
        cache_ttl = config.get("story_generation", {}).get("cache_ttl", 3600)

        cutoff_time = datetime.utcnow() - timedelta(seconds=cache_ttl)
        expired_count = session.query(cls).filter(
            cls.created_at < cutoff_time,
            cls.is_active == True
        ).count()

        # Soft delete expired entries
        session.query(cls).filter(
            cls.created_at < cutoff_time,
            cls.is_active == True
        ).update({"is_active": False})
        session.commit()

        return expired_count

    @classmethod
    def find_cached_story(cls, session, topic: str, age: int, age_flexibility: int = 0):
        """Find a cached story for the given topic and age with optional flexibility"""
        from backend.services.cache_service import CacheKeyService

        cache_service = CacheKeyService()
        normalized_topic = cache_service.normalize_topic(topic)

        # Build query with appropriate age filter
        if age_flexibility > 0:
            # Use age flexibility range
            query = session.query(cls).filter(
                cls.topic_normalized == normalized_topic,
                cls.age.between(age - age_flexibility, age + age_flexibility),
                cls.is_active == True
            )
        else:
            # Exact age match only
            query = session.query(cls).filter(
                cls.topic_normalized == normalized_topic,
                cls.age == age,
                cls.is_active == True
            )

        # Get the most recently cached entry
        cache_entry = query.order_by(cls.created_at.desc()).first()

        if cache_entry and not cache_entry.is_expired():
            return cache_entry

        return None

    def __repr__(self) -> str:
        return (
            f"<StoryCache(id={self.id}, topic='{self.topic_normalized}', "
            f"age={self.age}, hits={self.hit_count})>"
        )


class Translation(Base):
    """Translation model for caching word translations"""

    __tablename__ = "translations"

    id = Column(Integer, primary_key=True, autoincrement=True)
    word = Column(String, nullable=False)
    translation = Column(String, nullable=False)
    story_id = Column(
        Integer, ForeignKey("stories.id"), nullable=True
    )  # Optional association
    created_at = Column(DateTime, default=func.now(), nullable=False)

    # Relationship to story
    story = relationship("Story", back_populates="translations")

    # Indexes for performance
    __table_args__ = (
        Index("idx_translation_word", "word"),
        Index("idx_translation_story_id", "story_id"),
        Index("idx_translation_created_at", "created_at"),
        Index("idx_translation_word_unique", "word", unique=True),  # Cache by word
    )

    @validates("word")
    def validate_word(self, key: str, word: str) -> str:
        """Validate word against configuration"""
        if not word or not word.strip():
            raise ValueError("Word cannot be empty")

        word = word.strip().lower()
        config = get_config()
        translation_config = config.get("translation", {})

        min_length = translation_config.get("min_word_length", 1)
        max_length = translation_config.get("max_word_length", 50)

        if len(word) < min_length:
            raise ValueError(f"Word must be at least {min_length} characters")

        if len(word) > max_length:
            raise ValueError(f"Word must be no more than {max_length} characters")

        # Validate allowed characters
        allowed_chars = set(
            translation_config.get("allowed_characters", "abcdefghijklmnopqrstuvwxyz'-")
        )
        word_chars = set(word.lower())

        if not word_chars.issubset(allowed_chars):
            invalid_chars = word_chars - allowed_chars
            raise ValueError(f"Word contains invalid characters: {invalid_chars}")

        return word

    @validates("translation")
    def validate_translation(self, key: str, translation: str) -> str:
        """Validate translation text"""
        if not translation or not translation.strip():
            raise ValueError("Translation cannot be empty")

        return translation.strip()

    def to_dict(self) -> Dict[str, Any]:
        """Convert translation to dictionary"""
        return {
            "id": self.id,
            "word": self.word,
            "translation": self.translation,
            "story_id": self.story_id,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "cached": True,  # All stored translations are cached
        }

    def is_expired(self) -> bool:
        """Check if translation cache entry is expired"""
        if not self.created_at:
            return True

        config = get_config()
        cache_ttl = config.get("translation.cache_ttl", 86400)  # Default 24 hours

        age_seconds = (datetime.utcnow() - self.created_at).total_seconds()
        return age_seconds > cache_ttl

    @classmethod
    def cleanup_expired(cls, session) -> int:
        """Remove expired translation cache entries"""
        config = get_config()
        cache_ttl = config.get("translation.cache_ttl", 86400)

        cutoff_time = datetime.utcnow() - timedelta(seconds=cache_ttl)
        expired_count = session.query(cls).filter(cls.created_at < cutoff_time).count()

        session.query(cls).filter(cls.created_at < cutoff_time).delete()
        session.commit()

        return expired_count

    def __repr__(self) -> str:
        return (
            f"<Translation(id={self.id}, word='{self.word}', "
            f"translation='{self.translation}')>"
        )


class DatabaseManager:
    """Database operations manager"""

    def __init__(self, engine, session_factory):
        self.engine = engine
        self.session_factory = session_factory
        self._scoped_session = scoped_session(session_factory)

    def create_tables(self) -> None:
        """Create all database tables"""
        Base.metadata.create_all(self.engine)

    def drop_tables(self) -> None:
        """Drop all database tables"""
        self._scoped_session.remove()
        Base.metadata.drop_all(self.engine)

    def get_session(self):
        """Get database session"""
        return self.session_factory()

    def get_scoped_session(self):
        """Get scoped session tied to application context"""
        return self._scoped_session

    def get_story_stats(self) -> Dict[str, Any]:
        """Get statistics about stored stories"""
        with self.get_session() as session:
            total_stories = session.query(Story).count()
            if total_stories == 0:
                return {
                    "total_stories": 0,
                    "age_distribution": {},
                    "average_word_count": 0,
                    "latest_story_date": None,
                }

            # Age distribution
            age_stats = (
                session.query(Story.age, func.count(Story.id)).group_by(Story.age).all()
            )
            age_distribution = {age: count for age, count in age_stats}

            # Average word count (approximate)
            stories = session.query(Story.content).all()
            word_counts = [len(content[0].split()) for content in stories if content[0]]
            avg_word_count = sum(word_counts) / len(word_counts) if word_counts else 0

            # Latest story date
            latest_story = (
                session.query(Story.created_at)
                .order_by(Story.created_at.desc())
                .first()
            )
            latest_date = latest_story[0].isoformat() if latest_story else None

            return {
                "total_stories": total_stories,
                "age_distribution": age_distribution,
                "average_word_count": round(avg_word_count, 1),
                "latest_story_date": latest_date,
            }

    def get_translation_stats(self) -> Dict[str, Any]:
        """Get statistics about cached translations"""
        with self.get_session() as session:
            total_translations = session.query(Translation).count()
            if total_translations == 0:
                return {
                    "total_translations": 0,
                    "cache_hit_potential": 0,
                    "expired_entries": 0,
                }

            # Count expired entries
            config = get_config()
            cache_ttl = config.get("translation.cache_ttl", 86400)
            cutoff_time = datetime.utcnow() - timedelta(seconds=cache_ttl)
            expired_count = (
                session.query(Translation)
                .filter(Translation.created_at < cutoff_time)
                .count()
            )

            return {
                "total_translations": total_translations,
                "cache_hit_potential": total_translations - expired_count,
                "expired_entries": expired_count,
            }

    def maintenance_cleanup(self) -> Dict[str, int]:
        """Perform database maintenance cleanup"""
        results = {}

        with self.get_session() as session:
            # Clean up expired translations
            expired_cleaned = Translation.cleanup_expired(session)
            results["expired_translations_cleaned"] = expired_cleaned

            # TODO: Add other cleanup tasks as needed
            # - Remove orphaned translations
            # - Archive old stories
            # - Optimize database

            session.commit()

        return results
