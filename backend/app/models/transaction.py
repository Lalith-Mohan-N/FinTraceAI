from sqlmodel import SQLModel, Field, Relationship
from sqlalchemy import Column, JSON
from typing import Optional, List
from sqlalchemy import Column, JSON
from datetime import datetime


class Transaction(SQLModel, table=True):
    """Normalized transaction model."""
    
    __tablename__ = "transactions"
    
    id: Optional[int] = Field(default=None, primary_key=True)
    investigation_id: int = Field(foreign_key="investigations.id")
    statement_id: Optional[int] = Field(default=None, foreign_key="statements.id")
    
    # Transaction Details
    date: str = Field(max_length=50)  # ISO format date
    time: Optional[str] = Field(default=None, max_length=20)
    amount: float = Field(default=0.0)
    direction: str = Field(max_length=10)  # DEBIT, CREDIT
    balance: Optional[float] = Field(default=None)
    
    # Description & Reference
    description: str = Field(max_length=1000)
    reference: Optional[str] = Field(default=None, max_length=255)
    category: Optional[str] = Field(default=None, max_length=100)
    
    # Account Information
    account_id: Optional[str] = Field(default=None, max_length=100)
    counterparty: Optional[str] = Field(default=None, max_length=255)
    
    # Risk & Suspicion
    is_suspicious: bool = Field(default=False)
    risk_score: int = Field(default=0, ge=0, le=100)
    triggered_rules: Optional[List[str]] = Field(default=None, sa_column=Column(JSON))
    
    # Timestamps
    created_at: datetime = Field(default_factory=datetime.utcnow)
    
    # Relationships
    investigation: "Investigation" = Relationship(back_populates="transactions")
    statement: Optional["Statement"] = Relationship(back_populates=None)


class TransactionCreate(SQLModel):
    """Schema for transaction creation."""
    investigation_id: int
    statement_id: Optional[int] = None
    date: str
    time: Optional[str] = None
    amount: float
    direction: str
    balance: Optional[float] = None
    description: str
    reference: Optional[str] = None
    category: Optional[str] = None
    account_id: Optional[str] = None
    counterparty: Optional[str] = None


class TransactionUpdate(SQLModel):
    """Schema for transaction update."""
    category: Optional[str] = None
    is_suspicious: Optional[bool] = None
    risk_score: Optional[int] = None
    triggered_rules: Optional[List[str]] = None


class TransactionRead(SQLModel):
    """Schema for transaction response."""
    id: int
    investigation_id: int
    date: str
    time: Optional[str] = None
    amount: float
    direction: str
    balance: Optional[float] = None
    description: str
    category: Optional[str] = None
    account_id: Optional[str] = None
    is_suspicious: bool
    risk_score: int
    triggered_rules: Optional[List[str]] = None
