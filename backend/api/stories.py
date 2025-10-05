"""
Stories API Endpoints

RESTful API for story creation, retrieval, and management.
All parameters from configuration, proper error handling.
"""

import logging
from typing import Any, Dict

from flask import Blueprint, current_app, jsonify, request
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from backend.config import get_config
from backend.models import Story
from backend.services.openai_service import OpenAIError, OpenAIService

logger = logging.getLogger(__name__)

stories_bp = Blueprint("stories", __name__)


def get_db_session() -> Session:
    """Get database session from app context"""
    return current_app.db_manager.get_session()


def validate_story_request(data: Dict[str, Any]) -> tuple[str, int]:
    """
    Validate story creation request

    Args:
        data: Request data

    Returns:
        Tuple of (topic, age)

    Raises:
        ValueError: On validation failure
    """
    if not isinstance(data, dict):
        raise ValueError("Request body must be JSON object")

    topic = data.get("topic")
    age = data.get("age")

    if not topic:
        raise ValueError("Topic is required")

    if not age:
        raise ValueError("Age is required")

    if not isinstance(topic, str):
        raise ValueError("Topic must be a string")

    if not isinstance(age, int):
        raise ValueError("Age must be an integer")

    topic = topic.strip()
    if not topic:
        raise ValueError("Topic cannot be empty")

    # Validate against configuration
    config = get_config()
    ui_config = config.get("ui", {})

    topic_config = ui_config.get("topic", {})
    min_length = topic_config.get("min_length", 2)
    max_length = topic_config.get("max_length", 100)

    if len(topic) < min_length:
        raise ValueError(f"Topic must be at least {min_length} characters")

    if len(topic) > max_length:
        raise ValueError(f"Topic must be no more than {max_length} characters")

    age_config = ui_config.get("age", {})
    min_age = age_config.get("min_value", 3)
    max_age = age_config.get("max_value", 99)

    if age < min_age:
        raise ValueError(f"Age must be at least {min_age}")

    if age > max_age:
        raise ValueError(f"Age must be no more than {max_age}")

    return topic, age


