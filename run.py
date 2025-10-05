#!/usr/bin/env python3
"""
English Stories Runner - Because apparently nobody knows how to start services properly

This script does ONE thing well: starts the backend and frontend without breaking.
No fancy frameworks, no unnecessary dependencies, just working code.

Author: Channeling Linus Torvalds
"""

import argparse
import atexit
import json
import logging
import os
import signal
import socket
import subprocess
import sys
import threading
import time
from datetime import datetime
from pathlib import Path
from typing import List, Optional, Tuple

# Load environment variables from .env file if it exists
def load_env_file():
    """Load environment variables from .env file"""
    env_file = Path(__file__).parent / '.env'
    if env_file.exists():
        with open(env_file) as f:
            for line in f:
                line = line.strip()
                if line and not line.startswith('#') and '=' in line:
                    key, value = line.split('=', 1)
                    # Remove quotes if present
                    value = value.strip('"').strip("'")
                    os.environ[key.strip()] = value
        print(f"Loaded environment variables from {env_file}")

# Load .env on startup
load_env_file()


class ProcessManager:
    """Manages subprocesses like a proper kernel would manage tasks"""

    def __init__(self):
        self.processes: List[subprocess.Popen] = []
        self.log_files: List[str] = []
        self.output_threads: List[threading.Thread] = []
        atexit.register(self.cleanup)
        signal.signal(signal.SIGINT, self._signal_handler)
        signal.signal(signal.SIGTERM, self._signal_handler)

    def _signal_handler(self, signum, frame):
        """Handle signals properly - no hanging processes"""
        print(f"\nReceived signal {signum}, cleaning up...")
        self.cleanup()
        sys.exit(0)

    def add_process(
        self,
        proc: subprocess.Popen,
        log_file: str,
        output_thread: Optional[threading.Thread] = None,
    ):
        """Track a process and its log file"""
        self.processes.append(proc)
        self.log_files.append(log_file)
        if output_thread:
            self.output_threads.append(output_thread)

    def cleanup(self):
        """Kill all processes cleanly - no zombies allowed"""
        for proc in self.processes:
            if proc.poll() is None:  # Still running
                try:
                    proc.terminate()
                    proc.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    proc.kill()  # Die already!
                except Exception:
                    pass  # Process probably already dead

        for thread in self.output_threads:
            if thread.is_alive():
                thread.join(timeout=2)

        print("All processes terminated.")
        if self.log_files:
            print(f"Logs available in: {', '.join(self.log_files)}")


def _stream_process_output(proc: subprocess.Popen, log_path: Path, prefix: str) -> None:
    """Relay subprocess output to terminal while teeing into a log file."""
    try:
        # Ensure log file exists before streaming
        log_path.parent.mkdir(parents=True, exist_ok=True)
        with open(log_path, "a", buffering=1, encoding="utf-8") as log_file:
            if not log_file.tell():
                # Touch file to make it obvious in filesystem watchers
                log_file.flush()

            stream = proc.stdout
            if stream is None:
                return

            for raw_line in stream:
                if raw_line is None:
                    continue
                # raw_line already includes newline when text=True
                log_file.write(raw_line)
                log_file.flush()
                line = raw_line.rstrip("\n")
                timestamp = datetime.now().strftime("%H:%M:%S")
                print(f"[{prefix} {timestamp}] {line}")
    except Exception as stream_error:
        print(
            f"[runner] Failed to stream output for {prefix}: {stream_error}",
            file=sys.stderr,
        )


def launch_streamed_process(
    cmd: List[str],
    *,
    cwd: Path,
    env: Optional[dict],
    log_path: Path,
    prefix: str,
    logger: logging.Logger,
    preexec_fn=None,
    truncate_log: bool = True,
) -> Tuple[subprocess.Popen, threading.Thread]:
    """Launch a subprocess and mirror its output to stdout and a log file."""

    logger.debug(f"Launching {prefix} with command: {' '.join(cmd)}")
    logger.debug(f"Working directory: {cwd}")
    logger.debug(f"Logging streamed output to: {log_path}")

    # Truncate existing log to keep runs clean while preserving directory structure
    log_path.parent.mkdir(parents=True, exist_ok=True)
    if truncate_log:
        try:
            log_path.write_text("")
        except Exception:
            # If truncation fails (e.g., permissions), continue without raising
            pass
    else:
        log_path.touch(exist_ok=True)

    proc = subprocess.Popen(
        cmd,
        cwd=cwd,
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        bufsize=1,
        encoding="utf-8",
        errors="replace",
        preexec_fn=preexec_fn,
    )

    thread = threading.Thread(
        target=_stream_process_output,
        args=(proc, log_path, prefix),
        daemon=True,
    )
    thread.start()
    return proc, thread


