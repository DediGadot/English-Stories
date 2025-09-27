#!/bin/bash

# Test Runner Script for English Stories Application
#
# Runs comprehensive test suite locally with proper environment setup.
# Use this script to validate changes before committing.
#
# Usage:
#   ./test-runner.sh [OPTIONS]
#
# Options:
#   --unit              Run only unit tests (fast)
#   --integration       Run integration tests
#   --performance       Run performance tests
#   --chaos             Run chaos engineering tests
#   --coverage          Generate coverage reports
#   --fix               Automatically fix linting issues
#   --watch             Run tests in watch mode
#   --parallel          Run frontend and backend tests in parallel
#   --help              Show this help message
#
# Examples:
#   ./test-runner.sh                    # Run all tests
#   ./test-runner.sh --unit --coverage  # Fast test with coverage
#   ./test-runner.sh --integration      # Integration tests only
#   ./test-runner.sh --performance      # Performance validation

set -e  # Exit on any error

# Configuration
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$SCRIPT_DIR"
BACKEND_DIR="$PROJECT_ROOT/backend"
FRONTEND_DIR="$PROJECT_ROOT/frontend"
VENV_DIR="$PROJECT_ROOT/venv"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Default options
RUN_UNIT=false
RUN_INTEGRATION=false
RUN_PERFORMANCE=false
RUN_CHAOS=false
GENERATE_COVERAGE=false
FIX_LINT=false
WATCH_MODE=false
PARALLEL_MODE=false
SHOW_HELP=false

# Parse command line arguments
while [[ $# -gt 0 ]]; do
  case $1 in
    --unit)
      RUN_UNIT=true
      shift
      ;;
    --integration)
      RUN_INTEGRATION=true
      shift
      ;;
    --performance)
      RUN_PERFORMANCE=true
      shift
      ;;
    --chaos)
      RUN_CHAOS=true
      shift
      ;;
    --coverage)
      GENERATE_COVERAGE=true
      shift
      ;;
    --fix)
      FIX_LINT=true
      shift
      ;;
    --watch)
      WATCH_MODE=true
      shift
      ;;
    --parallel)
      PARALLEL_MODE=true
      shift
      ;;
    --help)
      SHOW_HELP=true
      shift
      ;;
    *)
      echo "Unknown option: $1"
      exit 1
      ;;
  esac
done

# Show help
if [[ "$SHOW_HELP" == true ]]; then
  echo -e "${BLUE}English Stories Test Runner${NC}"
  echo ""
  echo "Usage: $0 [OPTIONS]"
  echo ""
  echo "Options:"
  echo "  --unit              Run only unit tests (fast)"
  echo "  --integration       Run integration tests"
  echo "  --performance       Run performance tests"
  echo "  --chaos             Run chaos engineering tests"
  echo "  --coverage          Generate coverage reports"
  echo "  --fix               Automatically fix linting issues"
  echo "  --watch             Run tests in watch mode"
  echo "  --parallel          Run frontend and backend tests in parallel"
  echo "  --help              Show this help message"
  echo ""
  echo "Examples:"
  echo "  $0                           # Run all tests"
  echo "  $0 --unit --coverage         # Fast test with coverage"
  echo "  $0 --integration             # Integration tests only"
  echo "  $0 --performance             # Performance validation"
  exit 0
fi

# If no specific test type selected, run all
if [[ "$RUN_UNIT" == false && "$RUN_INTEGRATION" == false && "$RUN_PERFORMANCE" == false && "$RUN_CHAOS" == false ]]; then
  RUN_UNIT=true
  RUN_INTEGRATION=true
fi

# Utility functions
log_info() {
  echo -e "${BLUE}[INFO]${NC} $1"
}

log_success() {
  echo -e "${GREEN}[SUCCESS]${NC} $1"
}

log_warning() {
  echo -e "${YELLOW}[WARNING]${NC} $1"
}

log_error() {
  echo -e "${RED}[ERROR]${NC} $1"
}

# Check prerequisites
check_prerequisites() {
  log_info "Checking prerequisites..."

  # Check Python
  if ! command -v python3 &> /dev/null; then
    log_error "Python 3 is required but not installed"
    exit 1
  fi

  # Check Node.js
  if ! command -v node &> /dev/null; then
    log_error "Node.js is required but not installed"
    exit 1
  fi

  # Check npm
  if ! command -v npm &> /dev/null; then
    log_error "npm is required but not installed"
    exit 1
  fi

  log_success "Prerequisites check passed"
}

