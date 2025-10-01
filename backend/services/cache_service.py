"""
Cache Service for Story Generation

Handles topic normalization, cache key generation, and intelligent caching logic
for story generation to avoid duplicate OpenAI API calls.
"""

import hashlib
import logging
import re
from typing import Optional, Dict, Any, List, Tuple
from datetime import datetime, timedelta

from sqlalchemy.orm import Session
from sqlalchemy.sql import func

from backend.config import get_config

logger = logging.getLogger(__name__)


class CacheKeyService:
    """Service for generating and managing cache keys"""

    # Common topic synonyms for normalization
    TOPIC_SYNONYMS = {
        "car": ["automobile", "vehicle", "auto"],
        "cat": ["kitten", "feline", "kitty"],
        "dog": ["puppy", "canine", "doggy"],
        "airplane": ["plane", "aircraft", "jet"],
        "train": ["locomotive", "railway", "railroad"],
        "ocean": ["sea", "marine", "water"],
        "space": ["cosmos", "universe", "galaxy"],
        "dinosaur": ["dino", "prehistoric"],
        "robot": ["android", "bot", "cyborg"],
        "princess": ["royal", "queen"],
        "dragon": ["beast", "monster"],
        "adventure": ["journey", "quest", "exploration"],
        "friend": ["buddy", "pal", "companion"],
        "magic": ["wizard", "sorcery", "enchantment"],
        "school": ["classroom", "education", "learning"],
        "sport": ["game", "athletics", "exercise"],
        "music": ["song", "melody", "rhythm"],
        "food": ["meal", "cooking", "eating"],
        "animal": ["creature", "beast", "wildlife"],
        "forest": ["woods", "jungle", "trees"],
    }

    def __init__(self):
        self.config = get_config()
        self._build_synonym_map()

    def _build_synonym_map(self):
        """Build reverse synonym mapping for efficient lookup"""
        self.synonym_map = {}
        for primary, synonyms in self.TOPIC_SYNONYMS.items():
            self.synonym_map[primary] = primary
            for synonym in synonyms:
                self.synonym_map[synonym.lower()] = primary

    def normalize_topic(self, topic: str) -> str:
        """
        Normalize topic string for consistent caching

        Args:
            topic: Raw topic string from user input

        Returns:
            Normalized topic string
        """
        if not topic:
            return ""

        # Convert to lowercase and strip whitespace
        normalized = topic.lower().strip()

        # Remove punctuation and extra spaces
        normalized = re.sub(r'[^\w\s]', '', normalized)
        normalized = re.sub(r'\s+', ' ', normalized)

        # Map synonyms to primary terms
        words = normalized.split()
        mapped_words = []
        for word in words:
            mapped = self.synonym_map.get(word, word)
            mapped_words.append(mapped)

        return ' '.join(mapped_words)

    def generate_cache_key(self, topic: str, age: int) -> str:
        """
        Generate a unique cache key for topic/age combination

        Args:
            topic: Raw topic string
            age: Age value

        Returns:
            MD5 hash of normalized topic and age
        """
        normalized_topic = self.normalize_topic(topic)
        key_string = f"{normalized_topic}:{age}"
        return hashlib.md5(key_string.encode()).hexdigest()

    def calculate_topic_similarity(self, topic1: str, topic2: str) -> float:
        """
        Calculate similarity score between two topics

        Args:
            topic1: First topic
            topic2: Second topic

        Returns:
            Similarity score between 0.0 and 1.0
        """
        norm1 = self.normalize_topic(topic1)
        norm2 = self.normalize_topic(topic2)

        if norm1 == norm2:
            return 1.0

        # Simple word overlap similarity
        words1 = set(norm1.split())
        words2 = set(norm2.split())

        if not words1 or not words2:
            return 0.0

        intersection = words1.intersection(words2)
        union = words1.union(words2)

        return len(intersection) / len(union) if union else 0.0


