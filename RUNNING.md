# Running FinTraceAgent (local dev)

Prerequisites
- Node.js 18+ and npm
- Python 3.10+ (recommended) and pip
- Git

Frontend
1. Install JavaScript dependencies

```bash
npm install
```

2. Start the frontend dev server

```bash
npm run dev
```

Quick frontend checks
- Lint the code:

```bash
npm run lint
```

- Auto-fix lintable issues:

```bash
npm run lint:fix
```

Backend (FastAPI)
1. Install Python dependencies (recommended in a virtualenv):

```bash
python -m pip install -r backend/requirements.txt
```

2. Start the FastAPI backend locally:

```bash
uvicorn backend.app.main:app --reload --port 3001
```

3. Configure the frontend to talk to the backend by creating `.env.local` with:

```bash
VITE_API_BASE_URL=http://localhost:3001
```

Run frontend + backend together (two terminals):

Terminal 1:
```bash
uvicorn backend.app.main:app --reload --port 3001
```

Terminal 2:
```bash
npm run dev
```

Docker compose example

```bash
docker-compose up --build
```

Database migrations (Alembic)
- Generate a migration:

```bash
alembic -c backend/alembic.ini revision --autogenerate -m "init"
```

- Apply migrations:

```bash
alembic -c backend/alembic.ini upgrade head
```

Seeding
- Run seed script to create admin user and sample data:

```bash
python backend/seed.py
```

Testing
- Run backend tests:

```bash
pytest -q backend/tests
```

Notes
- `json-server` and related mock scripts were removed. The FastAPI backend is the primary local backend now.
- If you want I can import existing `db.json` content into the SQL DB and add more seed data.
