# English Stories - Interactive Hebrew Learning App

An interactive web application that generates age-appropriate English stories and provides Hebrew translations for individual words, designed to help users learn Hebrew through engaging storytelling.

## 🌟 Features

- **Age-Appropriate Story Generation**: Creates stories tailored to specific age groups (3-99 years)
- **Interactive Hebrew Translation**: Click any word to get instant Hebrew translations
- **Dynamic Configuration**: Single YAML config file controls all application behavior
- **Robust Architecture**: Dynamic port allocation, comprehensive error handling, and retry logic
- **Responsive Design**: Works seamlessly across desktop and mobile devices
- **Accessibility**: Full ARIA support and keyboard navigation
- **Caching**: Translation caching for improved performance and reduced API costs

## 🏗️ Architecture

```mermaid
graph TB
    subgraph "Frontend (React)"
        A[User Interface]
        B[Story Generator]
        C[Story Display]
        D[Translation Popup]
        E[Config Service]
        F[API Service]
    end

    subgraph "Backend (Flask)"
        G[Flask Application]
        H[Stories API]
        I[Translations API]
        J[Health API]
        K[OpenAI Service]
        L[Database Models]
    end

    subgraph "External Services"
        M[OpenAI GPT API]
        N[SQLite Database]
    end

    subgraph "Configuration"
        O[config.yaml]
    end

    A --> B
    A --> C
    A --> D
    B --> F
    C --> F
    D --> F
    E --> F
    F --> G
    G --> H
    G --> I
    G --> J
    H --> K
    I --> K
    H --> L
    I --> L
    K --> M
    L --> N
    O --> G
    O --> E

    classDef frontend fill:#e1f5fe
    classDef backend fill:#f3e5f5
    classDef external fill:#fff3e0
    classDef config fill:#e8f5e8

    class A,B,C,D,E,F frontend
    class G,H,I,J,K,L backend
    class M,N external
    class O config
```

### Component Overview

#### Frontend (React)
- **Story Generator**: Form for inputting topic and age
- **Story Display**: Renders generated stories with clickable words
- **Translation Popup**: Shows Hebrew translations with pronunciation
- **Config Service**: Discovers backend endpoints dynamically
- **API Service**: Handles all backend communication with retry logic

#### Backend (Flask)
- **Stories API**: Generates and retrieves age-appropriate stories
- **Translations API**: Provides Hebrew translations with caching
- **Health API**: System monitoring and diagnostics
- **OpenAI Service**: Interfaces with GPT API with robust error handling
- **Database Models**: SQLAlchemy models for stories and translations

#### Key Features
- **Dynamic Port Allocation**: Automatically finds available ports
- **Configuration-Driven**: All parameters controlled via `config.yaml`
- **Error Resilience**: Comprehensive retry logic and graceful degradation
- **Performance Optimized**: Translation caching and efficient API usage

## 🚀 Quick Start

### Prerequisites

- **Python 3.9+** with pip
- **Node.js 16+** with npm
- **OpenAI API Key** (required for story generation and translation)

### Installation & Setup

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd english-stories
   ```

2. **Set up Python environment**
   ```bash
   python3 -m venv venv
   source venv/bin/activate  # On Windows: venv\Scripts\activate
   pip install -r requirements.txt
   ```

3. **Install frontend dependencies**
   ```bash
   cd frontend
   npm install
   cd ..
   ```

4. **Configure OpenAI API Key**

   Create a `.env` file in the project root:
   ```bash
   echo "OPENAI_API_KEY=your_openai_api_key_here" > .env
   ```

   Or export it as an environment variable:
   ```bash
   export OPENAI_API_KEY="your_openai_api_key_here"
   ```

### Running the Application

#### Option 1: Development Mode (Recommended)

**Terminal 1 - Backend:**
```bash
source venv/bin/activate
cd backend
python app.py
```
The backend will start on an available port (default: 5000-5999 range).

**Terminal 2 - Frontend:**
```bash
cd frontend
npm start
```
The frontend will start on port 3000 and automatically discover the backend.

#### Option 2: Using the Test Runner

```bash
source venv/bin/activate
./test-runner.sh --parallel
```

This will start both frontend and backend simultaneously.

### Accessing the Application

1. Open your browser to `http://localhost:3000`
2. Enter a story topic (e.g., "space adventure", "friendly animals")
3. Select an appropriate age (3-99 years)
4. Click "Generate Story" to create your story
5. Click any word in the generated story to see its Hebrew translation

## ⚙️ Configuration

The application is controlled by a single configuration file: `config.yaml`

### Key Configuration Sections

```yaml
# Server Configuration
server:
  host: "127.0.0.1"
  port: 0  # Dynamic port allocation
  debug: true

# OpenAI API Settings
openai:
  api_key: "${OPENAI_API_KEY}"
  model: "gpt-4o-mini"
  max_retries: 3
  timeout: 30

# Age-based Story Length
story_generation:
  word_count_ranges:
    "3-5": {min: 50, max: 100}
    "6-8": {min: 100, max: 200}
    "9-12": {min: 200, max: 350}
    "13-17": {min: 350, max: 500}
    "18+": {min: 400, max: 600}

# Translation Settings
translation:
  target_language: "Hebrew"
  cache_ttl: 86400  # 24 hours
  max_word_length: 50
```