def _shutdown_process(
    proc: Optional[subprocess.Popen],
    output_thread: Optional[threading.Thread],
    logger: Optional[logging.Logger] = None,
) -> None:
    """Terminate a subprocess and join its streaming thread."""
    if proc is not None and proc.poll() is None:
        try:
            proc.terminate()
            try:
                proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                if logger:
                    logger.warning("Process did not terminate gracefully; killing")
                proc.kill()
        except Exception as termination_error:
            if logger:
                logger.debug(
                    "Exception while terminating process:",
                    exc_info=termination_error,
                )
    if output_thread and output_thread.is_alive():
        output_thread.join(timeout=2)


def setup_logging(log_dir: Path) -> logging.Logger:
    """Setup ultra-verbose logging that actually helps debug problems"""
    log_dir.mkdir(exist_ok=True)

    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    log_file = log_dir / f"runner_{timestamp}.log"

    # Configure logging format
    log_format = (
        '%(asctime)s [%(levelname)-8s] '
        '%(name)s - %(message)s'
    )

    # Configure root logger with INFO level (DEBUG for file only)
    logging.basicConfig(
        level=logging.INFO,
        format=log_format,
        datefmt='%Y-%m-%d %H:%M:%S',
        handlers=[
            logging.FileHandler(log_file),
            logging.StreamHandler(sys.stdout)
        ]
    )

    # Set file handler to DEBUG for detailed logs
    file_handler = logging.FileHandler(log_file)
    file_handler.setLevel(logging.DEBUG)
    verbose_format = (
        '%(asctime)s.%(msecs)03d [%(levelname)-8s] '
        '%(name)-20s %(filename)s:%(lineno)d %(funcName)s() - %(message)s'
    )
    file_handler.setFormatter(logging.Formatter(verbose_format, datefmt='%Y-%m-%d %H:%M:%S'))
    logging.getLogger().addHandler(file_handler)

    # Set third-party loggers to WARNING to reduce noise
    logging.getLogger("urllib3").setLevel(logging.WARNING)
    logging.getLogger("requests").setLevel(logging.WARNING)

    logger = logging.getLogger(__name__)
    logger.info(f"Ultra-verbose logging initialized: {log_file}")
    logger.debug(f"Python version: {sys.version}")
    logger.debug(f"Working directory: {os.getcwd()}")
    logger.debug(f"Environment variables: {dict(os.environ)}")

    return logger


def find_free_port(start_port: int, max_attempts: int = 50) -> Optional[int]:
    """Find a free port starting from start_port"""
    for port in range(start_port, start_port + max_attempts):
        try:
            with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
                sock.bind(('127.0.0.1', port))
                return port
        except OSError:
            continue
    return None


def kill_process_on_port(port: int, logger: logging.Logger) -> bool:
    """Kill whatever is hogging our port"""
    try:
        # Find process using the port
        result = subprocess.run(
            ['lsof', '-ti', f':{port}'],
            capture_output=True,
            text=True,
            timeout=5
        )

        if result.returncode == 0 and result.stdout.strip():
            pids = result.stdout.strip().split('\n')
            for pid in pids:
                try:
                    logger.warning(f"Killing process {pid} on port {port}")
                    os.kill(int(pid), signal.SIGTERM)
                    time.sleep(1)
                    # Check if it's still alive
                    try:
                        os.kill(int(pid), 0)
                        logger.warning(f"Process {pid} didn't die nicely, using SIGKILL")
                        os.kill(int(pid), signal.SIGKILL)
                    except ProcessLookupError:
                        pass  # Already dead
                except (ValueError, ProcessLookupError, PermissionError) as e:
                    logger.error(f"Failed to kill process {pid}: {e}")
            return True
        return False
    except (subprocess.SubprocessError, FileNotFoundError):
        # lsof not available, try netstat
        try:
            result = subprocess.run(
                ['netstat', '-tlpn'],
                capture_output=True,
                text=True,
                timeout=5
            )
            # Parse netstat output - this is ugly but works
            for line in result.stdout.split('\n'):
                if f':{port} ' in line and 'LISTEN' in line:
                    logger.warning(f"Port {port} is occupied, but couldn't kill the process")
                    return False
        except subprocess.SubprocessError:
            pass
    return False


