#!/usr/bin/env python3
"""
Database Migration: Add Illustration Tracking to StoryScene

Adds two new columns to the story_scenes table:
- illustration_generated (BOOLEAN, default FALSE)
- illustration_attempted_at (DATETIME, nullable)

These columns enable lazy illustration generation by tracking whether
illustrations have been generated or attempted for each scene.

Usage:
    python migrate_add_illustration_tracking.py
"""

import sys
import sqlite3
from pathlib import Path

# Add project root to path
project_root = Path(__file__).parent
sys.path.insert(0, str(project_root))

from backend.config import get_config


def run_migration():
    """Run the migration to add illustration tracking columns"""

    print("=== Database Migration: Add Illustration Tracking ===")

    # Get database path from config
    config = get_config()
    db_config = config.get("database", {})
    db_path = db_config.get("path", "database/stories.db")

    if db_path == ":memory:":
        print("Error: Cannot migrate in-memory database")
        return False

    db_file = Path(db_path)
    if not db_file.exists():
        print(f"Error: Database file not found: {db_path}")
        return False

    print(f"Database: {db_path}")

    # Connect to database
    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()

    try:
        # Check if columns already exist
        cursor.execute("PRAGMA table_info(story_scenes)")
        columns = {row[1]: row for row in cursor.fetchall()}

        needs_migration = False

        if "illustration_generated" not in columns:
            print("✓ Need to add: illustration_generated")
            needs_migration = True
        else:
            print("⊘ Column already exists: illustration_generated")

        if "illustration_attempted_at" not in columns:
            print("✓ Need to add: illustration_attempted_at")
            needs_migration = True
        else:
            print("⊘ Column already exists: illustration_attempted_at")

        if not needs_migration:
            print("\n✓ Migration already applied - nothing to do")
            return True

        print("\nApplying migration...")

        # Add illustration_generated column
        if "illustration_generated" not in columns:
            cursor.execute("""
                ALTER TABLE story_scenes
                ADD COLUMN illustration_generated BOOLEAN NOT NULL DEFAULT 0
            """)
            print("✓ Added column: illustration_generated")

        # Add illustration_attempted_at column
        if "illustration_attempted_at" not in columns:
            cursor.execute("""
                ALTER TABLE story_scenes
                ADD COLUMN illustration_attempted_at DATETIME
            """)
            print("✓ Added column: illustration_attempted_at")

        # Update existing scenes with illustrations to mark them as generated
        cursor.execute("""
            UPDATE story_scenes
            SET illustration_generated = 1,
                illustration_attempted_at = created_at
            WHERE illustration_url IS NOT NULL
        """)
        updated_count = cursor.rowcount
        print(f"✓ Marked {updated_count} existing scenes as having illustrations")

        # Commit changes
        conn.commit()

        # Verify migration
        cursor.execute("PRAGMA table_info(story_scenes)")
        columns_after = {row[1]: row for row in cursor.fetchall()}

        assert "illustration_generated" in columns_after, "Migration failed: illustration_generated not added"
        assert "illustration_attempted_at" in columns_after, "Migration failed: illustration_attempted_at not added"

        print("\n✓ Migration completed successfully!")

        # Show statistics
        cursor.execute("SELECT COUNT(*) FROM story_scenes")
        total_scenes = cursor.fetchone()[0]

        cursor.execute("SELECT COUNT(*) FROM story_scenes WHERE illustration_generated = 1")
        illustrated_scenes = cursor.fetchone()[0]

        cursor.execute("SELECT COUNT(*) FROM story_scenes WHERE illustration_url IS NOT NULL")
        scenes_with_urls = cursor.fetchone()[0]

        print(f"\nStatistics:")
        print(f"  Total scenes: {total_scenes}")
        print(f"  With illustration URLs: {scenes_with_urls}")
        print(f"  Marked as generated: {illustrated_scenes}")
        print(f"  Needing illustrations: {total_scenes - illustrated_scenes}")

        return True

    except Exception as e:
        print(f"\n✗ Migration failed: {e}")
        conn.rollback()
        return False

    finally:
        conn.close()


def main():
    """Main entry point"""
    success = run_migration()
    return 0 if success else 1


if __name__ == "__main__":
    sys.exit(main())