### Environment Variable Substitution

The config supports environment variable substitution using `${VARIABLE_NAME}` syntax:

```yaml
openai:
  api_key: "${OPENAI_API_KEY}"
database:
  url: "${DATABASE_URL:-sqlite:///stories.db}"
```

## 🧪 Testing

### Run All Tests
```bash
source venv/bin/activate
./test-runner.sh
```

### Run Specific Test Types
```bash
# Backend unit tests only
./test-runner.sh --unit

# Backend tests with coverage
./test-runner.sh --unit --coverage

# Performance tests
./test-runner.sh --performance

# Fix linting issues
./test-runner.sh --fix
```

### Test Coverage

The test suite includes:
- **Unit Tests**: Component and service testing
- **Integration Tests**: End-to-end API testing
- **Performance Tests**: Load testing and benchmarks
- **Error Handling Tests**: Retry logic and failure scenarios

## 📁 Project Structure

```
english-stories/
├── backend/                 # Flask backend application
│   ├── api/                # API endpoints
│   ├── services/           # Business logic services
│   ├── tests/              # Backend test suite
│   ├── app.py              # Flask application entry point
│   ├── config.py           # Configuration loader
│   └── models.py           # Database models
├── frontend/               # React frontend application
│   ├── public/             # Static assets
│   ├── src/
│   │   ├── components/     # React components
│   │   ├── services/       # Frontend services
│   │   └── tests/          # Frontend test suite
│   └── package.json        # Frontend dependencies
├── config.yaml             # Main configuration file
├── requirements.txt        # Python dependencies
├── test-runner.sh          # Comprehensive test runner
└── README.md               # This file
```

## 🚀 Deployment

### Production Configuration

1. **Set production environment variables:**
   ```bash
   export OPENAI_API_KEY="your_production_api_key"
   export FLASK_ENV="production"
   export NODE_ENV="production"
   ```

2. **Update `config.yaml` for production:**
   ```yaml
   server:
     debug: false
     host: "0.0.0.0"

   database:
     url: "postgresql://user:pass@host:port/dbname"  # Use PostgreSQL in production
   ```

3. **Build frontend for production:**
   ```bash
   cd frontend
   npm run build
   ```

4. **Run with production server:**
   ```bash
   source venv/bin/activate
   gunicorn --bind 0.0.0.0:8000 backend.app:app
   ```

### Docker Deployment (Optional)

A `Dockerfile` can be created for containerized deployment:

```dockerfile
# Example Dockerfile structure
FROM python:3.11-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install -r requirements.txt
COPY . .
EXPOSE 8000
CMD ["gunicorn", "--bind", "0.0.0.0:8000", "backend.app:app"]
```

## 🔧 Development

### Code Quality

The project includes comprehensive linting and formatting:

```bash
# Python code formatting
source venv/bin/activate
python -m black backend/
python -m isort backend/
python -m flake8 backend/

# Frontend linting
cd frontend
npm run lint
npm run format
```

### Adding New Features

1. **Backend Changes:**
   - Add API endpoints in `backend/api/`
   - Implement business logic in `backend/services/`
   - Update database models in `backend/models.py`
   - Add configuration parameters to `config.yaml`

2. **Frontend Changes:**
   - Create components in `frontend/src/components/`
   - Add services in `frontend/src/services/`
   - Update styling with CSS modules

3. **Testing:**
   - Add backend tests in `backend/tests/`
   - Add frontend tests in `frontend/src/tests/`
   - Run test suite: `./test-runner.sh`

## 🐛 Troubleshooting

### Common Issues

1. **OpenAI API Key Not Working:**
   ```bash
   # Verify your API key is set
   echo $OPENAI_API_KEY

   # Test API key with curl
   curl -H "Authorization: Bearer $OPENAI_API_KEY" \
        https://api.openai.com/v1/models
   ```

2. **Port Already in Use:**
   ```bash
   # Check what's using the port
   lsof -i :5000

   # Kill the process or use dynamic port allocation
   # The app automatically finds available ports
   ```

3. **Frontend Can't Connect to Backend:**
   ```bash
   # Check backend is running
   curl http://localhost:5000/api/health

   # Check frontend configuration
   # The app automatically discovers backend endpoints
   ```

4. **Database Issues:**
   ```bash
   # Reset database
   rm -f backend/stories.db

   # Restart backend to recreate tables
   cd backend && python app.py
   ```

### Performance Optimization

- **Translation Caching**: Translations are cached for 24 hours by default
- **Story Length**: Adjust word count ranges in `config.yaml` for faster generation
- **API Rate Limits**: Configure `requests_per_minute` in OpenAI settings
- **Database**: Use PostgreSQL for production instead of SQLite

## 📄 License

This project is licensed under the MIT License - see the LICENSE file for details.

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📞 Support

For issues and questions:
- Create an issue on GitHub
- Check the troubleshooting section above
- Review the configuration documentation

---

**Built with ❤️ for Hebrew language learning through interactive storytelling.**