# Setup Python virtual environment
setup_python_env() {
  log_info "Setting up Python environment..."

  if [[ ! -d "$VENV_DIR" ]]; then
    log_info "Creating virtual environment..."
    python3 -m venv "$VENV_DIR"
  fi

  source "$VENV_DIR/bin/activate"

  if [[ ! -f "$PROJECT_ROOT/requirements.txt" ]]; then
    log_error "requirements.txt not found"
    exit 1
  fi

  log_info "Installing Python dependencies..."
  pip install --upgrade pip
  pip install -r "$PROJECT_ROOT/requirements.txt"
  pip install pytest pytest-cov pytest-mock pytest-benchmark pytest-html

  log_success "Python environment ready"
}

# Setup Node.js environment
setup_node_env() {
  log_info "Setting up Node.js environment..."

  cd "$FRONTEND_DIR"

  if [[ ! -f "package.json" ]]; then
    log_error "package.json not found in frontend directory"
    exit 1
  fi

  log_info "Installing Node.js dependencies..."
  npm ci

  log_success "Node.js environment ready"
  cd "$PROJECT_ROOT"
}

# Run backend linting
run_backend_lint() {
  log_info "Running backend linting..."

  cd "$PROJECT_ROOT"
  source "$VENV_DIR/bin/activate"

  # Install linting tools if not present
  pip install black flake8 isort mypy

  if [[ "$FIX_LINT" == true ]]; then
    log_info "Fixing backend linting issues..."
    black backend/
    isort backend/
  fi

  # Check linting
  black --check backend/ || {
    log_error "Backend code formatting issues found. Run with --fix to auto-fix."
    return 1
  }

  flake8 backend/ || {
    log_error "Backend linting issues found"
    return 1
  }

  log_success "Backend linting passed"
}

# Run frontend linting
run_frontend_lint() {
  log_info "Running frontend linting..."

  cd "$FRONTEND_DIR"

  if [[ "$FIX_LINT" == true ]]; then
    log_info "Fixing frontend linting issues..."
    npm run lint:fix || true
  fi

  npm run lint || {
    log_error "Frontend linting issues found. Run with --fix to auto-fix."
    return 1
  }

  log_success "Frontend linting passed"
  cd "$PROJECT_ROOT"
}

# Run backend unit tests
run_backend_unit_tests() {
  log_info "Running backend unit tests..."

  cd "$PROJECT_ROOT"
  source "$VENV_DIR/bin/activate"

  local coverage_args=""
  if [[ "$GENERATE_COVERAGE" == true ]]; then
    coverage_args="--cov=backend --cov-report=html:htmlcov --cov-report=term-missing"
  fi

  local watch_args=""
  if [[ "$WATCH_MODE" == true ]]; then
    watch_args="--watch=backend"
  fi

  pytest backend/tests/test_api/ \
         backend/tests/test_services/ \
         backend/tests/test_models/ \
         -v \
         $coverage_args \
         $watch_args \
         -m "not slow and not performance and not chaos" || {
    log_error "Backend unit tests failed"
    return 1
  }

  log_success "Backend unit tests passed"
}

# Run frontend unit tests
run_frontend_unit_tests() {
  log_info "Running frontend unit tests..."

  cd "$FRONTEND_DIR"

  local coverage_args=""
  if [[ "$GENERATE_COVERAGE" == true ]]; then
    coverage_args="--coverage"
  fi

  local watch_args="--watchAll=false"
  if [[ "$WATCH_MODE" == true ]]; then
    watch_args="--watch"
  fi

  npm run test:unit -- $coverage_args $watch_args || {
    log_error "Frontend unit tests failed"
    return 1
  }

  log_success "Frontend unit tests passed"
  cd "$PROJECT_ROOT"
}

# Run integration tests
run_integration_tests() {
  log_info "Running integration tests..."

  cd "$PROJECT_ROOT"
  source "$VENV_DIR/bin/activate"

  # Backend integration tests
  log_info "Running backend integration tests..."
  pytest backend/tests/test_integration/ -v -m "integration" || {
    log_error "Backend integration tests failed"
    return 1
  }

  # Frontend integration tests
  cd "$FRONTEND_DIR"
  log_info "Running frontend integration tests..."
  npm run test:integration -- --watchAll=false || {
    log_error "Frontend integration tests failed"
    return 1
  }

  log_success "Integration tests passed"
  cd "$PROJECT_ROOT"
}

