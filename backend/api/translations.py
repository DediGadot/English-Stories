"""
Translations API Endpoints

RESTful API for word translation with caching.
All parameters from configuration.
"""

import logging
from typing import Any, Dict, Optional

from flask import Blueprint, current_app, jsonify, request
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from backend.config import get_config
from backend.models import Translation
from backend.services.openai_service import OpenAIError, OpenAIService

logger = logging.getLogger(__name__)

translations_bp = Blueprint("translations", __name__)


def get_db_session() -> Session:
    """Get database session from app context"""
    return current_app.db_manager.get_session()


def validate_translation_request(data: Dict[str, Any]) -> tuple[str, Optional[int]]:
    """
    Validate translation request

    Args:
        data: Request data

    Returns:
        Tuple of (word, story_id)

    Raises:
        ValueError: On validation failure
    """
    if not isinstance(data, dict):
        raise ValueError("Request body must be JSON object")

    word = data.get("word")
    story_id = data.get("story_id")

    if not word:
        raise ValueError("Word is required")

    if not isinstance(word, str):
        raise ValueError("Word must be a string")

    word = word.strip().lower()
    if not word:
        raise ValueError("Word cannot be empty")

    # Remove punctuation
    import string

    cleaned_word = word.translate(str.maketrans("", "", string.punctuation))
    if not cleaned_word:
        raise ValueError("No valid word after removing punctuation")

    # Validate against configuration
    config = get_config()
    translation_config = config.get("translation", {})

    min_length = translation_config.get("min_word_length", 1)
    max_length = translation_config.get("max_word_length", 50)

    if len(cleaned_word) < min_length:
        raise ValueError(f"Word must be at least {min_length} characters")

    if len(cleaned_word) > max_length:
        raise ValueError(f"Word must be no more than {max_length} characters")

    # Validate allowed characters
    allowed_chars = set(
        translation_config.get("allowed_characters", "abcdefghijklmnopqrstuvwxyz'-")
    )
    word_chars = set(cleaned_word.lower())

    if not word_chars.issubset(allowed_chars):
        raise ValueError("Word must contain only English alphabet characters")

    # Validate story_id if provided
    if story_id is not None:
        if not isinstance(story_id, int):
            raise ValueError("Story ID must be an integer")

        if story_id <= 0:
            raise ValueError("Story ID must be positive")

    return cleaned_word, story_id


def find_cached_translation(word: str, session: Session) -> Optional[Translation]:
    """
    Find cached translation for word

    Args:
        word: Word to translate
        session: Database session

    Returns:
        Cached translation or None
    """
    translation = session.query(Translation).filter(Translation.word == word).first()

    if translation and not translation.is_expired():
        return translation

    # Remove expired translation
    if translation and translation.is_expired():
        session.delete(translation)
        # Note: Commit handled by caller's context manager

    return None


@translations_bp.route("/translate", methods=["POST"])
def translate_word():
    """Translate a word to Hebrew"""
    try:
        # Validate request
        if not request.is_json:
            return jsonify({"error": "Content-Type must be application/json"}), 400

        data = request.get_json()
        if not data:
            return jsonify({"error": "Request body is required"}), 400

        # Validate input
        try:
            word, story_id = validate_translation_request(data)
        except ValueError as e:
            return jsonify({"error": str(e)}), 400

        logger.info(
            f"Translating word '{word}'"
            + (f" for story {story_id}" if story_id else "")
        )

        # Check cache first
        cached_translation = None
        try:
            with get_db_session() as session:
                cached_translation = find_cached_translation(word, session)

                if cached_translation:
                    result = cached_translation.to_dict()
                    logger.info(f"Cache hit for word '{word}'")
                    return jsonify(result), 200

        except SQLAlchemyError as e:
            logger.warning(f"Cache lookup failed: {e}")
            # Continue without cache

        # Generate translation using OpenAI
        try:
            openai_service = OpenAIService()
            translation_text = openai_service.translate_word(word)
        except OpenAIError as e:
            logger.error(f"OpenAI translation error: {e}")
            error_message = str(e)

            # Map specific errors to HTTP status codes
            if "rate limit" in error_message.lower():
                return (
                    jsonify(
                        {
                            "error": "Rate limit exceeded",
                            "message": (
                                "Too many translation requests. Please try again later."
                            ),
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
                            "message": "Translation service temporarily unavailable",
                        }
                    ),
                    502,
                )
            elif "timeout" in error_message.lower():
                return (
                    jsonify(
                        {
                            "error": "Request timeout",
                            "message": "Translation took too long. Please try again.",
                        }
                    ),
                    503,
                )
            elif (
                "cannot be translated" in error_message.lower()
                or "untranslatable" in error_message.lower()
            ):
                return (
                    jsonify(
                        {
                            "error": "Translation not available",
                            "message": (
                                f"Cannot translate '{word}' - word not found or "
                                f"not supported"
                            ),
                        }
                    ),
                    400,
                )
            else:
                return (
                    jsonify(
                        {
                            "error": "Translation failed",
                            "message": "Unable to translate word. Please try again.",
                        }
                    ),
                    502,
                )

        # Cache the translation
        try:
            with get_db_session() as session:
                # Check if another request already cached this word
                existing = find_cached_translation(word, session)
                if existing:
                    result = existing.to_dict()
                    logger.info(
                        f"Translation cached by concurrent request for '{word}'"
                    )
                    return jsonify(result), 200

                # Create new cache entry
                translation = Translation(
                    word=word, translation=translation_text, story_id=story_id
                )
                session.add(translation)
                session.commit()
                session.refresh(translation)

                result = translation.to_dict()
                result["cached"] = False  # Indicate this is a fresh translation

            logger.info(f"Translation cached for word '{word}': '{translation_text}'")
            return jsonify(result), 200

        except SQLAlchemyError as e:
            logger.warning(f"Failed to cache translation: {e}")
            # Return translation even if caching failed
            result = {
                "word": word,
                "translation": translation_text,
                "story_id": story_id,
                "cached": False,
            }
            return jsonify(result), 200

    except Exception as e:
        logger.error(f"Unexpected error in translate_word: {e}")
        return (
            jsonify(
                {
                    "error": "Internal server error",
                    "message": "An unexpected error occurred",
                }
            ),
            500,
        )