def check_dependencies(logger: logging.Logger) -> bool:
    """Check that we have what we need"""
    project_root = Path(__file__).parent

    # Check virtual environment
    venv_path = project_root / "venv"
    if not venv_path.exists():
        logger.error("Virtual environment not found at ./venv")
        logger.error("Run: python3 -m venv venv && source venv/bin/activate && pip install -r requirements.txt")
        return False

    # Check backend
    backend_path = project_root / "backend"
    if not backend_path.exists():
        logger.error("Backend directory not found")
        return False

    # Check frontend
    frontend_path = project_root / "frontend"
    if not frontend_path.exists():
        logger.error("Frontend directory not found")
        return False

    # Check package.json
    package_json = frontend_path / "package.json"
    if not package_json.exists():
        logger.error("Frontend package.json not found")
        return False

    return True


def start_backend(port: int, force_kill: bool, logger: logging.Logger,
                 process_manager: ProcessManager, args=None) -> Tuple[bool, Optional[subprocess.Popen]]:
    """Start the backend service"""
    logger.info(f"=== STARTING BACKEND SERVICE ===")
    logger.info(f"Requested port: {port}")
    logger.info(f"Force kill enabled: {force_kill}")

    # Check if port is free
    logger.debug(f"Checking if port {port} is available...")
    free_port_check = find_free_port(port, 1)
    logger.debug(f"Port {port} availability check result: {free_port_check}")

    if not free_port_check:
        logger.warning(f"Port {port} is NOT available")
        if force_kill:
            logger.info(f"Attempting to kill process on port {port}...")
            kill_result = kill_process_on_port(port, logger)
            logger.debug(f"Kill attempt result: {kill_result}")
            if not kill_result:
                # Try alternative port
                logger.info(f"Kill failed, searching for alternative port starting from {port + 1}")
                alt_port = find_free_port(port + 1)
                logger.debug(f"Alternative port search result: {alt_port}")
                if alt_port:
                    logger.warning(f"Using alternative port {alt_port} for backend")
                    port = alt_port
                else:
                    logger.error(f"Cannot free port {port} and no alternatives available")
                    return False, None
        else:
            logger.info(f"Force kill not enabled, searching for alternative port starting from {port + 1}")
            alt_port = find_free_port(port + 1)
            logger.debug(f"Alternative port search result: {alt_port}")
            if alt_port:
                logger.warning(f"Port {port} occupied, using {alt_port}")
                port = alt_port
            else:
                logger.error(f"Port {port} occupied, use --force-kill or choose different port")
                return False, None
    else:
        logger.info(f"Port {port} is available for backend")

    # Get host configuration
    host = "127.0.0.1"  # default
    if args and args.backend_host:
        host = args.backend_host
        logger.info(f"Using CLI backend host: {host}")
    elif args and args.public:
        host = "0.0.0.0"
        logger.info(f"Using public host: {host}")
    else:
        # Try to read from config
        try:
            import yaml
            project_root = Path(__file__).parent
            config_file = project_root / "config.yaml"
            if config_file.exists():
                with open(config_file) as f:
                    config = yaml.safe_load(f)
                    host = config.get('server', {}).get('backend', {}).get('host', '127.0.0.1')
                    logger.info(f"Using config host: {host}")
        except Exception as e:
            logger.warning(f"Could not read config, using default host: {e}")
            host = "127.0.0.1"

    project_root = Path(__file__).parent
    log_dir = project_root / "logs"
    log_dir.mkdir(exist_ok=True)

    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    backend_log = log_dir / f"backend_{timestamp}.log"

    # Prepare environment
    env = os.environ.copy()
    env['PYTHONPATH'] = str(project_root)
    env['FLASK_ENV'] = 'development'

    # Start backend
    logger.info(f"=== LAUNCHING BACKEND PROCESS ===")
    logger.debug(f"Project root: {project_root}")
    logger.debug(f"Backend log file: {backend_log}")
    logger.debug(f"Python executable: {project_root / 'venv' / 'bin' / 'python'}")
    logger.debug(f"Backend launcher: {project_root / 'backend_launcher.py'}")
    logger.debug(f"Environment variables: {env}")

    # Host was determined earlier in the function

    cmd = [
        str(project_root / "venv" / "bin" / "python"),
        str(project_root / "backend_launcher.py"),
        "--port", str(port),
        "--host", host
    ]
    logger.info(f"Backend command: {' '.join(cmd)}")

    proc: Optional[subprocess.Popen] = None
    output_thread: Optional[threading.Thread] = None
    try:
        proc, output_thread = launch_streamed_process(
            cmd,
            cwd=project_root,
            env=env,
            log_path=backend_log,
            prefix="backend",
            logger=logger,
            preexec_fn=os.setsid,
        )

        logger.info(f"Backend process started with PID: {proc.pid}")
        logger.debug(f"Process object: {proc}")

        # Give it a moment to start
        logger.debug("Waiting 5 seconds for backend to initialize...")
        time.sleep(5)

        poll_result = proc.poll()
        logger.debug(f"Process poll result after 2s: {poll_result}")
        if poll_result is not None:
            logger.error(f"Backend process exited early with code {poll_result}")
            logger.error(f"Check backend log for details: {backend_log}")
            # Read the log file to get actual error
            try:
                with open(backend_log, 'r') as f:
                    log_content = f.read()
                    logger.error(f"Backend log content:\n{log_content}")
            except Exception as log_read_error:
                logger.error(f"Could not read backend log: {log_read_error}")
            _shutdown_process(proc, output_thread, logger)
            return False, None

        # Verify it's actually running
        logger.info(f"=== VERIFYING BACKEND HEALTH ===")
        try:
            import requests
            health_url = f"http://localhost:{port}/api/health"
            logger.debug(f"Health check URL: {health_url}")
            logger.debug("Making health check request...")

            response = requests.get(health_url, timeout=5)
            logger.debug(f"Health check response status: {response.status_code}")
            logger.debug(f"Health check response headers: {dict(response.headers)}")

            try:
                response_json = response.json()
                logger.debug(f"Health check response body: {response_json}")
            except:
                logger.debug(f"Health check response text: {response.text}")

            if response.status_code == 200:
                logger.info(f"✅ Backend health check PASSED on port {port}")
                process_manager.add_process(proc, str(backend_log), output_thread)
                return True, proc
            else:
                logger.error(f"❌ Backend health check FAILED: HTTP {response.status_code}")
                logger.error(f"Response: {response.text}")
                _shutdown_process(proc, output_thread, logger)
                return False, None
        except ImportError:
            # requests not available, assume it's working
            logger.warning("requests module not available, skipping HTTP health check")
            logger.info(f"Backend assumed started on port {port} (health check skipped)")
            process_manager.add_process(proc, str(backend_log), output_thread)
            return True, proc
        except Exception as e:
            logger.error(f"❌ Backend health check EXCEPTION: {type(e).__name__}: {e}")
            logger.debug(f"Health check exception details:", exc_info=True)
            _shutdown_process(proc, output_thread, logger)
            return False, None

    except Exception as e:
        logger.error(f"❌ Failed to start backend process: {type(e).__name__}: {e}")
        logger.debug(f"Backend startup exception details:", exc_info=True)
        _shutdown_process(proc, output_thread, logger)
        return False, None