@stories_bp.route("/stories", methods=["POST"])
def create_story():
    """Create a new story"""
    try:
        # Validate request
        if not request.is_json:
            return jsonify({"error": "Content-Type must be application/json"}), 400

        data = request.get_json()
        if not data:
            return jsonify({"error": "Request body is required"}), 400

        # Validate input
        try:
            topic, age = validate_story_request(data)
        except ValueError as e:
            return jsonify({"error": str(e)}), 400

        # Check for force refresh flag
        force_refresh = data.get("force_refresh", False)

        logger.info(f"Creating story for topic '{topic}', age {age}, force_refresh={force_refresh}")

        # Check cache first (unless force refresh is requested)
        if not force_refresh:
            with get_db_session() as session:
                from backend.services.cache_service import StoryCacheManager
                cache_manager = StoryCacheManager(session)

                # Cache service now handles scene loading and lazy illustration generation
                cached_story = cache_manager.find_cached_story(
                    topic,
                    age,
                    use_flexibility=True,
                    ensure_illustrations=True  # Enable lazy illustration loading
                )

                if cached_story:
                    # Commit any lazy-generated illustrations
                    session.commit()

                    # Add metadata if not present
                    if "scenes" in cached_story and cached_story["scenes"]:
                        # Extract vocabulary from scenes if not already present
                        if "vocabulary_words" not in cached_story:
                            vocab_set = set()
                            for scene in cached_story["scenes"]:
                                if scene.get("key_vocabulary"):
                                    vocab_set.update(scene["key_vocabulary"])
                            cached_story["vocabulary_words"] = list(vocab_set)

                        # Add title if not present
                        if "title" not in cached_story:
                            cached_story["title"] = f"{topic.title()} Adventure"

                        # Add estimated reading time if not present
                        if "estimated_reading_time" not in cached_story:
                            word_count = cached_story.get("word_count", 0)
                            cached_story["estimated_reading_time"] = max(1, word_count // 200)

                    scene_count = len(cached_story.get("scenes", []))
                    logger.info(
                        f"Returning cached story #{cached_story['id']} with {scene_count} scenes "
                        f"(illustrations: {'generated' if scene_count > 0 else 'none'})"
                    )
                    return jsonify(cached_story), 200

        logger.info(f"Cache miss or force refresh - generating new story for topic '{topic}', age {age}")

        # Generate story using OpenAI with scene support
        try:
            openai_service = OpenAIService()
            story_data = openai_service.generate_story_with_scenes(topic, age)

            # Extract content for backward compatibility
            story_content = story_data.get("full_text", "")
        except OpenAIError as e:
            logger.error(f"OpenAI error: {e}")
            error_message = str(e)

            # Map specific errors to HTTP status codes
            if "rate limit" in error_message.lower():
                return (
                    jsonify(
                        {
                            "error": "Rate limit exceeded",
                            "message": "Too many requests. Please try again later.",
                        }
                    ),
                    429,
                )
            elif (
                "authentication" in error_message.lower()
                or "api key" in error_message.lower()
            ):
                return (
                    jsonify(
                        {
                            "error": "Service configuration error",
                            "message": (
                                "Story generation service temporarily unavailable"
                            ),
                        }
                    ),
                    502,
                )
            elif "timeout" in error_message.lower():
                return (
                    jsonify(
                        {
                            "error": "Request timeout",
                            "message": (
                                "Story generation took too long. Please try again."
                            ),
                        }
                    ),
                    503,
                )
            else:
                return (
                    jsonify(
                        {
                            "error": "Story generation failed",
                            "message": "Unable to generate story. Please try again.",
                        }
                    ),
                    502,
                )

        # Save story to database
        try:
            with get_db_session() as session:
                # Create main story record
                story = Story(topic=topic, age=age, content=story_content)
                session.add(story)
                session.flush()  # Get the story ID

                # Save scene data if available
                scenes_data = []
                if "scenes" in story_data and story_data["scenes"]:
                    from backend.models import StoryScene
                    for index, scene_info in enumerate(story_data["scenes"], start=1):
                        raw_scene_number = scene_info.get("scene_number")
                        scene_number = (
                            raw_scene_number
                            if isinstance(raw_scene_number, int) and raw_scene_number >= 1
                            else index
                        )
                        scene = StoryScene(
                            story_id=story.id,
                            scene_number=scene_number,
                            text=scene_info.get("text", ""),
                            visual_description=scene_info.get("visual_description", ""),
                            key_vocabulary=scene_info.get("key_vocabulary", [])
                        )
                        session.add(scene)
                        scenes_data.append(scene)

                session.commit()
                session.refresh(story)

                # Generate illustrations for scenes if enabled
                from backend.config import get_config
                from backend.services.illustration_service import IllustrationService

                config = get_config()
                illustration_config = config.get("illustration", {})
                auto_generate = illustration_config.get("auto_generate", False)

                if auto_generate and illustration_config.get("enabled", False):
                    try:
                        illustration_service = IllustrationService()
                        logger.info(f"Generating illustrations for {len(scenes_data)} scenes")

                        for scene in scenes_data:
                            try:
                                illustration_url = illustration_service.generate_scene_illustration(
                                    scene_description=scene.visual_description,
                                    story_context=f"{topic} story for age {age}",
                                    age_group=age,
                                    style_override=None
                                )

                                if illustration_url:
                                    # Update scene with illustration URL
                                    scene.illustration_url = illustration_url
                                    logger.info(f"Generated illustration for scene {scene.scene_number}: {illustration_url}")
                                else:
                                    logger.warning(f"Failed to generate illustration for scene {scene.scene_number}")

                            except Exception as e:
                                logger.error(f"Error generating illustration for scene {scene.scene_number}: {e}")
                                # Continue with other scenes even if one fails

                        # Commit illustration URLs to database
                        session.commit()

                    except Exception as e:
                        logger.error(f"Error initializing illustration service: {e}")
                        # Continue without illustrations

                # Build enhanced response
                result = story.to_dict()

                # Add scene data to response
                result["scenes"] = [
                    {
                        "scene_number": scene.scene_number,
                        "text": scene.text,
                        "visual_description": scene.visual_description,
                        "key_vocabulary": scene.key_vocabulary,
                        "illustration_url": getattr(scene, 'illustration_url', None)
                    }
                    for scene in scenes_data
                ]

                # Add vocabulary data
                result["vocabulary_words"] = story_data.get("vocabulary_words", [])
                result["title"] = story_data.get("title", f"{topic.title()} Adventure")
                result["estimated_reading_time"] = story_data.get("estimated_reading_time", 1)

                # Cache the newly created story
                logger.info(f"DEBUG: About to cache story ID {story.id} for topic '{topic}', age {age}")
                from backend.services.cache_service import StoryCacheManager
                cache_manager = StoryCacheManager(session)
                cache_result = cache_manager.cache_story(topic, age, story.id)
                logger.info(f"DEBUG: cache_story() returned: {cache_result}")
                if cache_result:
                    logger.info(f"Cached new story ID {story.id} for topic '{topic}', age {age}")
                    result["cache_hit"] = False
                    result["cache_info"] = {"cached": True, "cache_id": None}
                else:
                    logger.warning(f"cache_story() returned False for story ID {story.id}")

                # Clear scene data to prevent memory leak with detached ORM objects
                scenes_data.clear()

                # Commit transaction before returning
                logger.info(f"DEBUG: About to commit session for story ID {story.id}")
                session.commit()
                logger.info(f"DEBUG: Session committed successfully for story ID {story.id}")

            logger.info(
                (
                    f"Enhanced story created successfully: ID {story.id}, "
                    f"scenes count preserved in result, {len(story_content.split())} words"
                )
            )
            return jsonify(result), 201

        except SQLAlchemyError as e:
            logger.error(f"Database error: {e}")
            return (
                jsonify({"error": "Database error", "message": "Failed to save story"}),
                500,
            )

    except Exception as e:
        logger.error(f"Unexpected error in create_story: {e}")
        return (
            jsonify(
                {
                    "error": "Internal server error",
                    "message": "An unexpected error occurred",
                }
            ),
            500,
        )


@stories_bp.route("/stories/<int:story_id>", methods=["GET"])
def get_story(story_id: int):
    """Get a specific story by ID"""
    try:
        if story_id <= 0:
            return jsonify({"error": "Invalid story ID"}), 400

        with get_db_session() as session:
            story = session.query(Story).filter(Story.id == story_id).first()

            if not story:
                return (
                    jsonify(
                        {
                            "error": "Story not found",
                            "message": f"No story found with ID {story_id}",
                        }
                    ),
                    404,
                )

            result = story.to_dict()

        logger.info(f"Retrieved story {story_id}")
        return jsonify(result), 200

    except SQLAlchemyError as e:
        logger.error(f"Database error: {e}")
        return (
            jsonify({"error": "Database error", "message": "Failed to retrieve story"}),
            500,
        )

    except Exception as e:
        logger.error(f"Unexpected error in get_story: {e}")
        return (
            jsonify(
                {
                    "error": "Internal server error",
                    "message": "An unexpected error occurred",
                }
            ),
            500,
        )


@stories_bp.route("/stories", methods=["GET"])
def list_stories():
    """List stories with pagination"""
    try:
        # Get pagination parameters
        config = get_config()
        pagination_config = config.get("api.pagination", {})

        default_page_size = pagination_config.get("default_page_size", 20)
        max_page_size = pagination_config.get("max_page_size", 100)

        page = request.args.get("page", 1, type=int)
        limit = request.args.get("limit", default_page_size, type=int)

        # Validate pagination parameters
        if page < 1:
            return jsonify({"error": "Page must be >= 1"}), 400

        if limit < 1:
            return jsonify({"error": "Limit must be >= 1"}), 400

        if limit > max_page_size:
            return jsonify({"error": f"Limit must be <= {max_page_size}"}), 400

        # Optional filtering
        age_filter = request.args.get("age", type=int)
        topic_filter = request.args.get("topic", type=str)

        with get_db_session() as session:
            query = session.query(Story)

            # Apply filters
            if age_filter is not None:
                if age_filter < 3 or age_filter > 99:
                    return (
                        jsonify({"error": "Age filter must be between 3 and 99"}),
                        400,
                    )
                query = query.filter(Story.age == age_filter)

            if topic_filter:
                topic_filter = topic_filter.strip()
                if topic_filter:
                    query = query.filter(Story.topic.ilike(f"%{topic_filter}%"))

            # Get total count for pagination metadata
            total_count = query.count()

            # Apply pagination
            offset = (page - 1) * limit
            stories = (
                query.order_by(Story.created_at.desc())
                .offset(offset)
                .limit(limit)
                .all()
            )

            # Convert to dictionaries
            results = [story.to_dict() for story in stories]

            # Build pagination metadata
            total_pages = (total_count + limit - 1) // limit  # Ceiling division
            has_next = page < total_pages
            has_prev = page > 1

            response = {
                "stories": results,
                "pagination": {
                    "page": page,
                    "limit": limit,
                    "total_count": total_count,
                    "total_pages": total_pages,
                    "has_next": has_next,
                    "has_prev": has_prev,
                },
            }

            # Add filter info if filters were applied
            if age_filter is not None or topic_filter:
                response["filters"] = {}
                if age_filter is not None:
                    response["filters"]["age"] = age_filter
                if topic_filter:
                    response["filters"]["topic"] = topic_filter

        logger.info(f"Listed {len(results)} stories (page {page}, total {total_count})")
        return jsonify(response), 200

    except SQLAlchemyError as e:
        logger.error(f"Database error: {e}")
        return (
            jsonify({"error": "Database error", "message": "Failed to list stories"}),
            500,
        )

    except Exception as e:
        logger.error(f"Unexpected error in list_stories: {e}")
        return (
            jsonify(
                {
                    "error": "Internal server error",
                    "message": "An unexpected error occurred",
                }
            ),
            500,
        )


@stories_bp.route("/stories/<int:story_id>", methods=["DELETE"])
def delete_story(story_id: int):
    """Delete a specific story"""
    try:
        if story_id <= 0:
            return jsonify({"error": "Invalid story ID"}), 400

        with get_db_session() as session:
            story = session.query(Story).filter(Story.id == story_id).first()

            if not story:
                return (
                    jsonify(
                        {
                            "error": "Story not found",
                            "message": f"No story found with ID {story_id}",
                        }
                    ),
                    404,
                )

            session.delete(story)
            session.commit()

        logger.info(f"Deleted story {story_id}")
        return jsonify({"message": f"Story {story_id} deleted successfully"}), 200

    except SQLAlchemyError as e:
        logger.error(f"Database error: {e}")
        return (
            jsonify({"error": "Database error", "message": "Failed to delete story"}),
            500,
        )

    except Exception as e:
        logger.error(f"Unexpected error in delete_story: {e}")
        return (
            jsonify(
                {
                    "error": "Internal server error",
                    "message": "An unexpected error occurred",
                }
            ),
            500,
        )


@stories_bp.route("/stories/stats", methods=["GET"])
def get_story_stats():
    """Get statistics about stories"""
    try:
        db_manager = current_app.db_manager
        stats = db_manager.get_story_stats()

        logger.info("Retrieved story statistics")
        return jsonify(stats), 200

    except Exception as e:
        logger.error(f"Error getting story stats: {e}")
        return (
            jsonify(
                {
                    "error": "Failed to get statistics",
                    "message": "Unable to retrieve story statistics",
                }
            ),
            500,
        )


@stories_bp.route("/stories/cache/stats", methods=["GET"])
def get_cache_stats():
    """Get cache statistics"""
    try:
        with get_db_session() as session:
            from backend.services.cache_service import StoryCacheManager
            cache_manager = StoryCacheManager(session)
            stats = cache_manager.get_cache_statistics()

            logger.info("Retrieved cache statistics")
            return jsonify(stats), 200

    except Exception as e:
        logger.error(f"Error getting cache stats: {e}")
        return (
            jsonify(
                {
                    "error": "Failed to get cache statistics",
                    "message": str(e),
                }
            ),
            500,
        )


@stories_bp.route("/stories/cache/invalidate", methods=["DELETE"])
def invalidate_cache():
    """Invalidate cache entries"""
    try:
        # Get optional filters from query params
        topic = request.args.get("topic", type=str)
        age = request.args.get("age", type=int)

        with get_db_session() as session:
            from backend.services.cache_service import StoryCacheManager
            cache_manager = StoryCacheManager(session)
            count = cache_manager.invalidate_cache(topic, age)

            message = f"Invalidated {count} cache entries"
            if topic:
                message += f" for topic '{topic}'"
            if age is not None:
                message += f" for age {age}"

            logger.info(message)
            return jsonify({"message": message, "invalidated": count}), 200

    except Exception as e:
        logger.error(f"Error invalidating cache: {e}")
        return (
            jsonify(
                {
                    "error": "Failed to invalidate cache",
                    "message": str(e),
                }
            ),
            500,
        )


@stories_bp.route("/stories/cache/cleanup", methods=["POST"])
def cleanup_cache():
    """Clean up expired cache entries"""
    try:
        with get_db_session() as session:
            from backend.models import StoryCache
            expired_count = StoryCache.cleanup_expired(session)

            message = f"Cleaned up {expired_count} expired cache entries"
            logger.info(message)
            return jsonify({"message": message, "cleaned": expired_count}), 200

    except Exception as e:
        logger.error(f"Error cleaning cache: {e}")
        return (
            jsonify(
                {
                    "error": "Failed to clean cache",
                    "message": str(e),
                }
            ),
            500,
        )