@translations_bp.route("/translations/<int:translation_id>", methods=["GET"])
def get_translation(translation_id: int):
    """Get a specific translation by ID"""
    try:
        if translation_id <= 0:
            return jsonify({"error": "Invalid translation ID"}), 400

        with get_db_session() as session:
            translation = (
                session.query(Translation)
                .filter(Translation.id == translation_id)
                .first()
            )

            if not translation:
                return (
                    jsonify(
                        {
                            "error": "Translation not found",
                            "message": f"No translation found with ID {translation_id}",
                        }
                    ),
                    404,
                )

            result = translation.to_dict()

        logger.info(f"Retrieved translation {translation_id}")
        return jsonify(result), 200

    except SQLAlchemyError as e:
        logger.error(f"Database error: {e}")
        return (
            jsonify(
                {"error": "Database error", "message": "Failed to retrieve translation"}
            ),
            500,
        )

    except Exception as e:
        logger.error(f"Unexpected error in get_translation: {e}")
        return (
            jsonify(
                {
                    "error": "Internal server error",
                    "message": "An unexpected error occurred",
                }
            ),
            500,
        )


@translations_bp.route("/translations", methods=["GET"])
def list_translations():
    """List cached translations with pagination"""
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
        word_filter = request.args.get("word", type=str)
        story_id_filter = request.args.get("story_id", type=int)

        with get_db_session() as session:
            query = session.query(Translation)

            # Apply filters
            if word_filter:
                word_filter = word_filter.strip().lower()
                if word_filter:
                    query = query.filter(Translation.word.ilike(f"%{word_filter}%"))

            if story_id_filter is not None:
                if story_id_filter <= 0:
                    return jsonify({"error": "Story ID filter must be positive"}), 400
                query = query.filter(Translation.story_id == story_id_filter)

            # Get total count for pagination metadata
            total_count = query.count()

            # Apply pagination
            offset = (page - 1) * limit
            translations = (
                query.order_by(Translation.created_at.desc())
                .offset(offset)
                .limit(limit)
                .all()
            )

            # Convert to dictionaries
            results = [translation.to_dict() for translation in translations]

            # Build pagination metadata
            total_pages = (total_count + limit - 1) // limit  # Ceiling division
            has_next = page < total_pages
            has_prev = page > 1

            response = {
                "translations": results,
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
            if word_filter or story_id_filter is not None:
                response["filters"] = {}
                if word_filter:
                    response["filters"]["word"] = word_filter
                if story_id_filter is not None:
                    response["filters"]["story_id"] = story_id_filter

        logger.info(
            f"Listed {len(results)} translations (page {page}, total {total_count})"
        )
        return jsonify(response), 200

    except SQLAlchemyError as e:
        logger.error(f"Database error: {e}")
        return (
            jsonify(
                {"error": "Database error", "message": "Failed to list translations"}
            ),
            500,
        )

    except Exception as e:
        logger.error(f"Unexpected error in list_translations: {e}")
        return (
            jsonify(
                {
                    "error": "Internal server error",
                    "message": "An unexpected error occurred",
                }
            ),
            500,
        )


@translations_bp.route("/translations/cache/cleanup", methods=["POST"])
def cleanup_translation_cache():
    """Clean up expired translation cache entries"""
    try:
        with get_db_session() as session:
            cleanup_count = Translation.cleanup_expired(session)

        logger.info(f"Cleaned up {cleanup_count} expired translation cache entries")
        return (
            jsonify(
                {
                    "message": (
                        f"Successfully cleaned up {cleanup_count} expired translations"
                    ),
                    "cleaned_count": cleanup_count,
                }
            ),
            200,
        )

    except SQLAlchemyError as e:
        logger.error(f"Database error during cache cleanup: {e}")
        return (
            jsonify(
                {
                    "error": "Database error",
                    "message": "Failed to clean up translation cache",
                }
            ),
            500,
        )

    except Exception as e:
        logger.error(f"Unexpected error in cleanup_translation_cache: {e}")
        return (
            jsonify(
                {
                    "error": "Internal server error",
                    "message": "An unexpected error occurred",
                }
            ),
            500,
        )


@translations_bp.route("/translations/stats", methods=["GET"])
def get_translation_stats():
    """Get statistics about translations"""
    try:
        db_manager = current_app.db_manager
        stats = db_manager.get_translation_stats()

        logger.info("Retrieved translation statistics")
        return jsonify(stats), 200

    except Exception as e:
        logger.error(f"Error getting translation stats: {e}")
        return (
            jsonify(
                {
                    "error": "Failed to get statistics",
                    "message": "Unable to retrieve translation statistics",
                }
            ),
            500,
        )