def start_frontend(port: int, force_kill: bool, logger: logging.Logger,
                  process_manager: ProcessManager) -> Tuple[bool, Optional[subprocess.Popen]]:
    """Start the frontend service"""
    logger.info(f"=== STARTING FRONTEND SERVICE ===")
    logger.info(f"Requested port: {port}")
    logger.info(f"Force kill enabled: {force_kill}")

    # Check if port is free
    if not find_free_port(port, 1):
        if force_kill:
            if not kill_process_on_port(port, logger):
                alt_port = find_free_port(port + 1)
                if alt_port:
                    logger.warning(f"Using alternative port {alt_port} for frontend")
                    port = alt_port
                else:
                    logger.error(f"Cannot free port {port} and no alternatives available")
                    return False, None
        else:
            alt_port = find_free_port(port + 1)
            if alt_port:
                logger.warning(f"Port {port} occupied, using {alt_port}")
                port = alt_port
            else:
                logger.error(f"Port {port} occupied, use --force-kill or choose different port")
                return False, None

    project_root = Path(__file__).parent
    frontend_dir = project_root / "frontend"
    log_dir = project_root / "logs"
    log_dir.mkdir(exist_ok=True)

    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    frontend_log = log_dir / f"frontend_{timestamp}.log"

    # Check if node_modules exists
    if not (frontend_dir / "node_modules").exists():
        logger.warning("node_modules not found, running npm install...")
        try:
            with open(frontend_log, 'w') as log_file:
                result = subprocess.run(
                    ["npm", "install"],
                    cwd=frontend_dir,
                    stdout=log_file,
                    stderr=subprocess.STDOUT,
                    timeout=300  # 5 minutes max
                )
            if result.returncode != 0:
                logger.error(f"npm install failed, check log: {frontend_log}")
                try:
                    with open(frontend_log, 'r') as f:
                        logger.error(f"npm install output:\n{f.read()}")
                except Exception as log_read_error:
                    logger.error(f"Unable to read npm install log: {log_read_error}")
                return False, None
        except subprocess.TimeoutExpired:
            logger.error("npm install timed out")
            try:
                with open(frontend_log, 'r') as f:
                    logger.error(f"npm install output:\n{f.read()}")
            except Exception as log_read_error:
                logger.error(f"Unable to read npm install log: {log_read_error}")
            return False, None
        except Exception as e:
            logger.error(f"npm install failed: {e}")
            try:
                with open(frontend_log, 'r') as f:
                    logger.error(f"npm install output:\n{f.read()}")
            except Exception as log_read_error:
                logger.error(f"Unable to read npm install log: {log_read_error}")
            return False, None

    # Prepare environment
    env = os.environ.copy()
    env['PORT'] = str(port)
    env['BROWSER'] = 'none'  # Don't auto-open browser

    # Start frontend
    proc: Optional[subprocess.Popen] = None
    output_thread: Optional[threading.Thread] = None
    try:
        proc, output_thread = launch_streamed_process(
            ["npm", "start"],
            cwd=frontend_dir,
            env=env,
            log_path=frontend_log,
            prefix="frontend",
            logger=logger,
            preexec_fn=os.setsid,
            truncate_log=False,
        )

        # Give it time to start
        logger.info("Waiting for frontend to start...")
        for i in range(30):  # Wait up to 30 seconds
            time.sleep(1)
            if proc.poll() is not None:
                logger.error(f"Frontend failed to start, check log: {frontend_log}")
                _shutdown_process(proc, output_thread, logger)
                return False, None

            # Check if it's responding
            try:
                import requests
                response = requests.get(f"http://localhost:{port}", timeout=2)
                if response.status_code == 200:
                    logger.info(f"Frontend started successfully on port {port}")
                    process_manager.add_process(proc, str(frontend_log), output_thread)
                    return True, proc
            except ImportError:
                # requests not available, assume it's working after reasonable time
                if i > 15:  # 15 seconds
                    logger.info(f"Frontend started on port {port} (health check skipped)")
                    process_manager.add_process(proc, str(frontend_log), output_thread)
                    return True, proc
            except Exception:
                continue  # Keep waiting

        logger.error("Frontend didn't respond in time")
        _shutdown_process(proc, output_thread, logger)
        return False, None

    except Exception as e:
        logger.error(f"Failed to start frontend: {e}")
        _shutdown_process(proc, output_thread, logger)
        return False, None


