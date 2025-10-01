"""
Illustrations API Endpoints

RESTful API for generating and managing story scene illustrations.
Handles AI-powered image generation with safety filters and fallback systems.
"""

import logging
import time
from typing import Any, Dict
from pathlib import Path

from flask import Blueprint, current_app, jsonify, request, send_from_directory

from backend.config import get_config
from backend.services.illustration_service import IllustrationError, IllustrationService

logger = logging.getLogger(__name__)

illustrations_bp = Blueprint("illustrations", __name__)


def validate_illustration_request(data: Dict[str, Any]) -> tuple[str, str, int, int]:
    """
    Validate illustration generation request

    Args:
        data: Request data

    Returns:
        Tuple of (scene_description, story_context, age_group, scene_number)

    Raises:
        ValueError: On validation failure
    """
    if not isinstance(data, dict):
        raise ValueError("Request body must be JSON object")

    scene_description = data.get("scene_description", "")
    story_context = data.get("story_context", "")
    age_group = data.get("age_group", 10)
    scene_number = data.get("scene_number", 1)

    # Validate scene description
    if not scene_description or not scene_description.strip():
        raise ValueError("Scene description is required")

    scene_description = scene_description.strip()
    if len(scene_description) < 5:
        raise ValueError("Scene description must be at least 5 characters")

    if len(scene_description) > 500:
        raise ValueError("Scene description must be no more than 500 characters")

    # Validate age group
    if not isinstance(age_group, int):
        raise ValueError("Age group must be an integer")

    if age_group < 3 or age_group > 18:
        raise ValueError("Age group must be between 3 and 18")

    # Validate scene number
    if not isinstance(scene_number, int):
        raise ValueError("Scene number must be an integer")

    if scene_number < 1:
        raise ValueError("Scene number must be at least 1")

    # Clean story context
    if story_context:
        story_context = story_context.strip()
        if len(story_context) > 200:
            story_context = story_context[:197] + "..."

    return scene_description, story_context, age_group, scene_number


@illustrations_bp.route("/illustrations/generate", methods=["POST"])
def generate_illustration():
    """Generate illustration for a story scene"""
    start_time = time.time()

    try:
        # Validate request
        if not request.is_json:
            return jsonify({"error": "Content-Type must be application/json"}), 400

        data = request.get_json()
        if not data:
            return jsonify({"error": "Request body is required"}), 400

        # Validate input
        try:
            scene_description, story_context, age_group, scene_number = validate_illustration_request(data)
        except ValueError as e:
            return jsonify({"error": str(e)}), 400

        logger.info(f"Generating illustration for scene {scene_number}, age {age_group}")

        # Generate illustration
        try:
            illustration_service = IllustrationService()
            illustration_url = illustration_service.generate_scene_illustration(
                scene_description=scene_description,
                story_context=story_context,
                age_group=age_group
            )

            generation_time = time.time() - start_time

            if illustration_url:
                # Successful generation
                result = {
                    "success": True,
                    "illustration_url": illustration_url,
                    "provider": illustration_service.provider,
                    "generation_time": round(generation_time, 2),
                    "scene_number": scene_number,
                    "age_group": age_group,
                    "cached": False,  # Could be enhanced to track cache hits
                    "prompt": scene_description[:100] + "..." if len(scene_description) > 100 else scene_description
                }

                logger.info(f"Illustration generated successfully in {generation_time:.2f}s")
                return jsonify(result), 200

            else:
                # Generation failed, return fallback information
                fallback_urls = illustration_service.get_fallback_illustrations(1)
                result = {
                    "success": False,
                    "message": "Illustration generation failed, using fallback",
                    "illustration_url": fallback_urls[0] if fallback_urls else None,
                    "fallback": True,
                    "provider": "fallback",
                    "generation_time": round(generation_time, 2),
                    "scene_number": scene_number,
                    "age_group": age_group
                }

                logger.warning(f"Illustration generation failed, using fallback")
                return jsonify(result), 200

        except IllustrationError as e:
            logger.error(f"Illustration service error: {e}")
            return jsonify({
                "error": "Illustration generation failed",
                "message": "Unable to generate illustration. Please try again later.",
                "provider": "error"
            }), 502

    except Exception as e:
        logger.error(f"Unexpected error in generate_illustration: {e}")
        return jsonify({
            "error": "Internal server error",
            "message": "An unexpected error occurred"
        }), 500


@illustrations_bp.route("/illustrations/fallbacks", methods=["GET"])
def get_fallback_illustrations():
    """Get available fallback illustrations"""
    try:
        # Get query parameters
        count = request.args.get("count", 1, type=int)
        theme = request.args.get("theme", None, type=str)

        # Validate parameters
        if count < 1 or count > 20:
            return jsonify({"error": "Count must be between 1 and 20"}), 400

        illustration_service = IllustrationService()
        fallback_urls = illustration_service.get_fallback_illustrations(count)

        result = {
            "fallback_illustrations": fallback_urls,
            "count": len(fallback_urls),
            "theme": theme or "general"
        }

        logger.info(f"Retrieved {len(fallback_urls)} fallback illustrations")
        return jsonify(result), 200

    except Exception as e:
        logger.error(f"Error getting fallback illustrations: {e}")
        return jsonify({
            "error": "Failed to get fallback illustrations",
            "message": str(e)
        }), 500


