from fastapi import APIRouter, Depends, HTTPException, status
from sqlmodel import Session, select
from typing import List, Optional
from app.core.database import get_session
from app.models.statement import Statement, StatementCreate, StatementUpdate, StatementRead
from app.models.user import User

router = APIRouter(prefix="/statements", tags=["statements"])


@router.get("", response_model=List[StatementRead])
async def list_statements(
    investigation_id: Optional[int] = None,
    skip: int = 0,
    limit: int = 100,
    session: Session = Depends(get_session)
):
    """List statements."""
    query = select(Statement)
    if investigation_id:
        query = query.where(Statement.investigation_id == investigation_id)
        
    statements = session.exec(
        query.offset(skip).limit(limit).order_by(Statement.uploaded_at.desc())
    ).all()
    return statements


@router.get("/{statement_id}", response_model=StatementRead)
async def get_statement(
    statement_id: int,
    session: Session = Depends(get_session)
):
    """Get a specific statement by ID."""
    statement = session.get(Statement, statement_id)
    if not statement:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Statement not found"
        )
    return statement


@router.post("", response_model=StatementRead, status_code=status.HTTP_201_CREATED)
async def create_statement(
    statement: StatementCreate,
    session: Session = Depends(get_session),
    current_user: User = Depends(lambda: None)  # TODO: Add proper auth
):
    """Create a new statement."""
    db_statement = Statement.model_validate(statement)
    session.add(db_statement)
    session.commit()
    session.refresh(db_statement)
    return db_statement


@router.put("/{statement_id}", response_model=StatementRead)
async def update_statement(
    statement_id: int,
    statement_update: StatementUpdate,
    session: Session = Depends(get_session)
):
    """Update a statement."""
    db_statement = session.get(Statement, statement_id)
    if not db_statement:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Statement not found"
        )
    
    statement_data = statement_update.model_dump(exclude_unset=True)
    for key, value in statement_data.items():
        setattr(db_statement, key, value)
    
    session.add(db_statement)
    session.commit()
    session.refresh(db_statement)
    return db_statement


@router.delete("/{statement_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_statement(
    statement_id: int,
    session: Session = Depends(get_session)
):
    """Delete a statement."""
    db_statement = session.get(Statement, statement_id)
    if not db_statement:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Statement not found"
        )
    session.delete(db_statement)
    session.commit()
    return None
