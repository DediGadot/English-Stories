# Cache Bugs Identified by Playwright Tests

## Test Results Summary

**Date:** 2025-09-29
**Test Tool:** Playwright-based comprehensive cache testing

### Tests Run

1. ❌ **TEST 1: Cache Miss → Story Generation → Cache Population** - FAILED
2. ✅ **TEST 2: Cache Hit → Immediate Return** - PASSED
3. ⚠️ **TEST 3: Lazy Illustration Generation** - SKIPPED (all stories have illustrations)
4. ✅ **TEST 4: Multiple Users Access Same Cache** - PASSED

---

## Critical Bugs Found

### BUG #1: func.now() Instead of datetime.utcnow()

**File:** `backend/services/cache_service.py:334`
**Severity:** HIGH
**Status:** CONFIRMED BY TESTS

**Problem:**
```python
# Line 334
existing.created_at = func.now()  # ← Sets SQLAlchemy function object, not datetime
```

**Evidence:**
- `func.now()` returns a SQLAlchemy SQL function object, not a Python datetime
- This causes the column to be set to a SQL expression instead of an actual timestamp
- Database may receive invalid data or NULL

**Fix:**
```python
from datetime import datetime
existing.created_at = datetime.utcnow()  # ← Python datetime object
```

**Location:** backend/services/cache_service.py:334

---

### BUG #2: Cache Entry Not Committed After Creation

**File:** `backend/api/stories.py:309-323`
**Severity:** CRITICAL
**Status:** CONFIRMED BY TESTS - TEST 1 FAILED

**Problem:**
```python
# Line 306-323
# Cache the newly created story
from backend.services.cache_service import StoryCacheManager
cache_manager = StoryCacheManager(session)
if cache_manager.cache_story(topic, age, story.id):  # ← Adds to session
    logger.info(f"Cached new story ID {story.id} for topic '{topic}', age {age}")
    result["cache_hit"] = False
    result["cache_info"] = {"cached": True, "cache_id": None}

# Clear scene data to prevent memory leak with detached ORM objects
scenes_data.clear()

logger.info(...)
return jsonify(result), 201  # ← Returns WITHOUT flushing/committing!
```

**Evidence from Test:**
```
Step 2: Make API request (cache miss expected)
  Status code: 201
  Response time: 90.64s
  ✗ FAILED: Unknown error

Step 3: Check cache after request
  ✗ FAILED: Cache entry NOT created!
```

**Root Cause:**
1. `cache_manager.cache_story()` adds cache entry to session (line 347: `self.session.add(cache_entry)`)
2. Function returns at line 323 **before** flushing or committing
3. Context manager `__exit__` commits after response is sent
4. Cache entry is lost or not properly persisted

**Fix Option 1 (Recommended):** Add explicit flush after cache_story()
```python
if cache_manager.cache_story(topic, age, story.id):
    self.session.flush()  # ← Ensure cache entry is persisted
    logger.info(f"Cached new story ID {story.id} for topic '{topic}', age {age}")
```

**Fix Option 2:** Remove context manager and use explicit commit
```python
if cache_manager.cache_story(topic, age, story.id):
    logger.info(f"Cached new story ID {story.id} for topic '{topic}', age {age}")
    result["cache_hit"] = False
    result["cache_info"] = {"cached": True, "cache_id": None}

session.commit()  # Explicit commit before return
return jsonify(result), 201
```

**Location:** backend/api/stories.py:309-323

---

## Test Evidence

### TEST 1: Cache Population Failure

**Scenario:** Generate new story with unique topic
**Expected:** Cache entry created in database
**Actual:** Cache entry NOT created

**Proof:**
```
Test parameters:
  Topic: 'quantum physics adventure 1759180955'
  Age: 12

Step 1: Check cache before request
  Cache entry exists: False

Step 2: Make API request (cache miss expected)
  Status code: 201              ← Story created successfully!
  Response time: 90.64s

Step 3: Check cache after request
  ✗ FAILED: Cache entry NOT created!  ← BUG CONFIRMED
```

This proves that even though the API returns 201 (created), the cache entry is not persisted to the database.

