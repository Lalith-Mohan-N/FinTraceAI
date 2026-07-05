from sqlmodel import SQLModel, Field, Relationship
from sqlalchemy import Column, JSON
from typing import Optional, List
from sqlalchemy import Column, JSON
from datetime import datetime


class InvestigationEntity(SQLModel, table=True):
    """Entity model for resolved individuals, organizations, and accounts."""
    
    __tablename__ = "investigation_entities"
    
    id: Optional[int] = Field(default=None, primary_key=True)
    investigation_id: int = Field(foreign_key="investigations.id")
    
    # Entity Details
    canonical_name: str = Field(max_length=500)
    entity_type: str = Field(max_length=50)  # individual, organization, account, upi, phone, email
    
    # Identifiers
    linked_accounts: Optional[List[str]] = Field(default=None, sa_column=Column(JSON))
    linked_upi_ids: Optional[List[str]] = Field(default=None, sa_column=Column(JSON))
    linked_phones: Optional[List[str]] = Field(default=None, sa_column=Column(JSON))
    linked_emails: Optional[List[str]] = Field(default=None, sa_column=Column(JSON))
    
    # Statistics
    transaction_count: int = Field(default=0)
    total_amount: float = Field(default=0.0)
    
    # Risk Assessment
    risk_score: int = Field(default=0, ge=0, le=100)
    risk_factors: Optional[List[str]] = Field(default=None, sa_column=Column(JSON))
    
    # Timestamps
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)
    
    # Relationships
    investigation: "Investigation" = Relationship(back_populates="entities")


class InvestigationEntityCreate(SQLModel):
    """Schema for entity creation."""
    investigation_id: int
    canonical_name: str
    entity_type: str
    linked_accounts: Optional[List[str]] = None
    linked_upi_ids: Optional[List[str]] = None
    linked_phones: Optional[List[str]] = None
    linked_emails: Optional[List[str]] = None
    transaction_count: int = 0
    total_amount: float = 0.0
    risk_score: int = 0


class InvestigationEntityUpdate(SQLModel):
    """Schema for entity update."""
    canonical_name: Optional[str] = None
    risk_score: Optional[int] = None
    risk_factors: Optional[List[str]] = None


class InvestigationEntityRead(SQLModel):
    """Schema for entity response."""
    id: int
    investigation_id: int
    canonical_name: str
    entity_type: str
    linked_accounts: Optional[List[str]] = None
    transaction_count: int
    total_amount: float
    risk_score: int
    risk_factors: Optional[List[str]] = None
    created_at: datetime
