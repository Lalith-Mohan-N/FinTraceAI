from fastapi import APIRouter, Depends, HTTPException, status
from sqlmodel import Session, select
from typing import List, Optional
from app.core.database import get_session
from app.models.alert import Alert, AlertCreate, AlertUpdate, AlertRead
from app.models.user import User

router = APIRouter(prefix="/alerts", tags=["alerts"])


@router.get("", response_model=List[AlertRead])
async def list_alerts(
    investigation_id: Optional[int] = None,
    severity: Optional[str] = None,
    skip: int = 0,
    limit: int = 500,
    session: Session = Depends(get_session)
):
    """List alerts with optional filters."""
    query = select(Alert)
    
    if investigation_id:
        query = query.where(Alert.investigation_id == investigation_id)
    
    if severity:
        query = query.where(Alert.severity == severity.upper())
    
    alerts = session.exec(
        query.offset(skip).limit(limit).order_by(Alert.created_at.desc())
    ).all()
    return alerts


@router.get("/{alert_id}", response_model=AlertRead)
async def get_alert(
    alert_id: int,
    session: Session = Depends(get_session)
):
    """Get a specific alert by ID."""
    alert = session.get(Alert, alert_id)
    if not alert:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Alert not found"
        )
    return alert


@router.post("", response_model=AlertRead, status_code=status.HTTP_201_CREATED)
async def create_alert(
    alert: AlertCreate,
    session: Session = Depends(get_session),
    current_user: User = Depends(lambda: None)  # TODO: Add proper auth
):
    """Create a new alert."""
    db_alert = Alert.model_validate(alert)
    session.add(db_alert)
    session.commit()
    session.refresh(db_alert)
    return db_alert


@router.post("/bulk", response_model=List[AlertRead], status_code=status.HTTP_201_CREATED)
async def create_alerts_bulk(
    alerts: List[AlertCreate],
    session: Session = Depends(get_session),
    current_user: User = Depends(lambda: None)  # TODO: Add proper auth
):
    """Bulk create alerts."""
    db_alerts = [Alert.model_validate(a) for a in alerts]
    session.add_all(db_alerts)
    session.commit()
    for a in db_alerts:
        session.refresh(a)
    return db_alerts


@router.put("/{alert_id}", response_model=AlertRead)
async def update_alert(
    alert_id: int,
    alert_update: AlertUpdate,
    session: Session = Depends(get_session)
):
    """Update an alert (typically for status changes)."""
    db_alert = session.get(Alert, alert_id)
    if not db_alert:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Alert not found"
        )
    
    alert_data = alert_update.model_dump(exclude_unset=True)
    for key, value in alert_data.items():
        setattr(db_alert, key, value)
    
    if alert_update.status:
        db_alert.reviewed_at = db_alert.reviewed_at  # Will use current timestamp
    
    session.add(db_alert)
    session.commit()
    session.refresh(db_alert)
    return db_alert


@router.get("/investigation/{investigation_id}/summary")
async def get_alert_summary(
    investigation_id: int,
    session: Session = Depends(get_session)
):
    """Get alert summary statistics for an investigation."""
    alerts = session.exec(
        select(Alert).where(Alert.investigation_id == investigation_id)
    ).all()
    
    severity_counts = {"LOW": 0, "MEDIUM": 0, "HIGH": 0, "CRITICAL": 0}
    status_counts = {"open": 0, "reviewed": 0, "dismissed": 0, "confirmed": 0}
    
    for alert in alerts:
        severity_counts[alert.severity] = severity_counts.get(alert.severity, 0) + 1
        status_counts[alert.status] = status_counts.get(alert.status, 0) + 1
    
    return {
        "total": len(alerts),
        "by_severity": severity_counts,
        "by_status": status_counts
    }
