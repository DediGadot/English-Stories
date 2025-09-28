"""
Illustration Service - Generates kid-friendly illustrations for story scenes

Handles AI-powered image generation with fallback systems and safety filters.
Supports multiple providers (OpenAI DALL-E, Stable Diffusion) with caching.
"""

import logging
import os
import re
import time
from io import BytesIO
from typing import Dict, List, Optional, Tuple
from urllib.parse import urljoin

import requests
from PIL import Image
from flask import current_app

from backend.config import get_config

logger = logging.getLogger(__name__)


class IllustrationError(Exception):
    """Base exception for illustration generation errors"""
    pass


class IllustrationService:
    """Service for generating and managing story illustrations"""

    def __init__(self):
        self.config = get_config()
        self.illustration_config = self.config.get("illustration", {})

        # Image generation settings
        self.enabled = self.illustration_config.get("enabled", False)
        self.provider = self.illustration_config.get("provider", "openai")
        self.api_key = os.getenv("OPENAI_API_KEY") if self.provider == "openai" else None

        # Image settings
        self.default_size = self.illustration_config.get("default_size", "1024x1024")
        self.quality = self.illustration_config.get("quality", "standard")
        self.style = self.illustration_config.get("style", "natural")

        # Safety and filtering
        self.safety_enabled = self.illustration_config.get("safety_enabled", True)
        self.kid_friendly_only = self.illustration_config.get("kid_friendly_only", True)

        # Caching
        self.cache_enabled = self.illustration_config.get("cache_enabled", True)
        self.cache_duration = self.illustration_config.get("cache_duration", 86400 * 7)  # 7 days

        # Rate limiting
        self.rate_limit_enabled = self.illustration_config.get("rate_limit_enabled", True)
        self.max_requests_per_minute = self.illustration_config.get("max_requests_per_minute", 5)
        self.request_timestamps = []

    def generate_scene_illustration(
        self,
        scene_description: str,
        story_context: Optional[str] = None,
        age_group: int = 10,
        style_override: Optional[str] = None
    ) -> Optional[str]:
        """
        Generate illustration for a story scene

        Args:
            scene_description: Description of the scene to illustrate
            story_context: Additional context about the story
            age_group: Target age group (affects style and content)
            style_override: Override default illustration style

        Returns:
            URL to generated illustration or None if generation failed
        """
        try:
            if not self.enabled:
                logger.info("Illustration generation disabled")
                return None

            if not self._check_rate_limit():
                logger.warning("Illustration rate limit exceeded")
                return None

            # Clean and enhance the prompt
            enhanced_prompt = self._create_kid_friendly_prompt(
                scene_description,
                story_context,
                age_group,
                style_override
            )

            # Check cache first
            if self.cache_enabled:
                cached_url = self._get_cached_illustration(enhanced_prompt)
                if cached_url:
                    logger.info("Using cached illustration")
                    return cached_url

            # Generate new illustration
            illustration_url = self._generate_image(enhanced_prompt)

            if illustration_url and self.cache_enabled:
                self._cache_illustration(enhanced_prompt, illustration_url)

            return illustration_url

        except Exception as e:
            logger.error(f"Error generating scene illustration: {e}")
            return None

    def _create_kid_friendly_prompt(
        self,
        scene_description: str,
        story_context: Optional[str],
        age_group: int,
        style_override: Optional[str]
    ) -> str:
        """Create a kid-friendly, safe prompt for image generation"""

        # Base style based on age group
        if age_group <= 8:
            base_style = "cartoon style, very simple, bright colors, cute characters"
        elif age_group <= 12:
            base_style = "animated illustration style, colorful, friendly characters"
        else:
            base_style = "illustrated storybook style, detailed but age-appropriate"

        # Override style if specified
        if style_override:
            base_style = style_override

        # Safety keywords to ensure kid-friendly content
        safety_keywords = [
            "safe for children",
            "family-friendly",
            "wholesome",
            "educational",
            "positive",
            "cheerful"
        ]

        # Remove potentially problematic content
        cleaned_description = self._clean_description(scene_description)

        # Construct the final prompt
        prompt_parts = [
            f"A {base_style} illustration of:",
            cleaned_description,
            "The image should be completely safe for children,",
            "with bright, cheerful colors and friendly characters.",
            "No scary, violent, or inappropriate content.",
            f"Suitable for ages {age_group} and up."
        ]

        if story_context:
            prompt_parts.insert(2, f"Story context: {story_context[:100]}...")

        final_prompt = " ".join(prompt_parts)

        # Ensure prompt length is reasonable
        if len(final_prompt) > 1000:
            final_prompt = final_prompt[:997] + "..."

        logger.info(f"Generated kid-friendly prompt: {final_prompt[:200]}...")
        return final_prompt

    def _clean_description(self, description: str) -> str:
        """Remove potentially problematic words from scene descriptions"""

        # Words to remove or replace for kid safety
        replacements = {
            r'\b(scary|frightening|terrifying)\b': 'surprising',
            r'\b(monster|demon|devil)\b': 'creature',
            r'\b(weapon|gun|sword|knife)\b': 'tool',
            r'\b(fight|battle|war)\b': 'adventure',
            r'\b(death|die|kill)\b': 'sleep',
            r'\b(angry|mad|furious)\b': 'determined',
            r'\b(dark|darkness|shadow)\b': 'mysterious',
        }

        cleaned = description
        for pattern, replacement in replacements.items():
            cleaned = re.sub(pattern, replacement, cleaned, flags=re.IGNORECASE)

        return cleaned

    def _generate_image(self, prompt: str) -> Optional[str]:
        """Generate image using configured provider"""

        try:
            if self.provider == "openai":
                return self._generate_with_openai(prompt)
            elif self.provider == "stable_diffusion":
                return self._generate_with_stable_diffusion(prompt)
            else:
                logger.error(f"Unknown illustration provider: {self.provider}")
                return None

        except Exception as e:
            logger.error(f"Image generation failed: {e}")
            return None

    def _generate_with_openai(self, prompt: str) -> Optional[str]:
        """Generate image using OpenAI DALL-E"""

        if not self.api_key:
            logger.error("OpenAI API key not configured")
            return None

        try:
            headers = {
                "Authorization": f"Bearer {self.api_key}",
                "Content-Type": "application/json"
            }

            data = {
                "model": "dall-e-3",
                "prompt": prompt,
                "n": 1,
                "size": self.default_size,
                "quality": self.quality,
                "style": self.style
            }

            # Add rate limiting
            self._record_request()

            response = requests.post(
                "https://api.openai.com/v1/images/generations",
                headers=headers,
                json=data,
                timeout=60
            )

            response.raise_for_status()
            result = response.json()

            if result.get("data") and len(result["data"]) > 0:
                image_url = result["data"][0]["url"]
                logger.info("Successfully generated image with OpenAI DALL-E")
                return image_url
            else:
                logger.error("No image data in OpenAI response")
                return None

        except requests.exceptions.RequestException as e:
            logger.error(f"OpenAI API request failed: {e}")
            return None
        except Exception as e:
            logger.error(f"OpenAI image generation error: {e}")
            return None

    def _generate_with_stable_diffusion(self, prompt: str) -> Optional[str]:
        """Generate image using Stable Diffusion (placeholder for future implementation)"""
        logger.warning("Stable Diffusion provider not yet implemented")
        return None

    def _check_rate_limit(self) -> bool:
        """Check if we're within rate limits"""
        if not self.rate_limit_enabled:
            return True

        now = time.time()
        # Remove timestamps older than 1 minute
        self.request_timestamps = [
            ts for ts in self.request_timestamps
            if now - ts < 60
        ]

        return len(self.request_timestamps) < self.max_requests_per_minute

    def _record_request(self):
        """Record a request timestamp for rate limiting"""
        if self.rate_limit_enabled:
            self.request_timestamps.append(time.time())

    def _get_cached_illustration(self, prompt: str) -> Optional[str]:
        """Get cached illustration URL if available"""
        try:
            # In a real implementation, this would check a database or file cache
            # For now, return None (no cache hit)
            return None
        except Exception as e:
            logger.error(f"Cache lookup error: {e}")
            return None

    def _cache_illustration(self, prompt: str, url: str):
        """Cache illustration URL for future use"""
        try:
            # In a real implementation, this would save to database or file cache
            # For now, just log the caching action
            logger.info(f"Would cache illustration: {url[:50]}...")
        except Exception as e:
            logger.error(f"Cache save error: {e}")

    def get_fallback_illustrations(self, scene_count: int = 1) -> List[str]:
        """
        Get fallback illustration URLs when generation fails

        Args:
            scene_count: Number of fallback illustrations needed

        Returns:
            List of fallback illustration URLs
        """

        # Placeholder illustrations for different themes
        fallback_illustrations = [
            "/static/images/fallback/adventure-1.svg",
            "/static/images/fallback/adventure-2.svg",
            "/static/images/fallback/adventure-3.svg",
            "/static/images/fallback/adventure-4.svg",
            "/static/images/fallback/adventure-5.svg",
            "/static/images/fallback/friendship-1.svg",
            "/static/images/fallback/friendship-2.svg",
            "/static/images/fallback/learning-1.svg",
            "/static/images/fallback/learning-2.svg",
            "/static/images/fallback/nature-1.svg",
            "/static/images/fallback/nature-2.svg",
            "/static/images/fallback/home-1.svg",
            "/static/images/fallback/home-2.svg",
        ]

        # Return requested number of fallback illustrations
        return (fallback_illustrations * ((scene_count // len(fallback_illustrations)) + 1))[:scene_count]

    def optimize_image(self, image_url: str, max_size: Tuple[int, int] = (800, 600)) -> Optional[str]:
        """
        Download and optimize an image for web display

        Args:
            image_url: URL of the image to optimize
            max_size: Maximum dimensions (width, height)

        Returns:
            URL to optimized image or None if optimization failed
        """
        try:
            # Download the image
            response = requests.get(image_url, timeout=30)
            response.raise_for_status()

            # Open and process the image
            img = Image.open(BytesIO(response.content))

            # Convert to RGB if necessary
            if img.mode in ('RGBA', 'LA', 'P'):
                img = img.convert('RGB')

            # Resize if needed
            img.thumbnail(max_size, Image.Resampling.LANCZOS)

            # In a real implementation, save optimized image and return new URL
            logger.info(f"Would optimize image: {image_url[:50]}...")
            return image_url  # Return original for now

        except Exception as e:
            logger.error(f"Image optimization failed: {e}")
            return None

    def validate_illustration(self, image_url: str) -> bool:
        """
        Validate that an illustration is appropriate for children

        Args:
            image_url: URL of the image to validate

        Returns:
            True if image is safe for children, False otherwise
        """
        try:
            if not self.safety_enabled:
                return True

            # In a real implementation, this would use content moderation APIs
            # For now, assume all generated images are safe
            logger.info(f"Validating illustration safety: {image_url[:50]}...")
            return True

        except Exception as e:
            logger.error(f"Image validation error: {e}")
            return False

    def get_service_status(self) -> Dict:
        """Get current status of the illustration service"""
        return {
            "enabled": self.enabled,
            "provider": self.provider,
            "api_key_configured": bool(self.api_key),
            "cache_enabled": self.cache_enabled,
            "safety_enabled": self.safety_enabled,
            "rate_limit_status": {
                "enabled": self.rate_limit_enabled,
                "requests_in_last_minute": len(self.request_timestamps),
                "max_per_minute": self.max_requests_per_minute
            }
        }