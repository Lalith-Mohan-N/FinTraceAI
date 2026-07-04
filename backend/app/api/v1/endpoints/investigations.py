from fastapi import APIRouter, Depends, HTTPException, status
from sqlmodel import Session, select
from typing import List
from app.core.database import get_session
from app.models.investigation import Investigation, InvestigationCreate, InvestigationUpdate, InvestigationRead
from app.models.user import User

router = APIRouter(prefix="/investigations", tags=["investigations"])


@router.get("", response_model=List[InvestigationRead])
async def list_investigations(
    skip: int = 0,
    limit: int = 100,
    session: Session = Depends(get_session),
    current_user: User = Depends(lambda: None)  # TODO: Add proper auth
):
    """List all investigations."""
    investigations = session.exec(
        select(Investigation)
        .offset(skip)
        .limit(limit)
        .order_by(Investigation.created_at.desc())
    ).all()
    return investigations


@router.get("/{investigation_id}", response_model=InvestigationRead)
async def get_investigation(
    investigation_id: int,
    session: Session = Depends(get_session)
):
    """Get a specific investigation by ID."""
    investigation = session.get(Investigation, investigation_id)
    if not investigation:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Investigation not found"
        )
    return investigation


@router.post("", response_model=InvestigationRead, status_code=status.HTTP_201_CREATED)
async def create_investigation(
    investigation: InvestigationCreate,
    session: Session = Depends(get_session),
    current_user: User = Depends(lambda: None)  # TODO: Add proper auth
):
    """Create a new investigation."""
    db_investigation = Investigation.model_validate(investigation)
    if current_user:
        db_investigation.owner_id = current_user.id
    session.add(db_investigation)
    session.commit()
    session.refresh(db_investigation)
    return db_investigation


@router.put("/{investigation_id}", response_model=InvestigationRead)
async def update_investigation(
    investigation_id: int,
    investigation_update: InvestigationUpdate,
    session: Session = Depends(get_session)
):
    """Update an investigation."""
    db_investigation = session.get(Investigation, investigation_id)
    if not db_investigation:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Investigation not found"
        )
    
    investigation_data = investigation_update.model_dump(exclude_unset=True)
    for key, value in investigation_data.items():
        setattr(db_investigation, key, value)
    
    db_investigation.updated_at = db_investigation.updated_at  # Trigger update
    session.add(db_investigation)
    session.commit()
    session.refresh(db_investigation)
    return db_investigation


@router.delete("/{investigation_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_investigation(
    investigation_id: int,
    session: Session = Depends(get_session)
):
    """Delete an investigation."""
    db_investigation = session.get(Investigation, investigation_id)
    if not db_investigation:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Investigation not found"
        )
    session.delete(db_investigation)
    session.commit()
    return None
