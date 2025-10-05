"""
Flask Application

Main Flask application with dynamic port allocation and configuration-driven setup.
Proper error handling, CORS, and modular structure.
"""

import logging
import os
from typing import Any, Dict, Optional

from flask import Flask, jsonify
from flask_cors import CORS
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from backend.api.health import health_bp
from backend.api.illustrations import illustrations_bp
from backend.api.stories import stories_bp
from backend.api.translations import translations_bp
from backend.config import get_config, init_config
from backend.models import DatabaseManager

logger = logging.getLogger(__name__)


class ApplicationError(Exception):
    """Base application error"""

    pass


def create_app(
    config_overrides: Optional[Dict[str, Any]] = None, **kwargs: Any
) -> Flask:
    """
    Application factory with configuration-driven setup

    Args:
        config_overrides: Optional configuration overrides for testing
        **kwargs: Additional overrides (e.g., testing=True)

    Returns:
        Configured Flask application
    """
    # Initialize configuration
    config = init_config()

    merged_overrides: Dict[str, Any] = {}
    if config_overrides:
        merged_overrides.update(config_overrides)
    if kwargs:
        merged_overrides.update(kwargs)

    flask_overrides = {}

    # Apply overrides for testing
    if merged_overrides:
        for key, value in merged_overrides.items():
            if key.lower() == "testing":
                config.config["TESTING"] = bool(value)
                flask_overrides["TESTING"] = bool(value)
                continue
            # Simple dot notation support
            if "." in key:
                parts = key.split(".")
                current = config.config
                for part in parts[:-1]:
                    if part not in current or not isinstance(current[part], dict):
                        current[part] = {}
                    current = current[part]
                current[parts[-1]] = value
            else:
                config.config[key] = value
                if key.isupper():
                    flask_overrides[key] = value
                if key == "OPENAI_API_KEY":
                    openai_section = config.config.setdefault("openai", {})
                    openai_section["api_key"] = value

    # Create Flask app
    app = Flask(__name__)
    flask_config = _get_flask_config(config)
    if flask_overrides:
        flask_config.update(flask_overrides)
    app.config.update(flask_config)
    app.testing = app.config.get("TESTING", False)

    # Setup database
    db_manager = _setup_database(app, config)
    app.db_manager = db_manager

    # Setup CORS
    _setup_cors(app, config)

    # Setup rate limiting
    _setup_rate_limiting(app, config)

    # Register error handlers
    _register_error_handlers(app)

    # Register blueprints
    _register_blueprints(app)

    # Setup shutdown handlers
    _setup_shutdown_handlers(app)

    logger.info("Flask application created successfully")
    return app


def _get_flask_config(config) -> Dict[str, Any]:
    """Get Flask-specific configuration"""
    flask_config = {
        "SECRET_KEY": os.urandom(32),  # Generate random secret key
        "JSON_SORT_KEYS": False,
        "JSONIFY_PRETTYPRINT_REGULAR": config.is_development(),
    }

    # Security settings
    if not config.is_development():
        flask_config.update(
            {
                "SESSION_COOKIE_SECURE": True,
                "SESSION_COOKIE_HTTPONLY": True,
                "SESSION_COOKIE_SAMESITE": "Lax",
            }
        )

    return flask_config