def start_alternative_frontend(port: int, force_kill: bool, logger: logging.Logger,
                              process_manager: ProcessManager) -> Tuple[bool, Optional[subprocess.Popen]]:
    """Start the alternative static frontend using Python's built-in HTTP server"""
    logger.info(f"=== STARTING ALTERNATIVE STATIC FRONTEND ===" )
    logger.info(f"Requested port: {port}")
    logger.info(f"Force kill enabled: {force_kill}")

    # Check if port is free
    logger.debug(f"Checking if port {port} is available...")
    if not find_free_port(port, 1):
        logger.warning(f"Port {port} is NOT available")
        if force_kill:
            logger.info(f"Attempting to kill process on port {port}...")
            if not kill_process_on_port(port, logger):
                # Try alternative port
                alt_port = find_free_port(port + 1)
                if alt_port:
                    logger.warning(f"Kill failed, using alternative port {alt_port}")
                    port = alt_port
                else:
                    logger.error(f"Cannot free port {port} and no alternatives available")
                    return False, None
        else:
            alt_port = find_free_port(port + 1)
            if alt_port:
                logger.warning(f"Port {port} occupied, using {alt_port}")
                port = alt_port
            else:
                logger.error(f"Port {port} occupied, use --force-kill or choose different port")
                return False, None
    else:
        logger.info(f"Port {port} is available for static frontend")

    project_root = Path(__file__).parent
    frontend_public_dir = project_root / "frontend" / "public"
    log_dir = project_root / "logs"
    log_dir.mkdir(exist_ok=True)

    # Verify static frontend files exist
    index_file = frontend_public_dir / "index.html"
    main_js_file = frontend_public_dir / "main.js"

    if not index_file.exists():
        logger.error(f"Static frontend index.html not found: {index_file}")
        return False, None

    if not main_js_file.exists():
        logger.warning(f"Static frontend main.js not found: {main_js_file}")

    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    frontend_log = log_dir / f"frontend_alternative_{timestamp}.log"

    logger.info(f"=== LAUNCHING STATIC FRONTEND SERVER ===")
    logger.debug(f"Serving from directory: {frontend_public_dir}")
    logger.debug(f"Frontend log file: {frontend_log}")

    # Start Python HTTP server
    proc: Optional[subprocess.Popen] = None
    output_thread: Optional[threading.Thread] = None
    try:
        cmd = [
            sys.executable,  # Use same Python interpreter
            "-m", "http.server",
            str(port)
        ]
        logger.info(f"Static frontend command: {' '.join(cmd)}")

        proc, output_thread = launch_streamed_process(
            cmd,
            cwd=frontend_public_dir,
            env=None,
            log_path=frontend_log,
            prefix="static",
            logger=logger,
            preexec_fn=os.setsid,
        )

        logger.info(f"Static frontend process started with PID: {proc.pid}")

        # Give it a moment to start (Python HTTP server starts very quickly)
        logger.debug("Waiting 1 second for static frontend to initialize...")
        time.sleep(1)

        poll_result = proc.poll()
        logger.debug(f"Process poll result after 1s: {poll_result}")
        if poll_result is not None:
            logger.error(f"Static frontend process exited early with code {poll_result}")
            logger.error(f"Check frontend log for details: {frontend_log}")
            try:
                with open(frontend_log, 'r') as f:
                    log_content = f.read()
                    logger.error(f"Static frontend log content:\n{log_content}")
            except Exception as log_read_error:
                logger.error(f"Could not read frontend log: {log_read_error}")
            _shutdown_process(proc, output_thread, logger)
            return False, None

        # Verify it's actually serving
        logger.info(f"=== VERIFYING STATIC FRONTEND HEALTH ===")
        try:
            import requests
            frontend_url = f"http://localhost:{port}/"
            logger.debug(f"Frontend health check URL: {frontend_url}")
            logger.debug("Making frontend health check request...")

            response = requests.get(frontend_url, timeout=5)
            logger.debug(f"Frontend health check response status: {response.status_code}")
            logger.debug(f"Frontend health check response headers: {dict(response.headers)}")

            if response.status_code == 200:
                logger.info(f"✅ Static frontend health check PASSED on port {port}")
                process_manager.add_process(proc, str(frontend_log), output_thread)
                return True, proc
            else:
                logger.error(f"❌ Static frontend health check FAILED: HTTP {response.status_code}")
                logger.error(f"Response: {response.text[:200]}")
                _shutdown_process(proc, output_thread, logger)
                return False, None
        except ImportError:
            # requests not available, assume it's working
            logger.warning("requests module not available, skipping HTTP health check")
            logger.info(f"Static frontend assumed started on port {port} (health check skipped)")
            process_manager.add_process(proc, str(frontend_log), output_thread)
            return True, proc
        except Exception as e:
            logger.error(f"❌ Static frontend health check EXCEPTION: {type(e).__name__}: {e}")
            logger.debug(f"Health check exception details:", exc_info=True)
            _shutdown_process(proc, output_thread, logger)
            return False, None

    except Exception as e:
        logger.error(f"❌ Failed to start static frontend process: {type(e).__name__}: {e}")
        logger.debug(f"Static frontend startup exception details:", exc_info=True)
        _shutdown_process(proc, output_thread, logger)
        return False, None