# Run performance tests
run_performance_tests() {
  log_info "Running performance tests..."

  cd "$PROJECT_ROOT"
  source "$VENV_DIR/bin/activate"

  log_info "Running backend performance tests..."
  pytest backend/tests/test_performance/ \
         -v \
         --benchmark-only \
         --benchmark-json=performance-results.json \
         -m "performance" || {
    log_warning "Some performance tests failed or didn't meet benchmarks"
  }

  cd "$FRONTEND_DIR"
  log_info "Running frontend performance tests..."
  npm run test:performance -- --watchAll=false || {
    log_warning "Some frontend performance tests failed"
  }

  log_success "Performance tests completed"
  cd "$PROJECT_ROOT"
}

# Run chaos engineering tests
run_chaos_tests() {
  log_info "Running chaos engineering tests..."

  cd "$PROJECT_ROOT"
  source "$VENV_DIR/bin/activate"

  log_warning "Chaos tests may cause temporary system instability"
  sleep 2

  pytest backend/tests/test_performance/test_load_performance.py::TestChaosEngineering \
         -v \
         -m "chaos" \
         --tb=short || {
    log_warning "Some chaos tests revealed system weaknesses"
  }

  log_success "Chaos engineering tests completed"
}

# Generate test reports
generate_reports() {
  if [[ "$GENERATE_COVERAGE" == true ]]; then
    log_info "Generating test reports..."

    # Backend coverage report
    if [[ -d "htmlcov" ]]; then
      log_info "Backend coverage report: file://$PROJECT_ROOT/htmlcov/index.html"
    fi

    # Frontend coverage report
    if [[ -d "$FRONTEND_DIR/coverage" ]]; then
      log_info "Frontend coverage report: file://$FRONTEND_DIR/coverage/lcov-report/index.html"
    fi

    log_success "Test reports generated"
  fi
}

# Run tests in parallel
run_parallel_tests() {
  log_info "Running tests in parallel mode..."

  # Start backend tests in background
  (
    log_info "Starting backend tests..."
    run_backend_lint && run_backend_unit_tests
    echo $? > /tmp/backend_exit_code
  ) &
  backend_pid=$!

  # Start frontend tests in background
  (
    log_info "Starting frontend tests..."
    run_frontend_lint && run_frontend_unit_tests
    echo $? > /tmp/frontend_exit_code
  ) &
  frontend_pid=$!

  # Wait for both to complete
  wait $backend_pid
  wait $frontend_pid

  # Check exit codes
  backend_exit=$(cat /tmp/backend_exit_code 2>/dev/null || echo 1)
  frontend_exit=$(cat /tmp/frontend_exit_code 2>/dev/null || echo 1)

  rm -f /tmp/backend_exit_code /tmp/frontend_exit_code

  if [[ $backend_exit -ne 0 ]]; then
    log_error "Backend tests failed"
    return 1
  fi

  if [[ $frontend_exit -ne 0 ]]; then
    log_error "Frontend tests failed"
    return 1
  fi

  log_success "Parallel tests completed successfully"
}

# Main execution
main() {
  log_info "Starting English Stories test runner..."

  check_prerequisites
  setup_python_env
  setup_node_env

  if [[ "$PARALLEL_MODE" == true && "$RUN_UNIT" == true ]]; then
    run_parallel_tests
  else
    # Run tests sequentially
    if [[ "$RUN_UNIT" == true ]]; then
      run_backend_lint
      run_frontend_lint
      run_backend_unit_tests
      run_frontend_unit_tests
    fi
  fi

  if [[ "$RUN_INTEGRATION" == true ]]; then
    run_integration_tests
  fi

  if [[ "$RUN_PERFORMANCE" == true ]]; then
    run_performance_tests
  fi

  if [[ "$RUN_CHAOS" == true ]]; then
    run_chaos_tests
  fi

  generate_reports

  log_success "All requested tests completed successfully!"
  log_info "Ready to commit and deploy 🚀"
}

# Execute main function
main "$@"