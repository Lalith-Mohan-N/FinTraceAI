from fastapi import APIRouter, Depends, HTTPException, status
from sqlmodel import Session, select
from typing import List, Dict, Any
from app.core.database import get_session
from app.models.query import QueryHistory, QueryCreate, QueryRead
from app.models.transaction import Transaction
from app.models.alert import Alert
from app.models.entity import InvestigationEntity
from app.models.investigation import Investigation
from app.models.user import User
from app.ai.openai_client import OpenAIClient
from app.core.config import settings

router = APIRouter(prefix="/query", tags=["query"])


@router.post("/investigations/{investigation_id}/ask", response_model=QueryRead)
async def ask_question(
    investigation_id: int,
    query: QueryCreate,
    session: Session = Depends(get_session),
    current_user: User = Depends(lambda: None)  # TODO: Add proper auth dependency
):
    """
    Ask a natural language question about an investigation.
    Returns AI-generated answer with citations from actual investigation data.
    """
    # Verify investigation exists
    investigation = session.get(Investigation, investigation_id)
    if not investigation:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Investigation not found"
        )
    
    # Fetch investigation data for context
    transactions = session.exec(
        select(Transaction).where(Transaction.investigation_id == investigation_id)
    ).all()
    
    alerts = session.exec(
        select(Alert).where(Alert.investigation_id == investigation_id)
    ).all()
    
    entities = session.exec(
        select(InvestigationEntity).where(InvestigationEntity.investigation_id == investigation_id)
    ).all()
    
    # Convert to dicts for AI processing
    investigation_data = {
        "investigation": {
            "id": investigation.id,
            "title": investigation.title,
            "case_reference": investigation.case_reference,
            "risk_score": investigation.risk_score,
            "risk_level": investigation.risk_level
        },
        "transactions": [
            {
                "id": t.id,
                "date": t.date,
                "amount": t.amount,
                "direction": t.direction,
                "description": t.description,
                "account_id": t.account_id,
                "risk_score": t.risk_score,
                "is_suspicious": t.is_suspicious
            }
            for t in transactions
        ],
        "alerts": [
            {
                "id": a.id,
                "rule_name": a.rule_name,
                "rule_category": a.rule_category,
                "severity": a.severity,
                "description": a.description,
                "confidence": a.confidence,
                "account_id": a.account_id
            }
            for a in alerts
        ],
        "entities": [
            {
                "id": e.id,
                "canonical_name": e.canonical_name,
                "entity_type": e.entity_type,
                "risk_score": e.risk_score,
                "transaction_count": e.transaction_count,
                "total_amount": e.total_amount
            }
            for e in entities
        ]
    }
    
    # Build context for the query
    context = {
        "type": query.query_type,
        "investigation_id": investigation_id,
        "transaction_count": len(transactions),
        "alert_count": len(alerts),
        "entity_count": len(entities)
    }
    
    # Generate AI response
    try:
        ai_client = OpenAIClient()
        response = ai_client.generate_query_response(
            question=query.question,
            context=context,
            investigation_data=investigation_data
        )
    except ValueError as e:
        # OpenAI not configured
        response = {
            "answer": "AI query system is not configured. Please set OPENAI_API_KEY in environment variables.",
            "citations": [],
            "model_used": None,
            "tokens_used": 0,
            "success": False,
            "error": str(e)
        }
    
    # Save query to history
    query_record = QueryHistory(
        investigation_id=investigation_id,
        user_id=current_user.id if current_user else None,
        question=query.question,
        query_type=query.query_type,
        answer=response.get("answer"),
        citations=response.get("citations"),
        context_used=context,
        model_used=response.get("model_used"),
        tokens_used=response.get("tokens_used")
    )
    
    session.add(query_record)
    session.commit()
    session.refresh(query_record)
    
    return QueryRead(
        id=query_record.id,
        investigation_id=query_record.investigation_id,
        question=query_record.question,
        answer=query_record.answer,
        citations=query_record.citations,
        created_at=query_record.created_at
    )


@router.get("/investigations/{investigation_id}/history", response_model=List[QueryRead])
async def get_query_history(
    investigation_id: int,
    limit: int = 50,
    session: Session = Depends(get_session)
):
    """
    Get query history for an investigation.
    """
    # Verify investigation exists
    investigation = session.get(Investigation, investigation_id)
    if not investigation:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Investigation not found"
        )
    
    queries = session.exec(
        select(QueryHistory)
        .where(QueryHistory.investigation_id == investigation_id)
        .order_by(QueryHistory.created_at.desc())
        .limit(limit)
    ).all()
    
    return [
        QueryRead(
            id=q.id,
            investigation_id=q.investigation_id,
            question=q.question,
            answer=q.answer,
            citations=q.citations,
            created_at=q.created_at
        )
        for q in queries
    ]


@router.post("/queries/{query_id}/feedback")
async def submit_feedback(
    query_id: int,
    helpful: bool,
    feedback: str = None,
    session: Session = Depends(get_session)
):
    """
    Submit feedback on a query response.
    Used to improve AI responses over time.
    """
    query = session.get(QueryHistory, query_id)
    if not query:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Query not found"
        )
    
    query.helpful = helpful
    query.feedback = feedback
    session.commit()
    
    return {"message": "Feedback recorded successfully"}


@router.get("/investigations/{investigation_id}/suggestions")
async def get_query_suggestions(
    investigation_id: int,
    session: Session = Depends(get_session)
):
    """
    Get suggested questions for an investigation.
    Based on investigation data and common query patterns.
    """
    # Verify investigation exists
    investigation = session.get(Investigation, investigation_id)
    if not investigation:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Investigation not found"
        )
    
    # Fetch basic stats
    suspicious_count = session.exec(
        select(Transaction).where(
            Transaction.investigation_id == investigation_id,
            Transaction.is_suspicious == True
        )
    ).count()
    
    alert_count = session.exec(
        select(Alert).where(Alert.investigation_id == investigation_id)
    ).count()
    
    entity_count = session.exec(
        select(InvestigationEntity).where(InvestigationEntity.investigation_id == investigation_id)
    ).count()
    
    # Generate contextual suggestions
    suggestions = []
    
    # General investigation questions
    suggestions.append({
        "question": "What is the overall risk assessment of this investigation?",
        "query_type": "summary"
    })
    
    suggestions.append({
        "question": "Summarize the key findings from this investigation.",
        "query_type": "summary"
    })
    
    # Suspicious transaction questions
    if suspicious_count > 0:
        suggestions.append({
            "question": f"Why are the {suspicious_count} suspicious transactions flagged?",
            "query_type": "explanation"
        })
        suggestions.append({
            "question": "What are the highest risk transactions in this investigation?",
            "query_type": "drill_down"
        })
    
    # Alert questions
    if alert_count > 0:
        suggestions.append({
            "question": f"Explain the {alert_count} alerts generated in this investigation.",
            "query_type": "explanation"
        })
        suggestions.append({
            "question": "What are the most common rule violations detected?",
            "query_type": "drill_down"
        })
    
    # Entity questions
    if entity_count > 0:
        suggestions.append({
            "question": f"Who are the {entity_count} entities identified in this investigation?",
            "query_type": "drill_down"
        })
        suggestions.append({
            "question": "Which entities have the highest risk scores?",
            "query_type": "drill_down"
        })
    
    # Fund flow questions
    suggestions.append({
        "question": "Describe the fund flow patterns in this investigation.",
        "query_type": "explanation"
    })
    
    suggestions.append({
        "question": "Are there any circular fund movements detected?",
        "query_type": "explanation"
    })
    
    return {"suggestions": suggestions}
