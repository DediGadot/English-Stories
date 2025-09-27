"""
Health Check API

System health monitoring and diagnostics.
All monitoring parameters from configuration.
"""

import logging
import os
import time
from typing import Any, Dict

from flask import Blueprint, current_app, jsonify, request
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy import text

from backend.config import get_config
from backend.services.openai_service import OpenAIError, OpenAIService

logger = logging.getLogger(__name__)

health_bp = Blueprint("health", __name__)


def check_database_health() -> Dict[str, Any]:
    """Check database connectivity and performance"""
    try:
        start_time = time.time()

        with current_app.db_manager.get_session() as session:
            # Simple query to test connectivity
            session.execute(text("SELECT 1"))

        end_time = time.time()
        response_time = (end_time - start_time) * 1000  # Convert to milliseconds

        return {
            "status": "healthy",
            "response_time_ms": round(response_time, 2),
            "connection_pool_size": current_app.db_manager.engine.pool.size(),
            "checked_out_connections": current_app.db_manager.engine.pool.checkedout(),
        }

    except SQLAlchemyError as e:
        logger.error(f"Database health check failed: {e}")
        return {"status": "unhealthy", "error": str(e)}
    except Exception as e:
        logger.error(f"Database health check error: {e}")
        return {"status": "unhealthy", "error": f"Unexpected error: {e}"}


def check_openai_health() -> Dict[str, Any]:
    """Check OpenAI service connectivity"""
    config = get_config()

    # Skip OpenAI check in testing mode
    if config.is_testing():
        return {"status": "skipped", "reason": "testing_mode"}

    try:
        start_time = time.time()

        # Simple test to verify API key and connectivity
        service = OpenAIService()

        # We don't actually make a request to avoid costs and rate limits
        # Just verify the service can be initialized
        if service._client is None:
            raise OpenAIError("Service not properly initialized")

        end_time = time.time()
        response_time = (end_time - start_time) * 1000

        return {
            "status": "healthy",
            "response_time_ms": round(response_time, 2),
            "model": config.get("openai.model", "unknown"),
            "rate_limiter_stats": service._rate_limiter.get_stats(),
        }

    except OpenAIError as e:
        logger.error(f"OpenAI health check failed: {e}")
        return {"status": "unhealthy", "error": str(e)}
    except Exception as e:
        logger.error(f"OpenAI health check error: {e}")
        return {"status": "unhealthy", "error": f"Unexpected error: {e}"}


def check_system_resources() -> Dict[str, Any]:
    """Check system resource usage"""
    try:
        import shutil

        import psutil

        # CPU usage
        cpu_percent = psutil.cpu_percent(interval=1)

        # Memory usage
        memory = psutil.virtual_memory()
        memory_percent = memory.percent

        # Disk usage (where the app is running)
        disk_usage = shutil.disk_usage(os.getcwd())
        disk_total = disk_usage.total
        disk_used = disk_usage.used
        disk_percent = (disk_used / disk_total) * 100

        # Get alert thresholds from config
        config = get_config()
        monitoring_config = config.get("monitoring.alerts", {})
        memory_threshold = monitoring_config.get("memory_usage_threshold", 0.9) * 100

        return {
            "status": "healthy" if memory_percent < memory_threshold else "warning",
            "cpu_percent": round(cpu_percent, 1),
            "memory_percent": round(memory_percent, 1),
            "disk_percent": round(disk_percent, 1),
            "memory_available_gb": round(memory.available / (1024**3), 2),
            "disk_free_gb": round((disk_total - disk_used) / (1024**3), 2),
        }

    except ImportError:
        return {"status": "unavailable", "error": "psutil not available"}
    except Exception as e:
        logger.error(f"System resources check error: {e}")
        return {"status": "error", "error": str(e)}


def get_application_info() -> Dict[str, Any]:
    """Get application information"""
    config = get_config()

    app_config = config.get("app", {})

    return {
        "name": app_config.get("name", "English Stories"),
        "version": app_config.get("version", "1.0.0"),
        "environment": "development" if config.is_development() else "production",
        "debug_mode": config.is_development(),
        "python_version": os.sys.version,
        "uptime_seconds": time.time()
        - getattr(current_app, "_start_time", time.time()),
    }


