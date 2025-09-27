# English Stories Web Application

## Overview
A web application where users input a topic and age to generate appropriate English stories, with Hebrew word translation functionality powered by OpenAI GPT-3.5.

## Architecture
Modular design following Unix philosophy - each component does one thing well:
- **Frontend**: React SPA for story display and interaction
- **Backend**: Python Flask API server
- **Storage**: SQLite for story persistence
- **AI Service**: OpenAI GPT-3.5 integration

## Directory Structure
```
english-stories/
├── frontend/                # React application
│   ├── src/
│   │   ├── components/     # Reusable UI components
│   │   ├── services/       # API communication
│   │   └── utils/          # Helper functions
│   └── package.json
├── backend/                 # Python Flask API
│   ├── api/                # API endpoints
│   ├── services/           # Business logic
│   ├── models/             # Data models
│   └── config.py           # Configuration
├── database/               # SQLite database
├── config/                 # Configuration files
│   └── settings.yaml       # App settings
├── venv/                   # Python virtual environment
└── requirements.txt        # Python dependencies
```

## Features

### Story Generation
- User inputs topic and age
- System generates age-appropriate story length:
  - Ages 3-5: 50-100 words (simple sentences)
  - Ages 6-8: 100-200 words (basic plot)
  - Ages 9-12: 200-300 words (more complex)
  - Ages 13+: 300-500 words (full narrative)

### Hebrew Translation
- User highlights any word in the story
- Click "Translate" button to get Hebrew translation
- Single word translation only

### Story Persistence
- All generated stories are saved to SQLite database
- Users can browse previously generated stories

## Technical Stack

### Frontend
- **Framework**: React 18
- **HTTP Client**: Axios
- **Styling**: CSS Modules
- **Build Tool**: Vite

### Backend
- **Framework**: Flask 3.0
- **ORM**: SQLAlchemy
- **AI Integration**: OpenAI Python SDK
- **Database**: SQLite 3

### Development
- **Frontend Dev Server**: Vite
- **Backend Dev Server**: Flask development server
- **Environment**: Python virtual environment (venv/)

## Database Schema

```sql
-- Stories table
CREATE TABLE stories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    topic TEXT NOT NULL,
    age INTEGER NOT NULL,
    content TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Translations cache table
CREATE TABLE translations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    story_id INTEGER,
    word TEXT NOT NULL,
    translation TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (story_id) REFERENCES stories (id)
);
```

## API Endpoints

### Story Management
- `POST /api/stories` - Generate new story
  - Request: `{"topic": "adventure", "age": 8}`
  - Response: `{"id": 1, "topic": "adventure", "age": 8, "content": "..."}`

- `GET /api/stories/{id}` - Retrieve specific story
  - Response: `{"id": 1, "topic": "adventure", "age": 8, "content": "..."}`

- `GET /api/stories` - List all stories
  - Response: `[{"id": 1, "topic": "adventure", "age": 8, "content": "..."}]`

### Translation
- `POST /api/translate` - Translate word to Hebrew
  - Request: `{"word": "adventure", "story_id": 1}`
  - Response: `{"word": "adventure", "translation": "הרפתקה"}`

## Frontend Components

### Core Components
- `StoryGenerator` - Form for topic and age input
- `StoryDisplay` - Renders story with selectable words
- `TranslationPopup` - Shows Hebrew translation overlay
- `StoryList` - Browse previously generated stories

### Component Hierarchy
```
App
├── StoryGenerator
├── StoryDisplay
│   └── TranslationPopup
└── StoryList
```

## Configuration

### Settings File (`config/settings.yaml`)
```yaml
openai:
  api_key: "${OPENAI_API_KEY}"
  model: "gpt-3.5-turbo"

database:
  path: "database/stories.db"

server:
  frontend_port: 3000
  backend_port: 5000

story_generation:
  max_length_by_age:
    3: 100
    6: 200
    9: 300
    13: 500
  temperature: 0.7
```

## Development Setup

### Prerequisites
- Python 3.8+
- Node.js 16+
- OpenAI API key

### Backend Setup
```bash
# Create virtual environment
python -m venv venv
source venv/bin/activate  # Linux/Mac
# or venv\Scripts\activate  # Windows

# Install dependencies
pip install -r requirements.txt

# Set environment variables
export OPENAI_API_KEY="your_api_key_here"

# Run backend server
python -m flask run --port 5000
```

### Frontend Setup
```bash
cd frontend
npm install
npm run dev  # Starts on port 3000
```

## Implementation Stages

### Stage 1: Backend Foundation
1. Set up Python virtual environment and Flask structure
2. Create modular API blueprints for stories and translations
3. Implement OpenAI service wrapper with error handling
4. Set up SQLite database with SQLAlchemy models
5. Build and test REST endpoints

### Stage 2: Frontend Core
1. Initialize React app with clean component structure
2. Create story generation form with validation
3. Build story display with word selection capability
4. Implement translation popup/tooltip functionality
5. Add API service layer for backend communication

### Stage 3: Integration & Polish
1. Connect frontend to backend APIs
2. Implement comprehensive error handling and loading states
3. Add story history and browsing functionality
4. Create configuration system for API keys and settings
5. Set up development server scripts and documentation

## Design Principles

### Unix Philosophy Applied
- **Single Responsibility**: Each component/module does one thing well
- **Composition**: Complex functionality built from simple, reusable parts
- **Clear Interfaces**: Well-defined APIs between components
- **Modularity**: Easy to test, replace, or extend individual parts

### Error Handling Strategy
- Graceful degradation when AI services are unavailable
- Clear user feedback for all error states
- Retry logic for transient API failures
- Comprehensive logging for debugging

### Performance Considerations
- Translation caching to reduce API calls
- Efficient story rendering for long texts
- Lazy loading for story history
- Debounced user inputs

## Security & Privacy
- API keys stored in environment variables only
- No user authentication required (local deployment)
- Story content not shared externally
- Input validation on all user-provided data