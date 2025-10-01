#!/usr/bin/env python3
"""
Database Migration: Add StoryCache Table

This script adds the story_cache table to support caching of story generation
for topic/age combinations, avoiding redundant OpenAI API calls.
"""

import logging
import sys
from pathlib import Path

# Add project root to path
project_root = Path(__file__).parent
sys.path.insert(0, str(project_root))

from sqlalchemy import create_engine, inspect
from backend.models import Base, StoryCache
from backend.config import get_config

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


def run_migration():
    """Run the migration to add the story_cache table"""
    try:
        # Get database configuration
        config = get_config()
        db_config = config.get("database", {})
        db_path = db_config.get("path", "database/stories.db")

        # Create database URL
        if db_path == ":memory:":
            db_url = "sqlite:///:memory:"
        else:
            # Ensure database directory exists
            db_file = Path(db_path)
            db_file.parent.mkdir(parents=True, exist_ok=True)
            db_url = f"sqlite:///{db_path}"

        logger.info(f"Connecting to database: {db_url}")

        # Create engine
        engine = create_engine(db_url)

        # Check if table already exists
        inspector = inspect(engine)
        existing_tables = inspector.get_table_names()

        if "story_cache" in existing_tables:
            logger.warning("Table 'story_cache' already exists. Skipping migration.")

            # Show current table structure
            columns = inspector.get_columns("story_cache")
            logger.info("Current columns in story_cache table:")
            for col in columns:
                logger.info(f"  - {col['name']}: {col['type']}")

            return True

        # Create the new table
        logger.info("Creating story_cache table...")

        # Only create the StoryCache table (not all tables)
        StoryCache.__table__.create(engine)

        logger.info("Successfully created story_cache table")

        # Verify creation
        inspector = inspect(engine)
        if "story_cache" in inspector.get_table_names():
            columns = inspector.get_columns("story_cache")
            logger.info("Created columns in story_cache table:")
            for col in columns:
                logger.info(f"  - {col['name']}: {col['type']}")

            # Show indexes
            indexes = inspector.get_indexes("story_cache")
            if indexes:
                logger.info("Created indexes:")
                for idx in indexes:
                    logger.info(f"  - {idx['name']}: {idx['column_names']}")

            return True
        else:
            logger.error("Failed to create story_cache table")
            return False

    except Exception as e:
        logger.error(f"Migration failed: {e}")
        return False


if __name__ == "__main__":
    logger.info("Starting database migration: Add StoryCache table")

    if run_migration():
        logger.info("Migration completed successfully")
        sys.exit(0)
    else:
        logger.error("Migration failed")
        sys.exit(1)