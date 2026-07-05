from fastapi import APIRouter, Depends, HTTPException, status
from sqlmodel import Session, select
from typing import List, Optional
from app.core.database import get_session
from app.models.entity import InvestigationEntity, InvestigationEntityCreate, InvestigationEntityUpdate, InvestigationEntityRead
from app.models.user import User

router = APIRouter(prefix="/investigation_entities", tags=["investigation_entities"])


@router.get("", response_model=List[InvestigationEntityRead])
async def list_entities(
    investigation_id: Optional[int] = None,
    skip: int = 0,
    limit: int = 100,
    session: Session = Depends(get_session)
):
    """List investigation entities."""
    query = select(InvestigationEntity)
    if investigation_id:
        query = query.where(InvestigationEntity.investigation_id == investigation_id)
        
    entities = session.exec(
        query.offset(skip).limit(limit).order_by(InvestigationEntity.risk_score.desc())
    ).all()
    return entities


@router.post("", response_model=InvestigationEntityRead, status_code=status.HTTP_201_CREATED)
async def create_entity(
    entity: InvestigationEntityCreate,
    session: Session = Depends(get_session),
    current_user: User = Depends(lambda: None)  # TODO: Add proper auth
):
    """Create a new investigation entity."""
    db_entity = InvestigationEntity.model_validate(entity)
    session.add(db_entity)
    session.commit()
    session.refresh(db_entity)
    return db_entity


@router.post("/bulk", response_model=List[InvestigationEntityRead], status_code=status.HTTP_201_CREATED)
async def create_entities_bulk(
    entities: List[InvestigationEntityCreate],
    session: Session = Depends(get_session),
    current_user: User = Depends(lambda: None)  # TODO: Add proper auth
):
    """Bulk create investigation entities."""
    db_entities = [InvestigationEntity.model_validate(e) for e in entities]
    session.add_all(db_entities)
    session.commit()
    for e in db_entities:
        session.refresh(e)
    return db_entities


@router.put("/{entity_id}", response_model=InvestigationEntityRead)
async def update_entity(
    entity_id: int,
    entity_update: InvestigationEntityUpdate,
    session: Session = Depends(get_session)
):
    """Update an investigation entity."""
    db_entity = session.get(InvestigationEntity, entity_id)
    if not db_entity:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Entity not found"
        )
    
    entity_data = entity_update.model_dump(exclude_unset=True)
    for key, value in entity_data.items():
        setattr(db_entity, key, value)
    
    db_entity.updated_at = db_entity.updated_at
    session.add(db_entity)
    session.commit()
    session.refresh(db_entity)
    return db_entity
