#!/usr/bin/env python3
"""
Populate story cache with common combinations.
Simple. Direct. Works.

Usage:
    python populate_cache.py           # Actually populate cache
    python populate_cache.py --dry-run # Just show what would be cached
"""

import sys
import time
import logging
from pathlib import Path

# Add project root to path
project_root = Path(__file__).parent
sys.path.insert(0, str(project_root))

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from backend.models import Story, StoryCache, StoryScene
from backend.config import get_config
from backend.services.openai_service import OpenAIService, OpenAIError
from backend.services.cache_service import StoryCacheManager

# Set up logging - simple and direct
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(message)s',
    datefmt='%H:%M:%S'
)
logger = logging.getLogger(__name__)

# Topics that people actually use
TOPICS = [
    "space adventure",
    "friendly dragon",
    "magical forest",
    "robot friends",
    "ocean explorer",
    "dinosaur discovery",
    "princess castle",
    "pirate ship",
    "animal friends",
    "superhero",
    "time travel",
    "underwater city",
    "flying car",
    "magic school",
    "treasure hunt",
]

# Strategic ages - with ±1 flexibility, these cover most use cases
AGES = [4, 6, 8, 10, 12, 14, 16]

def get_db_session():
    """Get database session"""
    config = get_config()
    db_config = config.get("database", {})
    db_path = db_config.get("path", "database/stories.db")

    if db_path == ":memory:":
        db_url = "sqlite:///:memory:"
    else:
        db_file = Path(db_path)
        db_file.parent.mkdir(parents=True, exist_ok=True)
        db_url = f"sqlite:///{db_path}"

    engine = create_engine(db_url)
    Session = sessionmaker(bind=engine)
    return Session()

def check_if_cached(session, topic, age):
    """Check if story already cached"""
    cache_manager = StoryCacheManager(session)
    cached = cache_manager.find_cached_story(topic, age, use_flexibility=False)
    return cached is not None

def generate_and_cache(session, topic, age, dry_run=False):
    """Generate story and add to cache"""

    # Check if already cached
    if check_if_cached(session, topic, age):
        logger.info(f"✓ Already cached: '{topic}' age {age}")
        return True

    if dry_run:
        logger.info(f"[DRY RUN] Would generate: '{topic}' age {age}")
        return True

    logger.info(f"Generating: '{topic}' age {age}...")

    # Try up to 3 times
    for attempt in range(3):
        try:
            # Generate story using existing service
            openai_service = OpenAIService()
            story_data = openai_service.generate_story_with_scenes(topic, age)

            # Save story to database
            story = Story(
                topic=topic,
                age=age,
                content=story_data.get("full_text", "")
            )
            session.add(story)
            session.flush()  # Get story ID

            # Save scene data (without illustrations - lazy loading will handle that)
            if "scenes" in story_data and story_data["scenes"]:
                scene_count = 0
                for scene_info in story_data["scenes"]:
                    scene = StoryScene(
                        story_id=story.id,
                        scene_number=scene_info.get("scene_number", 0),
                        text=scene_info.get("text", ""),
                        visual_description=scene_info.get("visual_description", ""),
                        key_vocabulary=scene_info.get("key_vocabulary", []),
                        # Note: No illustration_url - will be generated lazily on first request
                        illustration_generated=False,
                        illustration_attempted_at=None
                    )
                    session.add(scene)
                    scene_count += 1

                logger.info(f"  Created {scene_count} scenes (illustrations deferred)")

            # Cache it
            cache_manager = StoryCacheManager(session)
            if cache_manager.cache_story(topic, age, story.id):
                session.commit()
                logger.info(f"✓ Cached: '{topic}' age {age} (story #{story.id})")
                return True
            else:
                session.rollback()
                logger.warning(f"Failed to cache: '{topic}' age {age}")

        except OpenAIError as e:
            logger.error(f"API error (attempt {attempt + 1}): {e}")
            if attempt == 2:
                logger.error(f"✗ Failed after 3 attempts: '{topic}' age {age}")
                return False
            time.sleep(2)  # Wait before retry

        except Exception as e:
            logger.error(f"Unexpected error: {e}")
            session.rollback()
            return False

    return False

def main():
    """Main function - populate the cache"""

    # Parse arguments - keep it simple
    dry_run = "--dry-run" in sys.argv

    if dry_run:
        logger.info("=== DRY RUN MODE - No stories will be generated ===")
    else:
        logger.info("=== Starting cache population ===")

    # Calculate total
    total = len(TOPICS) * len(AGES)
    logger.info(f"Topics: {len(TOPICS)}, Ages: {len(AGES)}, Total combinations: {total}")

    # Track progress
    completed = 0
    failed = 0
    skipped = 0

    # Get database session
    session = get_db_session()

    try:
        # Process each combination
        for topic in TOPICS:
            for age in AGES:
                # Check if already exists
                if check_if_cached(session, topic, age):
                    skipped += 1
                    logger.info(f"[{completed + failed + skipped}/{total}] Skipping existing: '{topic}' age {age}")
                    continue

                # Generate and cache
                if generate_and_cache(session, topic, age, dry_run):
                    completed += 1
                else:
                    failed += 1

                # Progress
                done = completed + failed + skipped
                logger.info(f"Progress: {done}/{total} ({100*done//total}%)")

                # Rate limiting - 50 requests per minute = 1.2 seconds between
                if not dry_run and done < total:
                    time.sleep(1.2)

    finally:
        session.close()

    # Summary
    logger.info("=== Cache Population Complete ===")
    logger.info(f"Completed: {completed}")
    logger.info(f"Skipped (already cached): {skipped}")
    logger.info(f"Failed: {failed}")
    logger.info(f"Total processed: {completed + failed + skipped}/{total}")

    if not dry_run:
        cost_estimate = completed * 0.002  # Rough estimate
        logger.info(f"Estimated cost: ${cost_estimate:.2f}")

    return 0 if failed == 0 else 1

if __name__ == "__main__":
    sys.exit(main())