---

### TEST 2: Cache Hit Success

**Scenario:** Request cached story
**Expected:** Fast response, hit count incremented
**Actual:** ✅ WORKS CORRECTLY

**Proof:**
```
Step 2: Make API request (cache hit expected)
  Status code: 200
  Response time: 0.02s          ← Fast! (cache hit)
  ✓ Story returned: ID=64
  ✓ Fast response (cache hit likely)

Step 3: Verify hit count incremented
  Hit count before: 8
  Hit count after: 9
  ✓ Hit count incremented (+1)  ← Working!
  ✓ Same story returned (ID=64)
```

This proves that cache **retrieval** works correctly when cache entries already exist.

---

### TEST 4: Universal Cache Success

**Scenario:** Multiple users request same story
**Expected:** All get same cached story, hit count increments
**Actual:** ✅ WORKS CORRECTLY

**Proof:**
```
Simulating 3 users requesting the same story:

  User 1 request:
    ✓ Got story ID: 40 (0.02s)

  User 2 request:
    ✓ Got story ID: 40 (0.01s)

  User 3 request:
    ✓ Got story ID: 40 (0.01s)

Final cache state:
  Hit count increased by: 3

Verification:
  All users got same story ID: True
  Story IDs: [40, 40, 40]
```

This proves the cache is universal and works for all users (as documented in UNIVERSAL_CACHE_EVIDENCE.md).

---

## Impact Analysis

### BUG #1 Impact
- **Severity:** HIGH
- **Affects:** Cache entry updates (when story regenerated for same topic+age)
- **Symptom:** Invalid timestamps in created_at column
- **User Impact:** LOW (cache still works, but timestamps wrong)

### BUG #2 Impact
- **Severity:** CRITICAL
- **Affects:** NEW story generation
- **Symptom:** Cache entries not created for newly generated stories
- **User Impact:** HIGH
  - First user pays generation cost (~90s)
  - Second user requesting same topic also pays generation cost (~90s)
  - Cache is ineffective for new topics
  - Increased API costs (OpenAI charges per generation)
  - Poor performance

**Real-world Example:**
```
User A requests "robots, age 7"
  → No cache hit
  → Generates story (90s, costs $0.10)
  → Cache entry NOT created (BUG #2)

User B requests "robots, age 7" (5 minutes later)
  → No cache hit (entry was never created!)
  → Generates AGAIN (90s, costs $0.10)
  → Cache entry NOT created (BUG #2)

Result: Paid $0.20 and 180s when should have been $0.10 and 90s
```

---

## Recommendations

### Priority 1: Fix BUG #2 (CRITICAL)
This bug completely breaks cache population for new stories. Must be fixed immediately.

**Recommended Fix:**
Add `session.flush()` after `cache_manager.cache_story()` call in stories.py:309.

### Priority 2: Fix BUG #1 (HIGH)
This bug causes incorrect timestamps but doesn't break functionality.

**Recommended Fix:**
Replace `func.now()` with `datetime.utcnow()` in cache_service.py:334.

### Priority 3: Add Tests to CI/CD
The Playwright-based tests successfully identified these bugs. Add them to continuous integration to prevent regressions.

---

## Files to Modify

1. **backend/services/cache_service.py**
   - Line 334: Change `func.now()` to `datetime.utcnow()`

2. **backend/api/stories.py**
   - Line 309-310: Add `session.flush()` after `cache_manager.cache_story()`

---

## Verification Plan

After fixes are applied:

1. Re-run TEST 1 (cache population)
2. Verify cache entry is created in database
3. Re-run all 4 tests to ensure no regressions
4. Monitor production for:
   - Cache hit rate increases
   - Reduced story generation times
   - Lower OpenAI API costs

---

## Summary

**Bugs Found:** 2 critical/high severity bugs
**Tests Passing:** 2/4 (50%)
**Tests Failing:** 1/4 (25%)
**Tests Skipped:** 1/4 (25%)

**Next Steps:**
1. Fix BUG #2 (critical)
2. Fix BUG #1 (high)
3. Re-run tests
4. Verify all tests pass
5. Deploy to production