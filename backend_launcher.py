#!/usr/bin/env python3
"""
Backend launcher with port override capability
Simple wrapper that modifies the config and starts the backend
"""

import argparse
import atexit
import logging
import os
import sys
import tempfile
import yaml
from pathlib import Path

def setup_debug_logging():
    """Setup debug logging for backend launcher"""
    logging.basicConfig(
        level=logging.DEBUG,
        format='%(asctime)s.%(msecs)03d [%(levelname)-8s] LAUNCHER %(filename)s:%(lineno)d %(funcName)s() - %(message)s',
        datefmt='%Y-%m-%d %H:%M:%S'
    )
    return logging.getLogger(__name__)

def main():
    logger = setup_debug_logging()
    logger.info("=== BACKEND LAUNCHER STARTED ===")

    parser = argparse.ArgumentParser(description='Start backend with specific port')
    parser.add_argument('--port', type=int, default=0, help='Port to use (0 for dynamic)')
    parser.add_argument('--host', default='127.0.0.1', help='Host to bind to')
    args = parser.parse_args()

    logger.info(f"Command line arguments: port={args.port}, host={args.host}")

    project_root = Path(__file__).parent
    logger.debug(f"Project root: {project_root}")
    logger.debug(f"Current working directory: {os.getcwd()}")
    logger.debug(f"Python path: {sys.path}")

    temp_config_file = None

    if args.port > 0:
        logger.info(f"=== CREATING CUSTOM CONFIG FOR PORT {args.port} ===")
        # Load original config
        config_file = project_root / "config.yaml"
        logger.debug(f"Loading original config from: {config_file}")
        logger.debug(f"Config file exists: {config_file.exists()}")

        try:
            with open(config_file) as f:
                config = yaml.safe_load(f)
            logger.debug(f"Original config loaded successfully")
            logger.debug(f"Original server config: {config.get('server', {})}")
        except Exception as e:
            logger.error(f"Failed to load original config: {e}")
            raise

        # Override backend port
        logger.info(f"Overriding backend port to {args.port}")
        config['server']['backend']['port'] = args.port
        config['server']['backend']['host'] = args.host
        logger.debug(f"Modified server config: {config.get('server', {})}")

        # Write temporary config
        logger.debug("Creating temporary config file...")
        temp_config_fd, temp_config_file = tempfile.mkstemp(suffix='.yaml', prefix='backend_config_')
        logger.debug(f"Temporary config file: {temp_config_file}")

        try:
            with os.fdopen(temp_config_fd, 'w') as f:
                yaml.dump(config, f)
            logger.debug("Temporary config file written successfully")

            # Log the content for debugging (truncated for performance)
            with open(temp_config_file, 'r') as f:
                temp_content = f.read()
                content_preview = temp_content[:500] + "..." if len(temp_content) > 500 else temp_content
                logger.debug(f"Temporary config content (first 500 chars):\n{content_preview}")
        except Exception as e:
            logger.error(f"Failed to write temporary config: {e}")
            raise

        # Clean up temp file on exit
        def cleanup():
            if temp_config_file and os.path.exists(temp_config_file):
                logger.debug(f"Cleaning up temporary config file: {temp_config_file}")
                os.unlink(temp_config_file)
        atexit.register(cleanup)

        # Initialize config with custom path
        logger.info(f"=== INITIALIZING CONFIG WITH CUSTOM PATH ===")
        try:
            from backend.config import init_config
            logger.debug(f"Calling init_config with: {temp_config_file}")
            config_loader = init_config(temp_config_file)
            logger.info(f"Custom config initialized successfully")
            logger.debug(f"Config loader: {config_loader}")
        except Exception as e:
            logger.error(f"Failed to initialize custom config: {e}")
            logger.exception("Config initialization exception:")
            raise
    else:
        logger.info("=== USING DEFAULT CONFIG INITIALIZATION ===")
        # Use default config initialization
        try:
            from backend.config import init_config
            logger.debug("Calling init_config with default path")
            config_loader = init_config()
            logger.info("Default config initialized successfully")
            logger.debug(f"Config loader: {config_loader}")
        except Exception as e:
            logger.error(f"Failed to initialize default config: {e}")
            logger.exception("Default config initialization exception:")
            raise

    # Import and run the backend
    logger.info("=== STARTING BACKEND APPLICATION ===")
    try:
        from backend.app import run_development_server
        logger.debug("Backend app module imported successfully")
        logger.info("Calling run_development_server()...")
        sys.stdout.flush()
        sys.stderr.flush()
        run_development_server()
    except Exception as e:
        logger.error(f"Failed to start backend application: {e}")
        logger.exception("Backend startup exception:")
        import traceback
        traceback.print_exc()
        raise

if __name__ == "__main__":
    main()