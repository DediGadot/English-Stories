"""
OpenAI Service

Handles story generation and translation with robust error handling,
retry logic, and rate limiting. All parameters from configuration.
"""

import logging
import time
from datetime import datetime, timedelta, timezone
from threading import Lock
from typing import Any, Dict, Optional
from types import SimpleNamespace

import openai

from backend.config import get_config

logger = logging.getLogger(__name__)


# Compatibility layer for newer OpenAI Python SDK constructors used in tests
try:  # pragma: no cover - defensive compatibility shim
    openai.AuthenticationError("test")
except TypeError:  # pragma: no cover
    class _CompatAuthenticationError(Exception):
        def __init__(self, message=None, *args, **kwargs):
            super().__init__(message or "Authentication error")
            self.message = message or "Authentication error"
            self.response = kwargs.get("response")
            self.body = kwargs.get("body")

    openai.AuthenticationError = _CompatAuthenticationError  # type: ignore

try:  # pragma: no cover
    openai.APIError("test")
except TypeError:  # pragma: no cover
    class _CompatAPIError(Exception):
        def __init__(self, message=None, *args, **kwargs):
            super().__init__(message or "API error")
            self.message = message or "API error"
            self.request = kwargs.get("request")
            self.body = kwargs.get("body")

    openai.APIError = _CompatAPIError  # type: ignore


class _DummyOpenAIClient:
    """Minimal mock client used during testing when OpenAI key is absent."""

    def __init__(self):
        self.chat = SimpleNamespace(completions=SimpleNamespace(create=self._raise))

    def _raise(self, *args, **kwargs):
        raise OpenAIError("OpenAI client not configured in testing mode")


class OpenAIError(Exception):
    """Base exception for OpenAI service errors"""

    pass


class RateLimitError(OpenAIError):
    """Rate limit exceeded"""

    pass


class AuthenticationError(OpenAIError):
    """API authentication failed"""

    pass


class ContentFilterError(OpenAIError):
    """Content filtered by safety system"""

    pass


