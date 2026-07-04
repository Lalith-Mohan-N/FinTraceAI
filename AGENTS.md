# AGENTS.md

## Project Context

This repository contains the FinTraceAgent frontend application. It previously included Base44-specific integrations which have been removed in favor of a lightweight local mock backend for development.

Start with `README.md` or `RUNNING.md` for local setup, environment variables, and development commands.

## Key Files

- `src/`: frontend application source.
- `src/api/base44Client.js`: lightweight API client and compatibility shim used by the frontend.
- `vite.config.js`: Vite config (React plugin).
- `db.json`, `routes.json`: mock backend used by `json-server` for local development.
- `.env.local`: local-only environment values; never commit secrets.

## Working Notes

- Use `npm run dev` to run the frontend.
- Use `uvicorn backend.app.main:app --reload --port 3001` to run the FastAPI backend.
- Use `npm run dev` to run only the frontend.
- Run linting and autofix before committing: `npm run lint` and `npm run lint:fix`.
