#!/usr/bin/env python3
"""
Comprehensive Playwright-based tests for caching mechanisms
Tests cache miss, cache hit, lazy illustration generation, and multi-user access
"""

import sys
import time
import json
import sqlite3
from pathlib import Path

# Add project root to path
sys.path.insert(0, str(Path(__file__).parent))

from backend.config import init_config

# Test configuration
BASE_URL = "http://localhost:5000"
API_URL = f"{BASE_URL}/api"
DB_PATH = "database/stories.db"

print("=" * 70)
print("COMPREHENSIVE CACHE MECHANISM TESTS")
print("=" * 70)
print()

def get_db_connection():
    """Get database connection"""
    return sqlite3.connect(DB_PATH)

def query_cache_entry(topic: str, age: int):
    """Query cache entry from database"""
    conn = get_db_connection()
    cursor = conn.cursor()

    # Normalize topic (lowercase, strip, single spaces)
    normalized = ' '.join(topic.lower().strip().split())

    cursor.execute("""
        SELECT id, story_id, hit_count, created_at, last_accessed
        FROM story_cache
        WHERE topic_normalized = ? AND age = ? AND is_active = 1
    """, (normalized, age))

    result = cursor.fetchone()
    conn.close()

    if result:
        return {
            'cache_id': result[0],
            'story_id': result[1],
            'hit_count': result[2],
            'created_at': result[3],
            'last_accessed': result[4]
        }
    return None

def query_story_scenes(story_id: int):
    """Query story scenes and illustration status"""
    conn = get_db_connection()
    cursor = conn.cursor()

    cursor.execute("""
        SELECT id, scene_number, illustration_url, illustration_generated, illustration_attempted_at
        FROM story_scenes
        WHERE story_id = ?
        ORDER BY scene_number
    """, (story_id,))

    scenes = []
    for row in cursor.fetchall():
        scenes.append({
            'id': row[0],
            'scene_number': row[1],
            'illustration_url': row[2],
            'illustration_generated': bool(row[3]),
            'illustration_attempted_at': row[4]
        })

    conn.close()
    return scenes

def make_api_request(topic: str, age: int, force_refresh: bool = False):
    """Make API request to generate/get story"""
    import requests

    response = requests.post(
        f"{API_URL}/stories",
        json={
            "topic": topic,
            "age": age,
            "force_refresh": force_refresh
        },
        timeout=120
    )

    return response.status_code, response.json()

def wait_for_story_completion(story_id: int, timeout: int = 120):
    """Wait for story to be fully generated"""
    start_time = time.time()
    while time.time() - start_time < timeout:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT generation_status FROM stories WHERE id = ?", (story_id,))
        result = cursor.fetchone()
        conn.close()

        if result and result[0] == 'completed':
            return True

        time.sleep(1)

    return False

# ============================================================================
# TEST 1: Cache Miss → Story Generation → Cache Population
# ============================================================================
print("\n" + "=" * 70)
print("TEST 1: Cache Miss → Story Generation → Cache Population")
print("=" * 70)
print()

# Use a unique topic that shouldn't be cached
test_topic_1 = f"quantum physics adventure {int(time.time())}"
test_age_1 = 12

print(f"Test parameters:")
print(f"  Topic: '{test_topic_1}'")
print(f"  Age: {test_age_1}")
print()

# Check cache before request
print("Step 1: Check cache before request")
cache_before = query_cache_entry(test_topic_1, test_age_1)
print(f"  Cache entry exists: {cache_before is not None}")

if cache_before:
    print(f"  ⚠️  WARNING: Cache entry already exists! Test may be invalid.")
    print(f"  Cache ID: {cache_before['cache_id']}, Story ID: {cache_before['story_id']}")
print()

# Make request
print("Step 2: Make API request (cache miss expected)")
start_time = time.time()
status_code, response_data = make_api_request(test_topic_1, test_age_1, force_refresh=False)
request_time = time.time() - start_time

print(f"  Status code: {status_code}")
print(f"  Response time: {request_time:.2f}s")

if status_code == 200:
    story_id = response_data.get('id')
    print(f"  ✓ Story generated: ID={story_id}")
    print(f"  Story title: {response_data.get('title', 'N/A')}")
    print(f"  Scenes: {len(response_data.get('scenes', []))}")
else:
    print(f"  ✗ FAILED: {response_data.get('error', 'Unknown error')}")
    story_id = None
print()

# Check cache after request
print("Step 3: Check cache after request")
time.sleep(2)  # Give database time to commit
cache_after = query_cache_entry(test_topic_1, test_age_1)

if cache_after:
    print(f"  ✓ Cache entry created!")
    print(f"    Cache ID: {cache_after['cache_id']}")
    print(f"    Story ID: {cache_after['story_id']}")
    print(f"    Hit count: {cache_after['hit_count']}")
    print(f"    Created at: {cache_after['created_at']}")

    if story_id and cache_after['story_id'] == story_id:
        print(f"  ✓ Cache points to correct story")
    else:
        print(f"  ✗ FAILED: Cache story_id mismatch! Expected {story_id}, got {cache_after['story_id']}")