def _setup_database(app: Flask, config) -> DatabaseManager:
    """Setup database connection and models"""
    db_config = config.get("database", {})

    override_uri = (
        app.config.get("DATABASE_URI")
        or config.get("DATABASE_URI")
        or app.config.get("SQLALCHEMY_DATABASE_URI")
    )

    if override_uri:
        database_url = override_uri
    elif config.is_testing() or app.config.get("TESTING"):
        # Use in-memory database for testing
        database_url = "sqlite:///:memory:"
    else:
        db_type = db_config.get("type", "sqlite")
        if db_type == "sqlite":
            db_path = db_config.get("path", "database/stories.db")

            # Create database directory
            if db_path and db_path not in (":memory:",):
                os.makedirs(os.path.dirname(db_path), exist_ok=True)
            database_url = f"sqlite:///{db_path}"
        else:
            raise ApplicationError(f"Unsupported database type: {db_type}")

    if database_url.startswith("sqlite:///") and database_url != "sqlite:///:memory:":
        db_path = database_url.replace("sqlite:///", "", 1)
        if db_path and db_path not in (":memory:",):
            os.makedirs(os.path.dirname(db_path), exist_ok=True)

    # Create engine with configuration
    engine_kwargs = {
        "echo": db_config.get("echo", False),
        "pool_size": db_config.get("pool_size", 10),
        "max_overflow": db_config.get("max_overflow", 20),
        "pool_timeout": db_config.get("pool_timeout", 30),
        "pool_recycle": db_config.get("pool_recycle", 3600),
    }

    # SQLite-specific settings
    if "sqlite" in database_url:
        engine_kwargs.update(
            {
                "connect_args": {
                    "check_same_thread": db_config.get("check_same_thread", False),
                    "timeout": db_config.get("timeout", 20),
                }
            }
        )

    # Ensure in-memory SQLite persists across threads for testing
    if database_url.endswith(":memory:"):
        engine_kwargs.setdefault("poolclass", StaticPool)
        engine_kwargs.pop("pool_size", None)
        engine_kwargs.pop("max_overflow", None)
        engine_kwargs.pop("pool_timeout", None)

    engine = create_engine(database_url, **engine_kwargs)
    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

    # Create database manager
    db_manager = DatabaseManager(engine, SessionLocal)

    # Create tables
    db_manager.create_tables()

    logger.info(f"Database initialized: {database_url}")
    return db_manager


def _setup_cors(app: Flask, config) -> None:
    """Setup CORS with configuration"""
    cors_config = config.get("api.cors", {})

    if cors_config.get("enabled", True):
        CORS(
            app,
            origins=cors_config.get("origins", ["*"]),
            methods=cors_config.get(
                "methods", ["GET", "POST", "PUT", "DELETE", "OPTIONS"]
            ),
            allow_headers=cors_config.get("headers", ["Content-Type", "Authorization"]),
        )

        logger.info("CORS enabled")


def _setup_rate_limiting(app: Flask, config) -> None:
    """Setup rate limiting with configuration"""
    rate_config = config.get("api.rate_limiting", {})

    if app.config.get("TESTING") or config.is_testing():
        logger.info("Rate limiting disabled in testing mode")
        app.limiter = None
        return

    if rate_config.get("enabled", True):
        limiter = Limiter(
            key_func=get_remote_address,
            default_limits=[
                f"{rate_config.get('requests_per_minute', 100)}/minute",
                f"{rate_config.get('burst_requests', 20)}/second",
            ],
            storage_uri=rate_config.get("storage_uri"),
        )
        limiter.init_app(app)
        app.limiter = limiter
        logger.info("Rate limiting enabled")


def _register_error_handlers(app: Flask) -> None:
    """Register global error handlers"""

    @app.errorhandler(400)
    def bad_request(error):
        return (
            jsonify(
                {
                    "error": "Bad request",
                    "message": str(error.description)
                    if hasattr(error, "description")
                    else "Invalid request",
                }
            ),
            400,
        )

    @app.errorhandler(404)
    def not_found(error):
        return (
            jsonify(
                {
                    "error": "Not found",
                    "message": "The requested resource was not found",
                }
            ),
            404,
        )

    @app.errorhandler(429)
    def rate_limit_exceeded(error):
        return (
            jsonify(
                {
                    "error": "Rate limit exceeded",
                    "message": "Too many requests. Please try again later.",
                    "retry_after": getattr(error, "retry_after", 60),
                }
            ),
            429,
        )

    @app.errorhandler(500)
    def internal_error(error):
        config = get_config()
        error_response = {
            "error": "Internal server error",
            "message": "An unexpected error occurred",
        }

        # Include details in development mode
        if config.is_development():
            error_response["details"] = str(error)

        logger.error(f"Internal server error: {error}")
        return jsonify(error_response), 500

    @app.errorhandler(502)
    def bad_gateway(error):
        return (
            jsonify(
                {
                    "error": "Service unavailable",
                    "message": "External service temporarily unavailable",
                }
            ),
            502,
        )

    @app.errorhandler(503)
    def service_unavailable(error):
        return (
            jsonify(
                {
                    "error": "Service unavailable",
                    "message": "Service temporarily unavailable",
                }
            ),
            503,
        )


def _register_blueprints(app: Flask) -> None:
    """Register API blueprints"""
    app.register_blueprint(health_bp, url_prefix="/api")
    app.register_blueprint(illustrations_bp, url_prefix="/api")
    app.register_blueprint(stories_bp, url_prefix="/api")
    app.register_blueprint(translations_bp, url_prefix="/api")

    logger.info("API blueprints registered")


