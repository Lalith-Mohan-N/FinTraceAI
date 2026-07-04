from sqlmodel import SQLModel, Field, Relationship
from typing import Optional
from datetime import datetime


class Alert(SQLModel, table=True):
    """Alert model for suspicious activity detection."""
    
    __tablename__ = "alerts"
    
    id: Optional[int] = Field(default=None, primary_key=True)
    investigation_id: int = Field(foreign_key="investigations.id")
    transaction_id: Optional[int] = Field(default=None, foreign_key="transactions.id")
    
    # Alert Details
    rule_id: str = Field(max_length=100)
    rule_name: str = Field(max_length=255)
    rule_category: str = Field(max_length=100)  # layering, structuring, round_amount, etc.
    severity: str = Field(max_length=20)  # LOW, MEDIUM, HIGH, CRITICAL
    
    # Alert Content
    description: str
    suggested_action: Optional[str] = Field(default=None, max_length=500)
    
    # Confidence & Evidence
    confidence: int = Field(default=0, ge=0, le=100)  # Confidence in the alert
    evidence_summary: Optional[str] = Field(default=None)
    
    # Account/Entity Reference
    account_id: Optional[str] = Field(default=None, max_length=100)
    entity_id: Optional[int] = Field(default=None)
    
    # Status
    status: str = Field(default="open", max_length=50)  # open, reviewed, dismissed, confirmed
    
    # Timestamps
    created_at: datetime = Field(default_factory=datetime.utcnow)
    reviewed_at: Optional[datetime] = None
    reviewed_by: Optional[int] = Field(default=None, foreign_key="users.id")
    
    # Relationships
    investigation: "Investigation" = Relationship(back_populates="alerts")


class AlertCreate(SQLModel):
    """Schema for alert creation."""
    investigation_id: int
    transaction_id: Optional[int] = None
    rule_id: str
    rule_name: str
    rule_category: str
    severity: str
    description: str
    suggested_action: Optional[str] = None
    confidence: int = 0
    evidence_summary: Optional[str] = None
    account_id: Optional[str] = None


class AlertUpdate(SQLModel):
    """Schema for alert update."""
    status: Optional[str] = None
    reviewed_by: Optional[int] = None


class AlertRead(SQLModel):
    """Schema for alert response."""
    id: int
    investigation_id: int
    transaction_id: Optional[int] = None
    rule_id: str
    rule_name: str
    rule_category: str
    severity: str
    description: str
    suggested_action: Optional[str] = None
    confidence: int
    evidence_summary: Optional[str] = None
    account_id: Optional[str] = None
    status: str
    created_at: datetime