class StoryCacheManager:
    """Manager for story caching operations"""

    def __init__(self, session: Session):
        self.session = session
        self.config = get_config()
        self.cache_service = CacheKeyService()

    def find_cached_story(
        self,
        topic: str,
        age: int,
        use_flexibility: bool = True,
        ensure_illustrations: bool = True
    ) -> Optional[Dict[str, Any]]:
        """
        Find a cached story for the given topic and age

        Args:
            topic: Story topic
            age: Target age
            use_flexibility: Whether to use age flexibility
            ensure_illustrations: Whether to generate missing illustrations lazily

        Returns:
            Cached story data or None if not found
        """
        from backend.models import StoryCache

        # Get cache configuration
        cache_config = self.config.get("story_generation", {})
        cache_strategy = cache_config.get("cache_strategy", "intelligent")

        if cache_strategy == "disabled":
            return None

        age_flexibility = 0
        if use_flexibility and cache_strategy == "intelligent":
            age_flexibility = cache_config.get("cache_age_flexibility", 1)

        # Try to find cached story
        cache_entry = StoryCache.find_cached_story(
            self.session,
            topic,
            age,
            age_flexibility
        )

        if cache_entry:
            # Update hit count
            cache_entry.update_hit_count()
            # Note: Commit handled by caller's context manager

            logger.info(
                f"Cache hit for topic='{topic}', age={age} "
                f"(normalized='{cache_entry.topic_normalized}', hits={cache_entry.hit_count})"
            )

            # Get the cached story
            story = cache_entry.story

            # Lazy illustration generation if enabled and needed
            if ensure_illustrations and story.needs_illustrations():
                logger.info(f"Story {story.id} needs illustrations - generating lazily")
                self._generate_missing_illustrations(story, topic, age)

            # Build response with scene data
            result = {
                "id": story.id,
                "topic": story.topic,
                "age": story.age,
                "content": story.content,
                "created_at": story.created_at.isoformat() if story.created_at else None,
                "word_count": len(story.content.split()) if story.content else 0,
                "cache_hit": True,
                "cache_info": {
                    "cache_id": cache_entry.id,
                    "hit_count": cache_entry.hit_count,
                    "cached_at": cache_entry.created_at.isoformat(),
                    "age_matched": cache_entry.age,
                    "exact_match": cache_entry.age == age
                }
            }

            # Add scene data if available
            if story.has_scenes():
                from backend.models import StoryScene
                scenes_data = self.session.query(StoryScene).filter(
                    StoryScene.story_id == story.id
                ).order_by(StoryScene.scene_number).all()

                result["scenes"] = [scene.to_dict() for scene in scenes_data]

            return result

        logger.debug(f"Cache miss for topic='{topic}', age={age}")
        return None

    def _generate_missing_illustrations(self, story, topic: str, age: int) -> None:
        """
        Generate missing illustrations for a story's scenes (lazy loading)

        Args:
            story: Story model instance with scenes relationship loaded
            topic: Story topic for context
            age: Age for context
        """
        scenes_needing_illustrations = story.get_scenes_needing_illustrations()

        if not scenes_needing_illustrations:
            logger.debug(f"Story {story.id} has no scenes needing illustrations")
            return

        # Check if illustrations are enabled in config
        illustration_config = self.config.get("illustration", {})
        if not illustration_config.get("enabled", False):
            logger.info("Illustration generation disabled in config - skipping lazy loading")
            return

        logger.info(
            f"Generating {len(scenes_needing_illustrations)} missing illustrations "
            f"for story {story.id}"
        )

        try:
            from backend.services.illustration_service import IllustrationService
            illustration_service = IllustrationService()

            for scene in scenes_needing_illustrations:
                try:
                    # Mark attempt immediately to prevent duplicate generation
                    scene.mark_illustration_attempted()
                    self.session.flush()

                    # Generate illustration
                    illustration_url = illustration_service.generate_scene_illustration(
                        scene_description=scene.visual_description,
                        story_context=f"{topic} story for age {age}",
                        age_group=age,
                        style_override=None
                    )

                    if illustration_url:
                        # Mark as successfully generated
                        scene.mark_illustration_generated(illustration_url)
                        logger.info(
                            f"✓ Generated illustration for scene {scene.scene_number} "
                            f"of story {story.id}: {illustration_url}"
                        )
                    else:
                        logger.warning(
                            f"✗ Failed to generate illustration for scene {scene.scene_number} "
                            f"of story {story.id}"
                        )

                except Exception as e:
                    logger.error(
                        f"Error generating illustration for scene {scene.scene_number} "
                        f"of story {story.id}: {e}"
                    )
                    # Continue with other scenes even if one fails

            # Flush changes (commit handled by caller)
            self.session.flush()

            logger.info(
                f"Completed lazy illustration generation for story {story.id}"
            )

        except Exception as e:
            logger.error(f"Error initializing illustration service: {e}")
            # Continue without illustrations - don't break the cache hit

    def cache_story(self, topic: str, age: int, story_id: int) -> bool:
        """
        Cache a story for the given topic and age

        Args:
            topic: Original topic
            age: Age value
            story_id: ID of the story to cache

        Returns:
            True if cached successfully
        """
        from backend.models import StoryCache

        try:
            normalized_topic = self.cache_service.normalize_topic(topic)
            cache_key = self.cache_service.generate_cache_key(topic, age)

            # Check if cache entry already exists
            existing = self.session.query(StoryCache).filter(
                StoryCache.cache_key == cache_key
            ).first()

            if existing:
                # Update existing entry
                existing.story_id = story_id
                existing.created_at = datetime.utcnow()
                existing.is_active = True
                logger.info(f"Updated cache entry for key={cache_key}")
            else:
                # Create new cache entry
                cache_entry = StoryCache(
                    topic_normalized=normalized_topic,
                    age=age,
                    story_id=story_id,
                    cache_key=cache_key,
                    hit_count=0,
                    is_active=True
                )
                self.session.add(cache_entry)
                logger.info(f"Created cache entry for topic='{topic}', age={age}, key={cache_key}")

            # Note: Commit handled by caller's context manager
            return True

        except Exception as e:
            logger.error(f"Error caching story: {e}")
            # Note: Rollback handled by caller's context manager
            return False

    def get_cache_statistics(self) -> Dict[str, Any]:
        """
        Get cache statistics

        Returns:
            Dictionary with cache statistics
        """
        from backend.models import StoryCache
        from sqlalchemy import func

        try:
            total_entries = self.session.query(StoryCache).filter(
                StoryCache.is_active == True
            ).count()

            expired_entries = 0
            total_hits = 0

            if total_entries > 0:
                # Count expired entries
                cache_ttl = self.config.get("story_generation", {}).get("cache_ttl", 3600)
                cutoff_time = datetime.utcnow() - timedelta(seconds=cache_ttl)
                expired_entries = self.session.query(StoryCache).filter(
                    StoryCache.created_at < cutoff_time,
                    StoryCache.is_active == True
                ).count()

                # Sum total hits
                result = self.session.query(
                    func.sum(StoryCache.hit_count)
                ).filter(
                    StoryCache.is_active == True
                ).scalar()
                total_hits = result or 0

            # Get top cached topics
            top_topics = self.session.query(
                StoryCache.topic_normalized,
                func.sum(StoryCache.hit_count).label('total_hits')
            ).filter(
                StoryCache.is_active == True
            ).group_by(
                StoryCache.topic_normalized
            ).order_by(
                func.sum(StoryCache.hit_count).desc()
            ).limit(10).all()

            return {
                "total_entries": total_entries,
                "active_entries": total_entries - expired_entries,
                "expired_entries": expired_entries,
                "total_hits": total_hits,
                "average_hits": total_hits / total_entries if total_entries > 0 else 0,
                "top_topics": [
                    {"topic": topic, "hits": hits}
                    for topic, hits in top_topics
                ],
                "cache_ttl_seconds": self.config.get("story_generation", {}).get("cache_ttl", 3600),
                "cache_strategy": self.config.get("story_generation", {}).get("cache_strategy", "intelligent")
            }

        except Exception as e:
            logger.error(f"Error getting cache statistics: {e}")
            return {
                "error": str(e),
                "total_entries": 0
            }

    def invalidate_cache(self, topic: Optional[str] = None, age: Optional[int] = None) -> int:
        """
        Invalidate cache entries

        Args:
            topic: Optional topic to invalidate
            age: Optional age to invalidate

        Returns:
            Number of entries invalidated
        """
        from backend.models import StoryCache

        try:
            query = self.session.query(StoryCache).filter(
                StoryCache.is_active == True
            )

            if topic:
                normalized_topic = self.cache_service.normalize_topic(topic)
                query = query.filter(StoryCache.topic_normalized == normalized_topic)

            if age is not None:
                query = query.filter(StoryCache.age == age)

            count = query.count()
            query.update({"is_active": False})
            # Note: Commit handled by caller's context manager

            logger.info(f"Invalidated {count} cache entries")
            return count

        except Exception as e:
            logger.error(f"Error invalidating cache: {e}")
            # Note: Rollback handled by caller's context manager
            return 0