def _setup_shutdown_handlers(app: Flask) -> None:
    """Setup cleanup handlers for graceful shutdown"""

    @app.teardown_appcontext
    def close_db_session(error):
        """Close database session on request end"""
        # Database sessions are handled per-request in blueprints
        pass

    def cleanup_on_exit():
        """Cleanup resources on application exit"""
        logger.info("Application shutting down...")
        # Clean up the backend port files
        try:
            from pathlib import Path
            project_root = Path(__file__).parent.parent
            port_file = project_root / ".backend_port"
            frontend_port_file = project_root / "frontend" / "public" / "backend_port.json"

            if port_file.exists():
                port_file.unlink()
                logger.info("Backend port file cleaned up")

            if frontend_port_file.exists():
                frontend_port_file.unlink()
                logger.info("Frontend port file cleaned up")

        except Exception as e:
            logger.debug(f"Failed to clean up port files: {e}")

    import atexit

    atexit.register(cleanup_on_exit)


def _write_backend_port_file(port: int, host: str = "127.0.0.1") -> None:
    """
    Write backend port info to files for reliable frontend discovery.
    No more port scanning bullshit - this is the authoritative source.
    """
    import json
    import shutil
    import time
    from pathlib import Path

    project_root = Path(__file__).parent.parent
    port_file = project_root / ".backend_port"

    port_info = {
        "port": port,
        "host": host,
        "base_url": f"http://{host}:{port}",
        "api_url": f"http://{host}:{port}/api",
        "health_url": f"http://{host}:{port}/api/health",
        "timestamp": time.time(),
        "pid": os.getpid()
    }

    try:
        # Write to project root
        with open(port_file, 'w') as f:
            json.dump(port_info, f, indent=2)
        logger.info(f"Backend port file written: {port_file}")
        logger.debug(f"Port info: {port_info}")

        # Also copy to frontend public directory so it can be served statically
        frontend_public = project_root / "frontend" / "public"
        if frontend_public.exists():
            frontend_port_file = frontend_public / "backend_port.json"
            shutil.copy2(port_file, frontend_port_file)
            logger.info(f"Backend port file copied to frontend: {frontend_port_file}")

        # Set file permissions
        os.chmod(port_file, 0o644)

    except Exception as e:
        logger.error(f"Failed to write backend port file: {e}")
        # This is not fatal - the backend can still work without it


def run_development_server() -> None:
    """Run development server with dynamic port allocation"""
    config = get_config()

    # Get server configuration
    backend_config = config.get("server.backend", {})
    host = backend_config.get("host", "127.0.0.1")
    port = backend_config.get("port", 0)  # 0 for dynamic allocation
    debug = backend_config.get("debug", True)
    threaded = backend_config.get("threaded", True)

    # Create application
    app = create_app()

    # Update CORS with actual frontend port if available
    frontend_port = config.get_allocated_port("frontend")
    if frontend_port:
        config.update_cors_origins(frontend_port)

    # Log server information
    allocated_port = config.get_allocated_port("backend")
    actual_port = allocated_port if allocated_port else port

    logger.info(f"Starting development server on {host}:{actual_port}")
    logger.info(f"Debug mode: {debug}")

    if frontend_port:
        logger.info(f"Frontend expected on port: {frontend_port}")

    # Write the actual backend port to a file for frontend discovery
    # This is the ONLY reliable way to communicate the port
    _write_backend_port_file(actual_port, host)

    try:
        app.run(
            host=host,
            port=actual_port,
            debug=debug,
            threaded=threaded,
            use_reloader=False,  # Disable reloader to prevent port conflicts
        )
    except OSError as e:
        if "Address already in use" in str(e):
            logger.error(f"Port {actual_port} is already in use")
            # Try to find another port
            from backend.config import PortFinder

            try:
                new_port = PortFinder.find_free_port(
                    backend_config.get("min_port", 5000),
                    backend_config.get("max_port", 5999),
                    host,
                )
                logger.info(f"Trying alternative port: {new_port}")
                _write_backend_port_file(new_port, host)
                app.run(
                    host=host,
                    port=new_port,
                    debug=debug,
                    threaded=threaded,
                    use_reloader=False,
                )
            except Exception as retry_error:
                logger.error(
                    f"Failed to start server on alternative port: {retry_error}"
                )
                raise
        else:
            raise


if __name__ == "__main__":
    # Initialize logging
    logging.basicConfig(level=logging.INFO)

    # Run development server
    run_development_server()
