"""
Configuration Management

Centralized configuration loading with environment variable substitution
and dynamic port allocation. No magic numbers anywhere in the codebase.
"""

import logging
import os
import socket
from typing import Any, Dict, Optional

import yaml


class ConfigError(Exception):
    """Configuration loading error"""

    pass


class PortFinder:
    """Find available ports dynamically"""

    @staticmethod
    def find_free_port(
        min_port: int = 5000, max_port: int = 5999, host: str = "127.0.0.1"
    ) -> int:
        """
        Find a free port in the specified range

        Args:
            min_port: Minimum port number to try
            max_port: Maximum port number to try
            host: Host to bind to

        Returns:
            Available port number

        Raises:
            ConfigError: If no free port found in range
        """
        for port in range(min_port, max_port + 1):
            try:
                with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
                    sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
                    sock.bind((host, port))
                    return port
            except OSError:
                continue

        raise ConfigError(f"No free port found in range {min_port}-{max_port}")

    @staticmethod
    def is_port_available(port: int, host: str = "127.0.0.1") -> bool:
        """Check if a specific port is available"""
        try:
            with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
                sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
                sock.bind((host, port))
                return True
        except OSError:
            return False


class ConfigLoader:
    """Centralized configuration loader with validation"""

    def __init__(self, config_path: Optional[str] = None):
        self.config_path = config_path or self._find_config_file()
        self.config = None
        self._allocated_ports = {}

    def _find_config_file(self) -> str:
        """Find the configuration file"""
        possible_paths = [
            "config.yaml",
            "../config.yaml",
            "../../config.yaml",
            os.path.join(os.path.dirname(__file__), "..", "..", "config.yaml"),
        ]

        for path in possible_paths:
            if os.path.exists(path):
                return os.path.abspath(path)

        raise ConfigError("Configuration file config.yaml not found")

    def _substitute_env_vars(self, obj: Any) -> Any:
        """Recursively substitute environment variables in config"""
        if isinstance(obj, dict):
            return {key: self._substitute_env_vars(value) for key, value in obj.items()}
        elif isinstance(obj, list):
            return [self._substitute_env_vars(item) for item in obj]
        elif isinstance(obj, str) and obj.startswith("${") and obj.endswith("}"):
            env_var = obj[2:-1]
            value = os.getenv(env_var)
            if value is None:
                # Leave placeholder for later validation/overrides
                return obj
            return value
        else:
            return obj

    def _allocate_dynamic_ports(self, config: Dict[str, Any]) -> Dict[str, Any]:
        """Allocate dynamic ports where port is 0"""
        server_config = config.get("server", {})

        for service in ["backend", "frontend"]:
            if service in server_config:
                service_config = server_config[service]
                port = service_config.get("port", 0)

                if port == 0:  # Dynamic allocation requested
                    host = service_config.get("host", "127.0.0.1")
                    min_port = service_config.get("min_port", 5000)
                    max_port = service_config.get("max_port", 5999)

                    allocated_port = PortFinder.find_free_port(min_port, max_port, host)
                    service_config["port"] = allocated_port
                    self._allocated_ports[service] = allocated_port

                    logging.info(f"Allocated port {allocated_port} for {service}")

        return config

    def load(self) -> Dict[str, Any]:
        """Load and process configuration"""
        try:
            with open(self.config_path, "r") as file:
                raw_config = yaml.safe_load(file)

            # Substitute environment variables
            config = self._substitute_env_vars(raw_config)

            # Allocate dynamic ports
            config = self._allocate_dynamic_ports(config)

            # Validate configuration
            self._validate_config(config)

            self.config = config
            return config

        except Exception as e:
            raise ConfigError(f"Failed to load configuration: {e}")

    def _validate_config(self, config: Dict[str, Any]) -> None:
        """Validate configuration structure and values"""
        required_sections = ["app", "server", "database", "openai", "story_generation"]

        for section in required_sections:
            if section not in config:
                raise ConfigError(f"Missing required configuration section: {section}")

        # Validate OpenAI API key
        openai_config = config.get("openai", {})
        testing_mode = bool(config.get("TESTING")) or os.getenv("FLASK_ENV") == "testing"
        dev_mode = bool(config.get("development", {}).get("debug_mode", False))
        api_key = openai_config.get("api_key")
        if not api_key or (isinstance(api_key, str) and api_key.startswith("${")):
            fallback_key = config.get("OPENAI_API_KEY")
            if fallback_key and not fallback_key.startswith("${"):
                openai_config["api_key"] = fallback_key
                api_key = fallback_key

        if (not api_key or (isinstance(api_key, str) and api_key.startswith("${"))) and not (testing_mode or dev_mode):
            raise ConfigError("OpenAI API key not properly configured")

        # Validate age ranges
        story_config = config.get("story_generation", {})
        word_count_config = story_config.get("word_count_by_age", {})

        for age, word_count in word_count_config.items():
            if age != "default" and not isinstance(age, int):
                continue

            if (
                not isinstance(word_count, dict)
                or "min" not in word_count
                or "max" not in word_count
            ):
                raise ConfigError(f"Invalid word count configuration for age {age}")

            if word_count["min"] >= word_count["max"]:
                raise ConfigError(f"Invalid word count range for age {age}: min >= max")

    def get(self, key_path: str, default: Any = None) -> Any:
        """
        Get configuration value using dot notation

        Args:
            key_path: Dot-separated path to config value (e.g., 'server.backend.port')
            default: Default value if key not found

        Returns:
            Configuration value
        """
        if self.config is None:
            raise ConfigError("Configuration not loaded. Call load() first.")

        keys = key_path.split(".")
        value = self.config

        for key in keys:
            if isinstance(value, dict) and key in value:
                value = value[key]
            else:
                return default

        return value

    def get_allocated_port(self, service: str) -> Optional[int]:
        """Get dynamically allocated port for a service"""
        return self._allocated_ports.get(service)

    def get_word_count_for_age(self, age: int) -> Dict[str, int]:
        """Get word count range for specific age"""
        word_count_config = self.get("story_generation.word_count_by_age", {})

        # Try exact age match first
        if age in word_count_config:
            return word_count_config[age]

        # Find closest age range
        ages = [a for a in word_count_config.keys() if isinstance(a, int)]
        if not ages:
            return word_count_config.get("default", {"min": 100, "max": 300})

        closest_age = min(ages, key=lambda x: abs(x - age))
        return word_count_config[closest_age]

    def update_cors_origins(self, frontend_port: int) -> None:
        """Update CORS origins with actual frontend port"""
        if self.config is None:
            return

        cors_config = self.config.get("api", {}).get("cors", {})
        if "origins" in cors_config:
            origins = cors_config["origins"]
            updated_origins = []

            for origin in origins:
                if ":3000" in origin:  # Replace default frontend port
                    updated_origin = origin.replace(":3000", f":{frontend_port}")
                    updated_origins.append(updated_origin)
                else:
                    updated_origins.append(origin)

            cors_config["origins"] = updated_origins

    def setup_logging(self) -> None:
        """Setup logging based on configuration"""
        logging_config = self.get("logging", {})

        level = getattr(logging, logging_config.get("level", "INFO"))
        format_str = logging_config.get(
            "format", "%(asctime)s - %(name)s - %(levelname)s - %(message)s"
        )

        # Configure root logger
        logging.basicConfig(level=level, format=format_str)

        # Setup file logging if enabled
        file_config = logging_config.get("file_logging", {})
        if file_config.get("enabled", False):
            log_path = file_config.get("path", "logs/app.log")

            # Create log directory
            os.makedirs(os.path.dirname(log_path), exist_ok=True)

            from logging.handlers import RotatingFileHandler

            file_handler = RotatingFileHandler(
                log_path,
                maxBytes=file_config.get("max_size", 10485760),
                backupCount=file_config.get("backup_count", 5),
            )
            file_handler.setFormatter(logging.Formatter(format_str))
            logging.getLogger().addHandler(file_handler)

    def is_development(self) -> bool:
        """Check if running in development mode"""
        return self.get("development.debug_mode", False)

    def is_testing(self) -> bool:
        """Check if running in testing mode"""
        return bool(self.config and self.config.get("TESTING")) or os.getenv("FLASK_ENV") == "testing"


# Global configuration instance
_config_loader = None


def get_config() -> ConfigLoader:
    """Get global configuration instance"""
    global _config_loader
    if _config_loader is None:
        _config_loader = ConfigLoader()
        _config_loader.load()
        _config_loader.setup_logging()
    return _config_loader


def init_config(config_path: Optional[str] = None) -> ConfigLoader:
    """Initialize configuration with optional custom path"""
    global _config_loader
    _config_loader = ConfigLoader(config_path)
    _config_loader.load()
    _config_loader.setup_logging()
    return _config_loader
