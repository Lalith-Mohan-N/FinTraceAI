from fastapi import APIRouter
from app.api.v1.endpoints import query, investigations, transactions, alerts, statements, entities, upload

api_router = APIRouter(prefix="/api/v1")

api_router.include_router(query.router)
api_router.include_router(investigations.router)
api_router.include_router(transactions.router)
api_router.include_router(alerts.router)
api_router.include_router(statements.router)
api_router.include_router(entities.router)
api_router.include_router(upload.router)