@health_bp.route("/health", methods=["GET"])
def health_check():
    """Basic health check endpoint"""
    try:
        logger.info("=== HEALTH CHECK REQUEST RECEIVED ===")
        logger.debug(f"Request headers: {dict(request.headers) if hasattr(request, 'headers') else 'N/A'}")
        logger.debug(f"Request remote addr: {getattr(request, 'remote_addr', 'N/A')}")
        logger.debug(f"Request method: {getattr(request, 'method', 'N/A')}")
        logger.debug(f"Request URL: {getattr(request, 'url', 'N/A')}")

        # Record start time for this app if not already set
        if not hasattr(current_app, "_start_time"):
            current_app._start_time = time.time()
            logger.debug(f"Set app start time: {current_app._start_time}")

        # Perform basic checks
        logger.debug("Performing database health check...")
        database_health = check_database_health()
        logger.debug(f"Database health check result: {database_health}")

        # Determine overall status
        overall_status = "healthy"
        if database_health["status"] != "healthy":
            overall_status = "unhealthy"
            logger.warning(f"Database is unhealthy, setting overall status to: {overall_status}")
        else:
            logger.debug(f"Database is healthy, overall status: {overall_status}")

        response = {
            "status": overall_status,
            "timestamp": time.time(),
            "checks": {"database": database_health},
        }

        status_code = 200 if overall_status == "healthy" else 503
        logger.info(f"Health check response: status_code={status_code}, response={response}")

        return jsonify(response), status_code

    except Exception as e:
        logger.error(f"Health check error: {type(e).__name__}: {e}")
        logger.exception("Health check exception details:")
        error_response = {"status": "error", "timestamp": time.time(), "error": str(e)}
        logger.error(f"Error response: {error_response}")
        return jsonify(error_response), 500


@health_bp.route("/health/detailed", methods=["GET"])
def detailed_health_check():
    """Detailed health check with all subsystems"""
    try:
        # Record start time for this app if not already set
        if not hasattr(current_app, "_start_time"):
            current_app._start_time = time.time()

        # Perform all health checks
        database_health = check_database_health()
        openai_health = check_openai_health()
        system_health = check_system_resources()
        app_info = get_application_info()

        # Determine overall status
        overall_status = "healthy"
        warning_count = 0
        error_count = 0

        checks = {
            "database": database_health,
            "openai": openai_health,
            "system": system_health,
        }

        for check_name, check_result in checks.items():
            status = check_result.get("status", "unknown")
            if status == "unhealthy" or status == "error":
                overall_status = "unhealthy"
                error_count += 1
            elif status == "warning":
                if overall_status == "healthy":
                    overall_status = "warning"
                warning_count += 1

        response = {
            "status": overall_status,
            "timestamp": time.time(),
            "summary": {
                "total_checks": len(checks),
                "healthy_checks": len(
                    [c for c in checks.values() if c.get("status") == "healthy"]
                ),
                "warning_checks": warning_count,
                "error_checks": error_count,
            },
            "checks": checks,
            "application": app_info,
        }

        # Return appropriate status code
        if overall_status == "healthy":
            status_code = 200
        elif overall_status == "warning":
            status_code = 200  # Warnings are still OK
        else:
            status_code = 503  # Service unavailable

        return jsonify(response), status_code

    except Exception as e:
        logger.error(f"Detailed health check error: {e}")
        return (
            jsonify({"status": "error", "timestamp": time.time(), "error": str(e)}),
            500,
        )


@health_bp.route("/health/ready", methods=["GET"])
def readiness_check():
    """Kubernetes-style readiness check"""
    try:
        # Check if all critical services are ready
        database_health = check_database_health()

        if database_health["status"] == "healthy":
            return jsonify({"status": "ready"}), 200
        else:
            return (
                jsonify({"status": "not ready", "reason": "database_unavailable"}),
                503,
            )

    except Exception as e:
        logger.error(f"Readiness check error: {e}")
        return (
            jsonify({"status": "not ready", "reason": "check_failed", "error": str(e)}),
            503,
        )


