# English Stories CLI Runner

## Overview

A robust CLI script that starts the English Stories backend and frontend services with intelligent port management, comprehensive error logging, and process lifecycle management.

## Features

- **Smart Port Discovery**: Automatically finds free ports when requested ports are occupied
- **Force Kill**: Can terminate processes on occupied ports when needed
- **Comprehensive Logging**: All errors and activities logged to timestamped files
- **Process Management**: Clean shutdown handling, no zombie processes
- **Dependency Checking**: Validates environment before starting services
- **Health Verification**: Confirms services are actually responding before reporting success

## Usage

### Basic Commands

```bash
# Start both services on default ports (3000 frontend, 5000 backend)
python3 run.py --wait

# Start only backend
python3 run.py --backend-only --wait

# Start only frontend
python3 run.py --frontend-only --wait

# Use custom ports
python3 run.py --backend-port 5001 --frontend-port 3001 --wait

# Force kill processes on occupied ports
python3 run.py --force-kill --wait

# Run without monitoring (start and exit)
python3 run.py
```

### Advanced Examples

```bash
# Development workflow - backend only with custom port
python3 run.py --backend-only --backend-port 5002 --force-kill --wait

# Production-like setup with specific ports
python3 run.py --backend-port 8000 --frontend-port 80 --force-kill --wait

# Testing setup - let system choose ports
python3 run.py --wait
```

## Command Line Arguments

| Argument | Description | Default |
|----------|-------------|---------|
| `--backend-port` | Backend port number | 5000 |
| `--frontend-port` | Frontend port number | 3000 |
| `--backend-only` | Start only the backend service | false |
| `--frontend-only` | Start only the frontend service | false |
| `--force-kill` | Kill processes on occupied ports | false |
| `--wait` | Keep running until interrupted | false |
| `--log-dir` | Directory for log files | ./logs |

## Port Management

The CLI script implements intelligent port management:

1. **First Choice**: Uses the requested port if available
2. **Auto-Discovery**: If port is occupied, finds the next available port
3. **Force Kill**: With `--force-kill`, terminates the blocking process
4. **Health Check**: Verifies services actually respond on the allocated ports

## Logging

All activities are logged to timestamped files in the `logs/` directory:

- `runner_YYYYMMDD_HHMMSS.log` - CLI script activities
- `backend_YYYYMMDD_HHMMSS.log` - Backend service output
- `frontend_YYYYMMDD_HHMMSS.log` - Frontend service output

## Error Handling

The script handles common failure scenarios:

- **Port conflicts**: Auto-discovery or force-kill resolution
- **Missing dependencies**: Clear error messages with setup instructions
- **Service failures**: Detailed logging with specific error messages
- **Signal handling**: Clean shutdown on Ctrl+C or SIGTERM

## Process Management

- **Clean Shutdown**: All child processes terminated properly
- **Signal Handling**: Responds to SIGINT (Ctrl+C) and SIGTERM
- **No Zombies**: Process groups prevent orphaned processes
- **Health Monitoring**: Detects when services die unexpectedly

## Troubleshooting

### Backend won't start
Check the backend log file for specific errors:
```bash
cat logs/backend_*.log
```

### Frontend won't start
Ensure Node.js dependencies are installed:
```bash
cd frontend && npm install
```

### Port conflicts
Use `--force-kill` to terminate blocking processes:
```bash
python3 run.py --force-kill --wait
```

### Service health checks fail
Verify services are actually listening:
```bash
# Backend
curl http://localhost:5000/api/health

# Frontend
curl http://localhost:3000
```

## Design Philosophy

This CLI script follows Linus Torvalds' engineering principles:

1. **Do one thing well**: Start services reliably
2. **Fail fast**: Clear error messages, no silent failures
3. **Be robust**: Handle edge cases and unexpected conditions
4. **Keep it simple**: No unnecessary complexity or dependencies
5. **Logging is king**: Comprehensive logging for debugging

## Dependencies

- Python 3.6+
- Virtual environment with project dependencies
- Node.js and npm (for frontend)
- `lsof` or `netstat` (for port management)

## Exit Codes

- `0`: Success
- `1`: General error (dependency missing, service failed to start)
- `130`: Interrupted by user (Ctrl+C)