def main():
    """Main entry point - keep it simple"""
    parser = argparse.ArgumentParser(
        description="Start English Stories backend and frontend services",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  %(prog)s                          # Start both services on default ports (React)
  %(prog)s --static                 # Start with static HTML frontend
  %(prog)s --use-alternative-frontend # Start with static HTML frontend (long form)
  %(prog)s --backend-only           # Start only backend
  %(prog)s --frontend-only          # Start only frontend (React)
  %(prog)s --frontend-only --static # Start only static frontend
  %(prog)s --backend-port 5001      # Use custom backend port
  %(prog)s --force-kill             # Kill processes on occupied ports
  %(prog)s --wait                   # Keep running until Ctrl+C
        """
    )

    parser.add_argument('--backend-port', type=int, default=5000,
                       help='Backend port (default: 5000)')
    parser.add_argument('--frontend-port', type=int, default=3000,
                       help='Frontend port (default: 3000)')
    parser.add_argument('--backend-host', type=str, default=None,
                       help='Backend host to bind to (overrides config, default: from config)')
    parser.add_argument('--frontend-host', type=str, default=None,
                       help='Frontend host to bind to (overrides config, default: from config)')
    parser.add_argument('--public', action='store_true',
                       help='Bind to 0.0.0.0 for public access (overrides config)')
    parser.add_argument('--backend-only', action='store_true',
                       help='Start only the backend')
    parser.add_argument('--frontend-only', action='store_true',
                       help='Start only the frontend')
    parser.add_argument('--force-kill', action='store_true',
                       help='Kill processes on occupied ports')
    parser.add_argument('--wait', action='store_true',
                       help='Keep running until interrupted')
    parser.add_argument('--log-dir', type=Path, default=Path('./logs'),
                       help='Log directory (default: ./logs)')
    parser.add_argument('--use-alternative-frontend', '--static',
                       action='store_true', dest='use_alternative',
                       help='Use the static HTML frontend instead of React app')

    args = parser.parse_args()

    # Setup logging
    logger = setup_logging(args.log_dir)
    process_manager = ProcessManager()

    logger.info("English Stories Runner starting...")

    # Check dependencies
    if not check_dependencies(logger):
        sys.exit(1)

    # Start services
    backend_proc = None
    frontend_proc = None

    if not args.frontend_only:
        success, backend_proc = start_backend(
            args.backend_port, args.force_kill, logger, process_manager, args
        )
        if not success:
            logger.error("Failed to start backend")
            sys.exit(1)

    if not args.backend_only:
        if args.use_alternative:
            logger.info("Using alternative static frontend")
            success, frontend_proc = start_alternative_frontend(
                args.frontend_port, args.force_kill, logger, process_manager
            )
        else:
            logger.info("Using React frontend")
            success, frontend_proc = start_frontend(
                args.frontend_port, args.force_kill, logger, process_manager
            )

        if not success:
            logger.error("Failed to start frontend")
            if backend_proc:
                process_manager.cleanup()
            sys.exit(1)

    # Print status
    print("\n" + "="*60)
    print("English Stories is now running!")
    if backend_proc:
        print(f"Backend:  http://localhost:{args.backend_port}")
        print(f"API:      http://localhost:{args.backend_port}/api/health")
    if frontend_proc:
        frontend_type = "Static HTML" if args.use_alternative else "React App"
        print(f"Frontend: http://localhost:{args.frontend_port} ({frontend_type})")
    print(f"Logs:     {args.log_dir}")
    print("="*60)
    print("Press Ctrl+C to stop all services")

    # Wait or exit
    if args.wait:
        try:
            while True:
                time.sleep(1)
                # Check if processes are still alive
                if backend_proc and backend_proc.poll() is not None:
                    logger.error("Backend process died")
                    break
                if frontend_proc and frontend_proc.poll() is not None:
                    logger.error("Frontend process died")
                    break
        except KeyboardInterrupt:
            logger.info("Received interrupt signal")
    else:
        logger.info("Services started, run with --wait to keep monitoring")


if __name__ == "__main__":
    main()
