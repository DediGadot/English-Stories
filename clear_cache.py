#!/usr/bin/env python3
"""
Cache Clearing Utility

This script deletes all cache entries from the story cache database.
Use this when you need to force regeneration of all stories or clear corrupted cache data.
"""

import argparse
import sqlite3
import sys
from pathlib import Path


def clear_cache(db_path: str, include_old_stories: bool = False, verbose: bool = True):
    """
    Clear all cache entries from the database

    Args:
        db_path: Path to the SQLite database
        include_old_stories: If True, also delete stories older than the latest valid one
        verbose: Print detailed information
    """
    try:
        conn = sqlite3.connect(db_path)
        cursor = conn.cursor()

        # Delete all cache entries
        cursor.execute('SELECT COUNT(*) FROM story_cache')
        cache_count_before = cursor.fetchone()[0]

        cursor.execute('DELETE FROM story_cache')
        cache_deleted = cursor.rowcount

        if verbose:
            print(f"✓ Deleted {cache_deleted} cache entries (had {cache_count_before} total)")

        # Optionally delete old/corrupted stories
        stories_deleted = 0
        if include_old_stories:
            # Find the highest story ID that's valid
            cursor.execute('SELECT MAX(id) FROM stories')
            max_id_result = cursor.fetchone()

            if max_id_result and max_id_result[0]:
                max_id = max_id_result[0]
                # Keep only recent stories (adjust threshold as needed)
                threshold_id = max_id - 10  # Keep last 10 stories

                if threshold_id > 0:
                    cursor.execute('SELECT COUNT(*) FROM stories WHERE id < ?', (threshold_id,))
                    stories_count = cursor.fetchone()[0]

                    cursor.execute('DELETE FROM story_scenes WHERE story_id < ?', (threshold_id,))
                    cursor.execute('DELETE FROM stories WHERE id < ?', (threshold_id,))
                    stories_deleted = cursor.rowcount

                    if verbose:
                        print(f"✓ Deleted {stories_deleted} old stories (kept stories with ID >= {threshold_id})")

        conn.commit()

        if verbose:
            print(f"\n✅ Cache cleared successfully!")
            print(f"   - Cache entries deleted: {cache_deleted}")
            if include_old_stories:
                print(f"   - Old stories deleted: {stories_deleted}")

        conn.close()
        return cache_deleted, stories_deleted

    except sqlite3.Error as e:
        print(f"❌ Database error: {e}", file=sys.stderr)
        sys.exit(1)
    except Exception as e:
        print(f"❌ Unexpected error: {e}", file=sys.stderr)
        sys.exit(1)


def main():
    parser = argparse.ArgumentParser(
        description='Clear all cache entries from the English Stories database'
    )
    parser.add_argument(
        '--db',
        default='database/stories.db',
        help='Path to the SQLite database (default: database/stories.db)'
    )
    parser.add_argument(
        '--include-old-stories',
        action='store_true',
        help='Also delete old/corrupted stories (keeps only the 10 most recent)'
    )
    parser.add_argument(
        '--quiet',
        action='store_true',
        help='Suppress output'
    )

    args = parser.parse_args()

    # Resolve database path
    project_root = Path(__file__).parent
    db_path = project_root / args.db

    if not db_path.exists():
        print(f"❌ Database not found at: {db_path}", file=sys.stderr)
        sys.exit(1)

    # Confirm before deletion
    if not args.quiet:
        print(f"Database: {db_path}")
        if args.include_old_stories:
            print("⚠️  WARNING: This will delete ALL cache entries AND old stories!")
        else:
            print("⚠️  WARNING: This will delete ALL cache entries!")

        response = input("Continue? (y/N): ").strip().lower()
        if response not in ('y', 'yes'):
            print("Cancelled.")
            sys.exit(0)
        print()

    clear_cache(
        str(db_path),
        include_old_stories=args.include_old_stories,
        verbose=not args.quiet
    )


if __name__ == "__main__":
    main()