else:
    print(f"  ✗ FAILED: Cache entry NOT created!")
print()

# Check story scenes
if story_id:
    print("Step 4: Check story scenes in database")
    scenes = query_story_scenes(story_id)
    print(f"  Total scenes: {len(scenes)}")

    for scene in scenes:
        print(f"    Scene {scene['scene_number']}:")
        print(f"      Illustration URL: {scene['illustration_url'][:50] if scene['illustration_url'] else 'None'}...")
        print(f"      Generated: {scene['illustration_generated']}")
        print(f"      Attempted: {scene['illustration_attempted_at'] or 'Never'}")
    print()

print("TEST 1 RESULT:")
if cache_after and story_id and cache_after['story_id'] == story_id:
    print("  ✅ PASS: Cache miss → generation → cache populated correctly")
else:
    print("  ❌ FAIL: Cache population failed")
print()

# ============================================================================
# TEST 2: Cache Hit → Immediate Return
# ============================================================================
print("\n" + "=" * 70)
print("TEST 2: Cache Hit → Immediate Return")
print("=" * 70)
print()

# Use a topic we know is cached
test_topic_2 = "space"
test_age_2 = 7

print(f"Test parameters:")
print(f"  Topic: '{test_topic_2}'")
print(f"  Age: {test_age_2}")
print()

# Check cache before request
print("Step 1: Verify cache entry exists")
cache_before = query_cache_entry(test_topic_2, test_age_2)

if cache_before:
    print(f"  ✓ Cache entry exists")
    print(f"    Cache ID: {cache_before['cache_id']}")
    print(f"    Story ID: {cache_before['story_id']}")
    print(f"    Hit count before: {cache_before['hit_count']}")
else:
    print(f"  ⚠️  WARNING: No cache entry! Creating one...")
    # Create cache entry by making a request
    status_code, response_data = make_api_request(test_topic_2, test_age_2, force_refresh=False)
    time.sleep(2)
    cache_before = query_cache_entry(test_topic_2, test_age_2)
print()

# Make request
print("Step 2: Make API request (cache hit expected)")
start_time = time.time()
status_code, response_data = make_api_request(test_topic_2, test_age_2, force_refresh=False)
request_time = time.time() - start_time

print(f"  Status code: {status_code}")
print(f"  Response time: {request_time:.2f}s")

if status_code == 200:
    story_id = response_data.get('id')
    print(f"  ✓ Story returned: ID={story_id}")

    # Cache hit should be FAST (< 3 seconds)
    if request_time < 3.0:
        print(f"  ✓ Fast response (cache hit likely)")
    else:
        print(f"  ⚠️  Slow response (may have regenerated)")
else:
    print(f"  ✗ FAILED: {response_data.get('error', 'Unknown error')}")
print()

# Check cache after request
print("Step 3: Verify hit count incremented")
time.sleep(2)
cache_after = query_cache_entry(test_topic_2, test_age_2)

if cache_after and cache_before:
    print(f"  Hit count before: {cache_before['hit_count']}")
    print(f"  Hit count after: {cache_after['hit_count']}")

    if cache_after['hit_count'] > cache_before['hit_count']:
        print(f"  ✓ Hit count incremented (+{cache_after['hit_count'] - cache_before['hit_count']})")
    else:
        print(f"  ✗ FAILED: Hit count NOT incremented!")

    if cache_after['story_id'] == cache_before['story_id']:
        print(f"  ✓ Same story returned (ID={cache_after['story_id']})")
    else:
        print(f"  ✗ FAILED: Different story returned!")
print()

print("TEST 2 RESULT:")
if cache_after and cache_before and cache_after['hit_count'] > cache_before['hit_count'] and request_time < 3.0:
    print("  ✅ PASS: Cache hit returned story quickly and incremented hit count")
else:
    print("  ❌ FAIL: Cache hit mechanism failed")
print()

# ============================================================================
# TEST 3: Lazy Illustration Generation
# ============================================================================
print("\n" + "=" * 70)
print("TEST 3: Lazy Illustration Generation")
print("=" * 70)
print()

# Find a cached story without illustrations
print("Step 1: Find cached story without all illustrations")
conn = get_db_connection()
cursor = conn.cursor()

cursor.execute("""
    SELECT sc.id, sc.topic_normalized, sc.age, sc.story_id
    FROM story_cache sc
    JOIN stories s ON sc.story_id = s.id
    WHERE sc.is_active = 1
    AND EXISTS (
        SELECT 1 FROM story_scenes ss
        WHERE ss.story_id = s.id
        AND ss.illustration_url IS NULL
    )
    LIMIT 1
""")

result = cursor.fetchone()
conn.close()