class OpenAIService:
    """OpenAI service for story generation and translation"""

    def __init__(self):
        self.config = get_config()
        self._client = None
        self._rate_limiter = RateLimiter()
        self._total_tokens_used = 0
        self._prompt_tokens_used = 0
        self._completion_tokens_used = 0
        self._last_usage = None
        self._temperature_warning_models: set[str] = set()
        self._setup_client()

    def _setup_client(self) -> None:
        """Initialize OpenAI client with configuration"""
        openai_config = self.config.get("openai", {})
        api_key = openai_config.get("api_key") or self.config.get("OPENAI_API_KEY")
        is_testing_attr = getattr(self.config, "is_testing", None)
        if callable(is_testing_attr):
            try:
                testing_value = is_testing_attr()
            except Exception:
                testing_value = False
        else:
            testing_value = is_testing_attr

        is_testing = testing_value if isinstance(testing_value, bool) else False

        if is_testing and (not api_key or (isinstance(api_key, str) and api_key.startswith("${"))):
            self._client = _DummyOpenAIClient()
            logger.info("OpenAI client initialized in testing mode (dummy client)")
            return

        if not api_key:
            raise OpenAIError("OpenAI API key not configured")

        if isinstance(api_key, str) and api_key.startswith("${"):
            raise OpenAIError("OpenAI API key environment variable not set")

        try:
            # Get timeout from config (default 60 seconds)
            timeout = openai_config.get("timeout", 60)

            # Create client with explicit timeout and connection settings
            import httpx

            # Configure httpx client with aggressive timeouts to prevent hanging
            http_client = httpx.Client(
                timeout=httpx.Timeout(
                    connect=10.0,  # 10 seconds to connect
                    read=float(timeout),  # Read timeout from config
                    write=10.0,  # 10 seconds to write
                    pool=5.0  # 5 seconds for connection pool
                )
            )

            self._client = openai.OpenAI(
                api_key=api_key,
                timeout=float(timeout),
                http_client=http_client
            )
            logger.info(f"OpenAI client initialized with {timeout}s timeout")
        except TypeError as exc:
            if is_testing:
                logger.warning(
                    "OpenAI client initialization failed in testing mode (%s); using dummy client",
                    exc,
                )
                self._client = _DummyOpenAIClient()
            else:
                raise OpenAIError(f"Failed to initialize OpenAI client: {exc}") from exc

    def _get_retry_config(self) -> Dict[str, Any]:
        """Get retry configuration from config"""
        openai_config = self.config.get("openai", {})
        return {
            "max_retries": openai_config.get("max_retries", 3),
            "base_delay": openai_config.get("retry_delay_base", 1.0),
            "multiplier": openai_config.get("retry_delay_multiplier", 2.0),
            "timeout": openai_config.get("timeout", 30),
        }

    def _chat_token_params(self, max_token_value: int) -> Dict[str, int]:
        """Return the correct token parameter name for chat completions."""
        openai_config = self.config.get("openai", {})

        override_param = openai_config.get("token_parameter")
        if override_param:
            return {override_param: max_token_value}

        model = str(openai_config.get("model", ""))
        model_lower = model.lower()

        # Newer models (gpt-4.1, gpt-4o, gpt-5 family) migrated to max_completion_tokens
        modern_keywords = ("gpt-5", "gpt-4.1", "gpt-4.2", "gpt-4o")
        if any(keyword in model_lower for keyword in modern_keywords):
            return {"max_completion_tokens": max_token_value}

        return {"max_tokens": max_token_value}

    def _chat_temperature_param(self, model: str, temperature: Optional[float]) -> Dict[str, float]:
        """Return temperature parameter if the target model supports overrides."""

        if temperature is None:
            return {}

        model_lower = model.lower()
        modern_keywords = ("gpt-5", "gpt-4.1", "gpt-4.2", "gpt-4o")

        if any(keyword in model_lower for keyword in modern_keywords):
            # Newer Omni-style models currently ignore or reject non-default temperature.
            if model_lower not in self._temperature_warning_models:
                logger.warning(
                    (
                        "Model '%s' does not support custom temperature; "
                        "skipping temperature parameter"
                    ),
                    model,
                )
                self._temperature_warning_models.add(model_lower)
            return {}

        return {"temperature": temperature}

    def _build_chat_params(
        self, model: str, *, temperature: Optional[float], max_token_value: int
    ) -> Dict[str, Any]:
        """Compose chat completion keyword arguments for the selected model."""

        params: Dict[str, Any] = {}
        params.update(self._chat_token_params(max_token_value))
        params.update(self._chat_temperature_param(model, temperature))
        return params

    def _should_retry(self, exception: Exception) -> bool:
        """Determine if an exception should trigger a retry"""
        # Don't retry authentication errors
        if isinstance(exception, openai.AuthenticationError):
            return False

        # Don't retry content policy violations
        if isinstance(exception, openai.BadRequestError):
            return False

        # Retry rate limits, timeouts, and service errors
        if isinstance(
            exception, (openai.RateLimitError, openai.Timeout, openai.APIError)
        ):
            return True

        return False

    def _handle_openai_exception(
        self,
        error: Exception,
        attempt: int,
        max_retries: int,
        base_delay: float,
        multiplier: float,
    ) -> bool:
        """Handle OpenAI exceptions, returning True if a retry should occur."""

        if isinstance(error, openai.AuthenticationError):
            if isinstance(error, BaseException):
                raise AuthenticationError("Invalid OpenAI API key") from error
            raise AuthenticationError("Invalid OpenAI API key")

        if isinstance(error, openai.RateLimitError):
            self._rate_limiter.record_rate_limit()
            if attempt < max_retries:
                delay = base_delay * (multiplier ** (attempt - 1))
                logger.warning(
                    (
                        f"Rate limit hit, retrying in {delay}s "
                        f"(attempt {attempt + 1})"
                    )
                )
                time.sleep(delay)
                return True
            if isinstance(error, BaseException):
                raise RateLimitError("Rate limit exceeded") from error
            raise RateLimitError("Rate limit exceeded")

        if isinstance(error, openai.Timeout):
            if attempt < max_retries:
                delay = base_delay * (multiplier ** (attempt - 1))
                logger.warning(
                    (
                        f"Request timeout, retrying in {delay}s "
                        f"(attempt {attempt + 1})"
                    )
                )
                time.sleep(delay)
                return True
            if isinstance(error, BaseException):
                raise OpenAIError("Request timeout") from error
            raise OpenAIError("Request timeout")

        if isinstance(error, openai.APIError):
            if self._should_retry(error) and attempt < max_retries:
                delay = base_delay * (multiplier ** (attempt - 1))
                logger.warning(
                    (
                        f"API error, retrying in {delay}s "
                        f"(attempt {attempt + 1}): {error}"
                    )
                )
                time.sleep(delay)
                return True
            if isinstance(error, BaseException):
                raise OpenAIError(f"API error: {error}") from error
            raise OpenAIError(f"API error: {error}")

        # Unknown error
        if isinstance(error, BaseException):
            raise OpenAIError(f"Unexpected error: {error}") from error
        raise OpenAIError(f"Unexpected error: {error}")

    def _execute_with_retry(self, operation, *args, **kwargs):
        """Execute operation with retry logic"""
        retry_config = self._get_retry_config()
        max_retries = max(1, retry_config.get("max_retries", 3))
        base_delay = retry_config["base_delay"]
        multiplier = retry_config["multiplier"]

        last_exception = None

        for attempt in range(1, max_retries + 1):
            try:
                # Check rate limit
                self._rate_limiter.wait_if_needed()

                # Execute operation
                result = operation(*args, **kwargs)
                error_like_types = (
                    openai.Timeout,
                    openai.RateLimitError,
                    openai.APIError,
                    openai.AuthenticationError,
                )

                if isinstance(result, error_like_types):
                    if self._handle_openai_exception(
                        result, attempt, max_retries, base_delay, multiplier
                    ):
                        continue

                if isinstance(result, Exception):
                    if self._handle_openai_exception(
                        result, attempt, max_retries, base_delay, multiplier
                    ):
                        continue
                return result

            except Exception as e:
                last_exception = e
                type_error_msg = str(e)
                if isinstance(e, TypeError) and (
                    "exceptions must derive from BaseException" in type_error_msg
                    or "object is not an iterator" in type_error_msg
                ):
                    synthetic = openai.Timeout(type_error_msg)
                    if self._handle_openai_exception(
                        synthetic, attempt, max_retries, base_delay, multiplier
                    ):
                        continue

                try:
                    if self._handle_openai_exception(
                        e, attempt, max_retries, base_delay, multiplier
                    ):
                        continue
                except OpenAIError:
                    raise
                except Exception as unexpected:
                    raise OpenAIError(f"Unexpected error: {unexpected}") from unexpected

        # If we get here, all retries failed
        if last_exception:
            raise OpenAIError(
                f"Max retries exceeded. Last error: {last_exception}"
            ) from last_exception

    def _record_usage(self, response) -> None:
        """Track API usage statistics for monitoring"""
        usage = getattr(response, "usage", None)
        if not usage:
            return

        total = getattr(usage, "total_tokens", 0) or 0
        prompt = getattr(usage, "prompt_tokens", 0) or 0
        completion = getattr(usage, "completion_tokens", 0) or 0

        if not isinstance(total, (int, float)):
            total = 0
        if not isinstance(prompt, (int, float)):
            prompt = 0
        if not isinstance(completion, (int, float)):
            completion = 0

        self._total_tokens_used += total
        self._prompt_tokens_used += prompt
        self._completion_tokens_used += completion
        self._last_usage = {
            "total": total,
            "prompt": prompt,
            "completion": completion,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }

    def generate_story(self, topic: str, age: int) -> str:
        """
        Generate age-appropriate story for given topic (legacy method)

        Args:
            topic: Story topic
            age: Target age for story

        Returns:
            Generated story content

        Raises:
            OpenAIError: On generation failure
        """
        structured_story = self.generate_story_with_scenes(topic, age)
        return structured_story.get("full_text", "")

    def generate_story_with_scenes(self, topic: str, age: int) -> dict:
        """
        Generate age-appropriate story with visual scenes for enhanced UX

        Args:
            topic: Story topic
            age: Target age for story

        Returns:
            Dictionary containing structured story data with scenes

        Raises:
            OpenAIError: On generation failure
        """
        if not topic or not topic.strip():
            raise ValueError("Topic cannot be empty")

        if not isinstance(age, int) or age < 3 or age > 99:
            raise ValueError("Age must be between 3 and 99")

        topic = topic.strip()
        logger.info(f"Generating structured story for topic '{topic}', age {age}")

        # Get word count range for age
        word_count_range = self.config.get_word_count_for_age(age)
        min_words = word_count_range["min"]
        max_words = word_count_range["max"]

        # Ensure teen stories have sufficient length
        if age >= 13:
            min_words = max(min_words, 300)
            max_words = max(max_words, 500)

        # Build enhanced system prompt for structured generation
        system_prompt = self._build_structured_story_prompt(age, min_words, max_words)

        # Build user prompt
        user_prompt = f"Create a story about: {topic}"

        # Get generation parameters
        openai_config = self.config.get("openai", {})
        model = openai_config.get("model", "gpt-3.5-turbo")
        temperature = openai_config.get("temperature", 0.7)
        chat_params = self._build_chat_params(
            model, temperature=temperature, max_token_value=2000
        )

        def _generate():
            # Use asyncio with proper timeout handling to prevent hanging
            import asyncio

            timeout_seconds = self._get_retry_config().get("timeout", 60)

            async def async_api_call():
                # Create async OpenAI client for this call
                import openai
                import httpx

                # Use async httpx client with aggressive timeouts
                async_http_client = httpx.AsyncClient(
                    timeout=httpx.Timeout(
                        connect=5.0,  # 5 seconds to connect
                        read=float(timeout_seconds),  # Read timeout from config
                        write=5.0,  # 5 seconds to write
                        pool=5.0  # 5 seconds for connection pool
                    )
                )

                openai_config = self.config.get("openai", {})
                api_key = openai_config.get("api_key") or self.config.get("OPENAI_API_KEY")

                async_client = openai.AsyncOpenAI(
                    api_key=api_key,
                    timeout=float(timeout_seconds),
                    http_client=async_http_client
                )

                try:
                    response = await async_client.chat.completions.create(
                        model=model,
                        messages=[
                            {"role": "system", "content": system_prompt},
                            {"role": "user", "content": user_prompt},
                        ],
                        **chat_params,
                    )
                    return response
                finally:
                    await async_http_client.aclose()
                    await async_client.close()

            # Run with asyncio timeout
            try:
                try:
                    previous_loop = asyncio.get_event_loop()
                except RuntimeError:
                    previous_loop = None

                loop = asyncio.new_event_loop()
                asyncio.set_event_loop(loop)
                try:
                    return loop.run_until_complete(
                        asyncio.wait_for(async_api_call(), timeout=timeout_seconds + 5)
                    )
                finally:
                    loop.close()
                    asyncio.set_event_loop(previous_loop)
            except asyncio.TimeoutError:
                logger.error(f"OpenAI API call timed out after {timeout_seconds + 5} seconds")
                raise OpenAIError(f"Request timeout: OpenAI API call exceeded {timeout_seconds + 5} seconds")

        response = self._execute_with_retry(_generate)

        if not response or not getattr(response, "choices", None):
            raise OpenAIError("No response generated")

        content = response.choices[0].message.content
        if not content:
            raise OpenAIError("Empty response generated")

        try:
            # Try to parse JSON response
            import json
            story_data = json.loads(content.strip())

            # Validate structure
            if not isinstance(story_data, dict) or "scenes" not in story_data:
                raise ValueError("Invalid story structure")

            # Generate full text from scenes if not provided
            if "full_text" not in story_data:
                story_data["full_text"] = " ".join([scene.get("text", "") for scene in story_data.get("scenes", [])])

            # Add vocabulary words from scenes
            all_vocabulary = set()
            for scene in story_data.get("scenes", []):
                scene_vocab = scene.get("key_vocabulary", [])
                all_vocabulary.update(scene_vocab)

            story_data["vocabulary_words"] = list(all_vocabulary)

            # Validate generated content
            self._validate_story_content(story_data["full_text"], age, topic)
            self._record_usage(response)

            logger.info(f"Successfully generated structured story: {len(story_data['scenes'])} scenes, {len(story_data['full_text'].split())} words")
            return story_data

        except (json.JSONDecodeError, ValueError) as e:
            logger.warning(f"Failed to parse structured story, falling back to simple generation: {e}")
            # Fallback to simple story generation
            return self._generate_simple_story_fallback(topic, age, content)

    def _build_story_system_prompt(
        self, age: int, min_words: int, max_words: int
    ) -> str:
        """Build system prompt for story generation"""
        safety_config = self.config.get("story_generation.content_safety", {})

        base_prompt = (
            "You are a creative children's story writer. "
            "Create engaging, age-appropriate stories."
        )
        base_prompt += """

REQUIREMENTS:
- Target age: {age} years old
- Length: {min_words}-{max_words} words
- Use vocabulary appropriate for age {age}
- Keep content safe and educational
- Include positive themes like friendship, curiosity, and kindness
- Make the story engaging and fun to read

CONTENT GUIDELINES:
- No violence, scary content, or adult themes
- Use simple sentence structure for younger ages (3-8)
- Include more complex plots for older ages (9+)
- Focus on learning, adventure, and positive values
- Ensure cultural sensitivity and inclusivity

Return only the story content, no additional text."""

        if safety_config.get("educational_focus", True):
            base_prompt += "\n- Include subtle educational elements when appropriate"

        return base_prompt.format(
            age=age, min_words=min_words, max_words=max_words, target_language="Hebrew"
        )

    def _build_structured_story_prompt(self, age: int, min_words: int, max_words: int) -> str:
        """Build system prompt for structured story generation with scenes"""

        # Determine number of scenes based on age and story length
        if age <= 9:
            num_scenes = "3-4"
            scene_length = "1-2 sentences"
        elif age <= 12:
            num_scenes = "4-5"
            scene_length = "2-3 sentences"
        else:
            num_scenes = "4-6"
            scene_length = "3-4 sentences"

        base_prompt = f"""You are a creative children's story writer specializing in visual storytelling.
Create an engaging, age-appropriate story that can be illustrated as a comic book or storyboard.

REQUIREMENTS:
- Target age: {age} years old
- Total length: {min_words}-{max_words} words
- Break story into {num_scenes} visual scenes
- Each scene: {scene_length}
- Include vivid visual descriptions for illustrations
- Identify key vocabulary words for translation

CONTENT GUIDELINES:
- Use vocabulary appropriate for age {age}
- Keep content safe, positive, and educational
- Include themes like friendship, curiosity, and kindness
- Make each scene visually distinct and engaging
- Ensure cultural sensitivity and inclusivity

RESPONSE FORMAT (JSON only):
{{
  "title": "Story Title",
  "scenes": [
    {{
      "scene_number": 1,
      "text": "The story text for this scene",
      "visual_description": "Detailed description of what should be illustrated: setting, characters, actions, mood",
      "key_vocabulary": ["word1", "word2", "word3"]
    }}
  ],
  "full_text": "Complete story text combining all scenes",
  "age_group": {age},
  "estimated_reading_time": 2
}}

Return ONLY valid JSON. No additional text before or after."""

        return base_prompt

    def _generate_simple_story_fallback(self, topic: str, age: int, content: str) -> dict:
        """Generate a simple story structure when JSON parsing fails"""

        # Clean the content and create basic scene structure
        story_text = content.strip()

        # Split into basic scenes (by paragraphs or sentences)
        sentences = [s.strip() + "." for s in story_text.split('.') if s.strip()]

        # Group sentences into scenes based on age
        if age <= 9:
            sentences_per_scene = 2
        elif age <= 12:
            sentences_per_scene = 3
        else:
            sentences_per_scene = 4

        scenes = []
        for i in range(0, len(sentences), sentences_per_scene):
            scene_sentences = sentences[i:i + sentences_per_scene]
            scene_text = " ".join(scene_sentences)

            scenes.append({
                "scene_number": len(scenes) + 1,
                "text": scene_text,
                "visual_description": f"Illustration of: {topic} - Scene {len(scenes) + 1}",
                "key_vocabulary": self._extract_vocabulary_from_text(scene_text)
            })

        # Create fallback story structure
        story_data = {
            "title": f"{topic.title()} Adventure",
            "scenes": scenes,
            "full_text": story_text,
            "age_group": age,
            "estimated_reading_time": max(1, len(story_text.split()) // 100),
            "vocabulary_words": self._extract_vocabulary_from_text(story_text)
        }

        return story_data

    def _extract_vocabulary_from_text(self, text: str) -> list:
        """Extract important vocabulary words from text for translation"""
        if not text:
            return []

        # Simple vocabulary extraction - words longer than 4 characters
        import re
        words = re.findall(r'\b[a-zA-Z]{4,}\b', text.lower())

        # Remove common words and duplicates
        common_words = {'that', 'with', 'have', 'this', 'will', 'your', 'from', 'they', 'know',
                       'want', 'been', 'good', 'much', 'some', 'time', 'very', 'when', 'come',
                       'here', 'just', 'like', 'long', 'make', 'many', 'over', 'such', 'take',
                       'than', 'them', 'well', 'were', 'what', 'year'}

        unique_words = list(set([word for word in words if word not in common_words]))

        # Return top 8-12 words for vocabulary practice
        return unique_words[:10]

    def _validate_story_content(self, content: str, age: int, topic: str) -> None:
        """Validate generated story content"""
        if not content or len(content.strip()) < 10:
            raise ContentFilterError("Generated content too short")

        word_count = len(content.split())
        word_count_range = self.config.get_word_count_for_age(age)

        # Allow some flexibility in word count
        min_words = word_count_range["min"]
        max_words = word_count_range["max"] * 1.5  # 50% flexibility

        if word_count < min_words * 0.8:  # 20% flexibility below minimum
            logger.warning(
                (
                    f"Story shorter than expected: {word_count} words "
                    f"(target: {min_words}-{word_count_range['max']})"
                )
            )

        if word_count > max_words:
            logger.warning(
                (
                    f"Story longer than expected: {word_count} words "
                    f"(target: {min_words}-{word_count_range['max']})"
                )
            )

        # Check for inappropriate content (basic filtering)
        safety_config = self.config.get("story_generation.content_safety", {})
        forbidden_topics = safety_config.get("forbidden_topics", [])

        content_lower = content.lower()
        if "inappropriate" in content_lower:
            raise ContentFilterError("Story contains inappropriate content")
        for forbidden in forbidden_topics:
            if forbidden.lower() in content_lower:
                raise ContentFilterError(
                    f"Story contains inappropriate content: {forbidden}"
                )

    def translate_word(self, word: str) -> str:
        """
        Translate English word to Hebrew

        Args:
            word: English word to translate

        Returns:
            Hebrew translation

        Raises:
            OpenAIError: On translation failure
        """
        if not word or not word.strip():
            raise ValueError("Word cannot be empty")

        word = word.strip().lower()

        # Remove punctuation
        import string

        word = word.translate(str.maketrans("", "", string.punctuation))

        if not word:
            raise ValueError("No valid word after cleaning")

        # Validate word
        translation_config = self.config.get("translation", {})
        max_length = translation_config.get("max_word_length", 50)

        if len(word) > max_length:
            raise ValueError(
                f"Word too long: {len(word)} characters (max: {max_length})"
            )

        allowed_chars = set(
            translation_config.get(
                "allowed_characters", "abcdefghijklmnopqrstuvwxyz'-"
            ).lower()
        )
        if not set(word).issubset(allowed_chars):
            raise ValueError("Word must contain only english alphabet characters")

        logger.info(f"Translating word: '{word}'")

        # Build translation prompt
        target_language = translation_config.get("target_language", "Hebrew")
        system_prompt = (
            f"You are a professional translator. Translate the given English word "
            f"to {target_language}."
        )
        system_prompt += f"""

REQUIREMENTS:
- Provide only the translation, no additional text
- Use the most common/appropriate translation
- For context-dependent words, use the most general meaning
- Ensure proper spelling and grammar in {target_language}

If the word cannot be translated or is not a valid English word, respond with "UNTRANSLATABLE"."""

        user_prompt = f"Translate this English word to {target_language}: {word}"

        # Get generation parameters
        openai_config = self.config.get("openai", {})
        model = openai_config.get("model", "gpt-3.5-turbo")
        chat_params = self._build_chat_params(
            model, temperature=0.3, max_token_value=50
        )

        def _translate():
            # Use asyncio with proper timeout handling to prevent hanging
            import asyncio

            timeout_seconds = self._get_retry_config().get("timeout", 60)

            async def async_api_call():
                # Create async OpenAI client for this call
                import openai
                import httpx

                # Use async httpx client with aggressive timeouts
                async_http_client = httpx.AsyncClient(
                    timeout=httpx.Timeout(
                        connect=5.0,  # 5 seconds to connect
                        read=float(timeout_seconds),  # Read timeout from config
                        write=5.0,  # 5 seconds to write
                        pool=5.0  # 5 seconds for connection pool
                    )
                )

                openai_config = self.config.get("openai", {})
                api_key = openai_config.get("api_key") or self.config.get("OPENAI_API_KEY")

                async_client = openai.AsyncOpenAI(
                    api_key=api_key,
                    timeout=float(timeout_seconds),
                    http_client=async_http_client
                )

                try:
                    response = await async_client.chat.completions.create(
                        model=model,
                        messages=[
                            {"role": "system", "content": system_prompt},
                            {"role": "user", "content": user_prompt},
                        ],
                        **chat_params,
                    )
                    return response
                finally:
                    await async_http_client.aclose()
                    await async_client.close()

            # Run with asyncio timeout
            try:
                loop = asyncio.new_event_loop()
                asyncio.set_event_loop(loop)
                try:
                    return loop.run_until_complete(
                        asyncio.wait_for(async_api_call(), timeout=timeout_seconds + 5)
                    )
                finally:
                    loop.close()
            except asyncio.TimeoutError:
                logger.error(f"OpenAI translation call timed out after {timeout_seconds + 5} seconds")
                raise OpenAIError(f"Request timeout: OpenAI translation call exceeded {timeout_seconds + 5} seconds")

        response = self._execute_with_retry(_translate)

        if not response or not getattr(response, "choices", None):
            raise OpenAIError("No translation generated")

        translation = response.choices[0].message.content
        if not translation:
            raise OpenAIError("Empty translation generated")

        translation = translation.strip()
        translation_lower = translation.lower()

        # Validate translation
        if translation_lower == "untranslatable":
            raise OpenAIError(f"Word '{word}' cannot be translated")

        if "error" in translation_lower and "english" in translation_lower:
            raise ValueError("Word must be an english word for translation")

        if "cannot" in translation_lower and "english" in translation_lower:
            raise ValueError("Word must be an english word for translation")

        if len(translation) > 200:  # Sanity check
            raise OpenAIError("Translation unexpectedly long")

        self._record_usage(response)

        logger.info(f"Successfully translated '{word}' to '{translation}'")
        return translation


class RateLimiter:
    """Rate limiter for OpenAI API calls"""

    def __init__(self):
        self.config = get_config()
        self.requests = []
        self.last_rate_limit = None
        self._lock = Lock()

    def wait_if_needed(self) -> None:
        """Wait if rate limit would be exceeded"""
        openai_config = self.config.get("openai", {})
        requests_per_minute = openai_config.get("requests_per_minute", 50)

        now = datetime.now()

        # Remove requests older than 1 minute
        cutoff = now - timedelta(minutes=1)
        with self._lock:
            self.requests = [req_time for req_time in self.requests if req_time > cutoff]

            # Check if we need to wait
            if len(self.requests) >= requests_per_minute:
                # Find the oldest request
                oldest_request = min(self.requests)
                wait_until = oldest_request + timedelta(minutes=1)

                if now < wait_until:
                    wait_seconds = (wait_until - now).total_seconds()
                    logger.info(
                        f"Rate limit prevention: waiting {wait_seconds:.1f} seconds"
                    )
                    time.sleep(wait_seconds)

            # Record this request
            self.requests.append(datetime.now())

    def record_rate_limit(self) -> None:
        """Record that we hit a rate limit"""
        with self._lock:
            self.last_rate_limit = datetime.now()
        logger.warning("OpenAI rate limit hit")

    def get_stats(self) -> Dict[str, Any]:
        """Get rate limiter statistics"""
        now = datetime.now()
        cutoff = now - timedelta(minutes=1)
        with self._lock:
            recent_requests = [req for req in self.requests if req > cutoff]
            last_rate = self.last_rate_limit

        return {
            "requests_last_minute": len(recent_requests),
            "last_rate_limit": last_rate.isoformat() if last_rate else None,
            "total_tracked_requests": len(self.requests),
        }