@health_bp.route("/health/live", methods=["GET"])
def liveness_check():
    """Kubernetes-style liveness check"""
    try:
        # Simple check to see if the application is alive
        # Don't check external dependencies here

        response = {"status": "alive", "timestamp": time.time()}

        return jsonify(response), 200

    except Exception as e:
        logger.error(f"Liveness check error: {e}")
        return jsonify({"status": "error", "error": str(e)}), 500


@health_bp.route("/metrics", methods=["GET"])
def metrics():
    """Prometheus-style metrics endpoint"""
    try:
        # Get database stats
        db_stats = current_app.db_manager.get_story_stats()
        translation_stats = current_app.db_manager.get_translation_stats()

        # System metrics
        system_health = check_system_resources()

        metrics_data = {
            "stories_total": db_stats.get("total_stories", 0),
            "translations_total": translation_stats.get("total_translations", 0),
            "translations_cache_hits": translation_stats.get("cache_hit_potential", 0),
            "system_memory_percent": system_health.get("memory_percent", 0),
            "system_cpu_percent": system_health.get("cpu_percent", 0),
            "system_disk_percent": system_health.get("disk_percent", 0),
        }

        # Add application uptime
        if hasattr(current_app, "_start_time"):
            metrics_data["app_uptime_seconds"] = time.time() - current_app._start_time

        return jsonify(metrics_data), 200

    except Exception as e:
        logger.error(f"Metrics error: {e}")
        return jsonify({"error": "Failed to generate metrics", "message": str(e)}), 500


@health_bp.route("/debug/frontend-config", methods=["GET"])
def debug_frontend_config():
    """Debug endpoint for frontend configuration issues"""
    try:
        logger.info("=== FRONTEND CONFIG DEBUG REQUEST ===")
        logger.debug(f"Request headers: {dict(request.headers)}")
        logger.debug(f"Request from: {request.remote_addr}")

        config = get_config()
        debug_info = {
            "timestamp": time.time(),
            "backend_status": "running",
            "config_loaded": config is not None,
            "server_config": config.get("server", {}) if config else None,
            "cors_config": config.get("cors", {}) if config else None,
            "environment": {
                "FLASK_ENV": os.getenv("FLASK_ENV"),
                "PYTHONPATH": os.getenv("PYTHONPATH"),
            },
            "database_health": check_database_health(),
            "request_info": {
                "method": request.method,
                "url": request.url,
                "remote_addr": request.remote_addr,
                "user_agent": request.headers.get("User-Agent", "N/A"),
            }
        }

        logger.info(f"Frontend config debug info: {debug_info}")
        return jsonify(debug_info), 200

    except Exception as e:
        logger.error(f"Frontend config debug error: {type(e).__name__}: {e}")
        logger.exception("Frontend config debug exception:")
        return jsonify({
            "error": "Frontend config debug failed",
            "exception": str(e),
            "timestamp": time.time()
        }), 500


@health_bp.route("/backend-port", methods=["GET"])
def get_backend_port():
    """Serve backend port info for frontend discovery - the ONLY reliable way"""
    try:
        logger.debug("Backend port info requested")

        from pathlib import Path
        import json

        project_root = Path(__file__).parent.parent.parent
        port_file = project_root / ".backend_port"

        if not port_file.exists():
            logger.warning("Backend port file does not exist")
            return jsonify({
                "error": "Backend port file not found",
                "timestamp": time.time()
            }), 404

        with open(port_file, 'r') as f:
            port_info = json.load(f)

        logger.debug(f"Serving backend port info: {port_info}")
        return jsonify(port_info), 200

    except Exception as e:
        logger.error(f"Failed to serve backend port info: {type(e).__name__}: {e}")
        logger.exception("Backend port service exception:")
        return jsonify({
            "error": "Failed to read backend port info",
            "exception": str(e),
            "timestamp": time.time()
        }), 500
