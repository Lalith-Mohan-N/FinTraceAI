from sqlmodel import SQLModel, Field, Relationship
from typing import Optional, List
from datetime import datetime


class Investigation(SQLModel, table=True):
    """Investigation model representing a financial investigation case."""
    
    __tablename__ = "investigations"
    
    id: Optional[int] = Field(default=None, primary_key=True)
    title: str = Field(max_length=500)
    description: Optional[str] = Field(default=None)
    case_reference: Optional[str] = Field(default=None, max_length=100, index=True)
    investigation_type: str = Field(default="general", max_length=100)  # fraud, aml, tax_evasion, etc.
    status: str = Field(default="in_progress", max_length=50)  # in_progress, completed, archived
    
    # Risk Assessment
    risk_score: int = Field(default=0, ge=0, le=100)
    risk_level: str = Field(default="low", max_length=20)  # low, medium, high, critical
    
    # Statistics
    total_transactions: int = Field(default=0)
    suspicious_count: int = Field(default=0)
    account_count: int = Field(default=0)
    entity_count: int = Field(default=0)
    total_amount: float = Field(default=0.0)
    date_range_start: Optional[str] = Field(default=None, max_length=50)
    date_range_end: Optional[str] = Field(default=None, max_length=50)
    
    # Timestamps
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)
    completed_at: Optional[datetime] = None
    
    # Foreign Keys
    owner_id: Optional[int] = Field(default=None, foreign_key="users.id")
    
    # Relationships
    owner: Optional["User"] = Relationship(back_populates="investigations")
    statements: List["Statement"] = Relationship(back_populates="investigation")
    transactions: List["Transaction"] = Relationship(back_populates="investigation")
    alerts: List["Alert"] = Relationship(back_populates="investigation")
    entities: List["InvestigationEntity"] = Relationship(back_populates="investigation")
    queries: List["QueryHistory"] = Relationship(back_populates="investigation")


class InvestigationCreate(SQLModel):
    """Schema for investigation creation."""
    title: str
    description: Optional[str] = None
    case_reference: Optional[str] = None
    investigation_type: str = "general"


class InvestigationUpdate(SQLModel):
    """Schema for investigation update."""
    title: Optional[str] = None
    description: Optional[str] = None
    status: Optional[str] = None
    risk_score: Optional[int] = None
    risk_level: Optional[str] = None
    total_transactions: Optional[int] = None
    total_amount: Optional[float] = None
    suspicious_count: Optional[int] = None
    account_count: Optional[int] = None
    entity_count: Optional[int] = None
    date_range_start: Optional[str] = None
    date_range_end: Optional[str] = None


class InvestigationRead(SQLModel):
    """Schema for investigation response."""
    id: int
    title: str
    description: Optional[str] = None
    case_reference: Optional[str] = None
    investigation_type: str
    status: str
    risk_score: int
    risk_level: str
    total_transactions: int
    suspicious_count: int
    account_count: int
    entity_count: int
    total_amount: float
    date_range_start: Optional[str] = None
    date_range_end: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    completed_at: Optional[datetime] = None
    owner_id: Optional[int] = None