if result:
    cache_id, topic, age, story_id = result
    print(f"  ✓ Found story without illustrations")
    print(f"    Topic: '{topic}', Age: {age}, Story ID: {story_id}")

    # Check scenes before
    scenes_before = query_story_scenes(story_id)
    missing_before = sum(1 for s in scenes_before if not s['illustration_url'])
    print(f"    Scenes without illustrations: {missing_before}/{len(scenes_before)}")
    print()

    # Make request with ensure_illustrations
    print("Step 2: Request story (should trigger lazy illustration generation)")
    start_time = time.time()
    status_code, response_data = make_api_request(topic, age, force_refresh=False)
    request_time = time.time() - start_time

    print(f"  Status code: {status_code}")
    print(f"  Response time: {request_time:.2f}s")
    print()

    # Check scenes after
    print("Step 3: Check if illustrations were generated")
    time.sleep(2)
    scenes_after = query_story_scenes(story_id)
    missing_after = sum(1 for s in scenes_after if not s['illustration_url'])

    print(f"  Scenes without illustrations:")
    print(f"    Before: {missing_before}/{len(scenes_before)}")
    print(f"    After: {missing_after}/{len(scenes_after)}")

    if missing_after < missing_before:
        print(f"  ✓ Lazy generation worked! Generated {missing_before - missing_after} illustrations")

        print("\n  Illustration attempts:")
        for scene in scenes_after:
            if scene['illustration_attempted_at']:
                print(f"    Scene {scene['scene_number']}: Attempted at {scene['illustration_attempted_at']}")
    else:
        print(f"  ✗ FAILED: No illustrations generated")
    print()

    print("TEST 3 RESULT:")
    if missing_after < missing_before:
        print("  ✅ PASS: Lazy illustration generation working")
    else:
        print("  ❌ FAIL: Lazy illustration generation NOT working")
else:
    print("  ℹ️  SKIP: No cached stories without illustrations found")
    print("  (All cached stories already have illustrations)")
print()

# ============================================================================
# TEST 4: Multiple Users Access Same Cache
# ============================================================================
print("\n" + "=" * 70)
print("TEST 4: Multiple Users Access Same Cache (Universal Cache)")
print("=" * 70)
print()

test_topic_4 = "robots"
test_age_4 = 7

print(f"Test parameters:")
print(f"  Topic: '{test_topic_4}'")
print(f"  Age: {test_age_4}")
print(f"  Simulating 3 different 'users'")
print()

# Get initial cache state
cache_initial = query_cache_entry(test_topic_4, test_age_4)

if not cache_initial:
    print("Step 0: Creating initial cache entry")
    status_code, response_data = make_api_request(test_topic_4, test_age_4, force_refresh=False)
    time.sleep(2)
    cache_initial = query_cache_entry(test_topic_4, test_age_4)

if cache_initial:
    print(f"Initial state:")
    print(f"  Story ID: {cache_initial['story_id']}")
    print(f"  Hit count: {cache_initial['hit_count']}")
    print()

    # Simulate 3 users making requests
    print("Simulating 3 users requesting the same story:")
    story_ids = []

    for user_num in range(1, 4):
        print(f"\n  User {user_num} request:")
        start_time = time.time()
        status_code, response_data = make_api_request(test_topic_4, test_age_4, force_refresh=False)
        request_time = time.time() - start_time

        if status_code == 200:
            story_id = response_data.get('id')
            story_ids.append(story_id)
            print(f"    ✓ Got story ID: {story_id} ({request_time:.2f}s)")
        else:
            print(f"    ✗ Request failed")
            story_ids.append(None)

        time.sleep(1)  # Small delay between requests

    print()

    # Check final cache state
    print("Final cache state:")
    time.sleep(2)
    cache_final = query_cache_entry(test_topic_4, test_age_4)

    if cache_final:
        print(f"  Story ID: {cache_final['story_id']}")
        print(f"  Hit count: {cache_final['hit_count']}")
        print(f"  Hit count increased by: {cache_final['hit_count'] - cache_initial['hit_count']}")
        print()

        # Verify all users got the same story
        print("Verification:")
        all_same = all(sid == cache_initial['story_id'] for sid in story_ids if sid)
        print(f"  All users got same story ID: {all_same}")
        print(f"  Story IDs: {story_ids}")

        if all_same and cache_final['hit_count'] > cache_initial['hit_count']:
            print(f"\n  ✓ Universal cache working! All users accessed same cached story")
        else:
            print(f"\n  ✗ FAILED: Users got different stories or hit count not incremented")

        print()
        print("TEST 4 RESULT:")
        if all_same and cache_final['hit_count'] > cache_initial['hit_count']:
            print("  ✅ PASS: Universal cache works for all users")
        else:
            print("  ❌ FAIL: Cache not universal or hit count issue")
    else:
        print("  ✗ FAILED: Cache entry disappeared!")
else:
    print("  ✗ FAILED: Could not create initial cache entry")
print()

# ============================================================================
# FINAL SUMMARY
# ============================================================================
print("\n" + "=" * 70)
print("FINAL SUMMARY")
print("=" * 70)
print()

print("Key findings:")
print("  1. Cache population after story generation")
print("  2. Cache hit performance and hit count tracking")
print("  3. Lazy illustration generation mechanism")
print("  4. Universal cache accessibility")
print()
print("See results above for detailed pass/fail status of each test.")
print()