@illustrations_bp.route("/illustrations/status", methods=["GET"])
def get_illustration_status():
    """Get illustration service status and configuration"""
    try:
        illustration_service = IllustrationService()
        status = illustration_service.get_service_status()

        # Add additional system info
        config = get_config()
        status.update({
            "timestamp": time.time(),
            "version": "1.0.0",
            "configuration": {
                "default_size": illustration_service.default_size,
                "quality": illustration_service.quality,
                "style": illustration_service.style,
                "kid_friendly_only": illustration_service.kid_friendly_only
            }
        })

        return jsonify(status), 200

    except Exception as e:
        logger.error(f"Error getting illustration status: {e}")
        return jsonify({
            "error": "Failed to get service status",
            "message": str(e)
        }), 500


@illustrations_bp.route("/illustrations/validate", methods=["POST"])
def validate_illustration():
    """Validate that an illustration is appropriate for children"""
    try:
        if not request.is_json:
            return jsonify({"error": "Content-Type must be application/json"}), 400

        data = request.get_json()
        if not data or "image_url" not in data:
            return jsonify({"error": "Image URL is required"}), 400

        image_url = data["image_url"]
        if not image_url or not image_url.strip():
            return jsonify({"error": "Image URL cannot be empty"}), 400

        illustration_service = IllustrationService()
        is_safe = illustration_service.validate_illustration(image_url)

        result = {
            "image_url": image_url,
            "is_safe": is_safe,
            "validation_timestamp": time.time()
        }

        if not is_safe:
            result["message"] = "Image failed safety validation"
            result["recommended_action"] = "Use fallback illustration"

        logger.info(f"Validated illustration safety: {is_safe}")
        return jsonify(result), 200

    except Exception as e:
        logger.error(f"Error validating illustration: {e}")
        return jsonify({
            "error": "Validation failed",
            "message": str(e)
        }), 500


@illustrations_bp.route("/illustrations/optimize", methods=["POST"])
def optimize_illustration():
    """Optimize an illustration for web display"""
    try:
        if not request.is_json:
            return jsonify({"error": "Content-Type must be application/json"}), 400

        data = request.get_json()
        if not data or "image_url" not in data:
            return jsonify({"error": "Image URL is required"}), 400

        image_url = data["image_url"]
        max_width = data.get("max_width", 800)
        max_height = data.get("max_height", 600)

        # Validate dimensions
        if max_width < 100 or max_width > 2000:
            return jsonify({"error": "Max width must be between 100 and 2000"}), 400

        if max_height < 100 or max_height > 2000:
            return jsonify({"error": "Max height must be between 100 and 2000"}), 400

        illustration_service = IllustrationService()
        optimized_url = illustration_service.optimize_image(
            image_url,
            max_size=(max_width, max_height)
        )

        if optimized_url:
            result = {
                "original_url": image_url,
                "optimized_url": optimized_url,
                "max_dimensions": [max_width, max_height],
                "optimization_timestamp": time.time()
            }

            logger.info(f"Image optimized successfully")
            return jsonify(result), 200
        else:
            return jsonify({
                "error": "Optimization failed",
                "message": "Unable to optimize the image"
            }), 502

    except Exception as e:
        logger.error(f"Error optimizing illustration: {e}")
        return jsonify({
            "error": "Optimization failed",
            "message": str(e)
        }), 500


@illustrations_bp.route("/illustrations/<filename>", methods=["GET"])
def serve_illustration(filename: str):
    """
    Serve locally stored illustration files

    This endpoint serves images that were downloaded and stored locally
    from OpenAI or other image generation services to avoid expiring URLs.
    """
    try:
        # Security: Validate filename to prevent directory traversal
        if not filename or '/' in filename or '..' in filename:
            return jsonify({"error": "Invalid filename"}), 400

        # Only allow image files
        if not filename.endswith(('.png', '.jpg', '.jpeg', '.gif', '.webp')):
            return jsonify({"error": "Invalid file type"}), 400

        # Get illustrations directory
        illustrations_dir = Path("frontend/public/illustrations")

        # Check if file exists
        file_path = illustrations_dir / filename
        if not file_path.exists():
            logger.warning(f"Illustration file not found: {filename}")
            return jsonify({"error": "File not found"}), 404

        # Serve the file
        logger.info(f"Serving illustration: {filename}")
        return send_from_directory(
            str(illustrations_dir.absolute()),
            filename,
            mimetype='image/png'
        )

    except Exception as e:
        logger.error(f"Error serving illustration {filename}: {e}")
        return jsonify({
            "error": "Failed to serve illustration",
            "message": str(e)
        }), 500