# FinTraceAI - Financial Investigation Platform

FinTraceAI is an AI-powered Financial Investigation Platform designed for government cybersecurity, fraud detection, and forensic analysis. It automates the analysis of financial data from multiple banking institutions, detects suspicious activities, traces fund flows, and generates investigation-ready reports.

## 🚀 New Features

### Backend Enhancements
- **Real PostgreSQL Database** - Production-ready database with proper schema
- **Neo4j Graph Database** - Advanced relationship analysis and fund flow visualization
- **Redis Caching** - Improved performance with caching layer
- **Clean Architecture** - Modular, maintainable codebase following SOLID principles
- **Rule Engine** - Configurable suspicious activity detection rules
- **Risk Scoring Engine** - Dynamic risk assessment at transaction, account, and investigation levels
- **Entity Resolution Engine** - Automatic entity identification and relationship discovery
- **Graph Intelligence Engine** - Circular flow detection and centrality metrics
- **Pattern Learning System** - Cross-case learning to improve detection accuracy
- **OpenAI Integration** - AI-powered query system for natural language investigation questions

### Frontend Enhancements
- **AI Query Tab** - Interactive chat interface for asking questions about investigations
- **Real API Client** - Replaced mock client with production-ready API integration
- **Evidence Citations** - AI responses include specific transaction/alert references
- **Query History** - Track and review previous questions and answers
- **Smart Suggestions** - Context-aware question suggestions based on investigation data

## 📋 Prerequisites

- Docker and Docker Compose
- Node.js 18+
- Python 3.11+
- OpenAI API Key (for AI Query System)

## 🔧 Setup

### 1. Environment Configuration

Copy the example environment file:
```bash
cp env.example .env
```

Edit `.env` and add your OpenAI API Key:
```
OPENAI_API_KEY=your_openai_api_key_here
```

### 2. Start Services with Docker

Start all services (PostgreSQL, Neo4j, Redis, Backend, Frontend):
```bash
docker-compose up
```

Or start in detached mode:
```bash
docker-compose up -d
```

### 3. Install Frontend Dependencies

```bash
npm install
```

### 4. Run Development

The Docker Compose setup will automatically start:
- **Frontend**: http://localhost:5173
- **Backend API**: http://localhost:3001
- **PostgreSQL**: localhost:5432
- **Neo4j**: http://localhost:7474 (UI), bolt://localhost:7687
- **Redis**: localhost:6379

## 🎯 Quick Start

1. Access the application at http://localhost:5173
2. Create a new investigation
3. Upload bank statements (PDF, CSV, Excel)
4. View automatically generated alerts and risk analysis
5. Use the **AI Query** tab to ask questions about the investigation
6. Explore fund flow graphs and entity relationships

## 📁 Project Structure

```
FinTraceAgent/
├── backend/                 # FastAPI backend
│   ├── app/
│   │   ├── core/            # Configuration, database connections
│   │   ├── models/          # SQLModel database models
│   │   ├── engines/         # Investigation engines (Rule, Risk, Graph, etc.)
│   │   ├── ai/              # OpenAI integration
│   │   ├── graph/           # Neo4j graph operations
│   │   ├── api/v1/          # API endpoints
│   │   └── main.py          # FastAPI application
│   └── requirements.txt
├── src/                     # React frontend
│   ├── api/                # API clients
│   ├── components/         # UI components
│   ├── pages/              # Page components
│   └── App.jsx
├── docker-compose.yml      # Docker services configuration
└── env.example            # Environment variables template
```

## 🔑 Key Features

### Investigation Engines
- **Rule Engine**: Detects large amounts, round numbers, high-frequency transfers, rapid in-out movement, dormant account activity, and circular flows
- **Risk Scoring**: Calculates risk scores at transaction, account, entity, and investigation levels
- **Entity Resolution**: Identifies and links individuals, organizations, accounts, UPI IDs, phone numbers, and emails
- **Graph Intelligence**: Builds relationship graphs, detects circular flows, calculates centrality metrics

### AI Query System
- Natural language questions about investigations
- Evidence-based responses with citations
- Query history and feedback system
- Context-aware suggestions

### Pattern Learning
- Learns from previous investigations
- Improves detection accuracy over time
- Stores effective patterns for reuse

## 🛠 Development Commands

### Frontend
```bash
npm run dev          # Start frontend dev server
npm run lint         # Run ESLint
npm run lint:fix     # Fix ESLint issues
```

### Backend
```bash
# Inside backend directory
pip install -r requirements.txt
uvicorn app.main:app --reload --port 3001
```

### Docker
```bash
docker-compose up          # Start all services
docker-compose down        # Stop all services
docker-compose logs -f     # View logs
```

## 📊 Database Schema

### PostgreSQL Tables
- `users` - User accounts and authentication
- `investigations` - Investigation cases
- `statements` - Uploaded bank statements
- `transactions` - Normalized transaction data
- `alerts` - Suspicious activity alerts
- `investigation_entities` - Resolved entities
- `query_history` - AI query history
- `analysis_patterns` - Learned patterns

### Neo4j Graph
- Account nodes
- Entity nodes
- Transaction nodes
- Investigation nodes
- Relationships: OWNS, PERFORMED, TRANSFERRED_TO, CONNECTED_TO

## 🔒 Security

- JWT authentication
- Role-based access control (RBAC)
- Encrypted credentials
- SQL injection prevention
- XSS protection
- CORS configuration

## 📝 Important Notes

- **NO FAKE DATA**: All outputs are generated from actual uploaded evidence
- **Explainable AI**: Every AI response cites specific evidence
- **Cross-Case Learning**: System improves from previous investigations without data leakage
- **Production-Ready Architecture**: Clean Architecture with modular design

## 🤝 Contributing

This project follows enterprise software development practices. All code should:
- Follow Clean Architecture principles
- Include proper error handling
- Have comprehensive documentation
- Be thoroughly tested

## 📄 License

This project is developed for the Government Cybersecurity Hackathon.
