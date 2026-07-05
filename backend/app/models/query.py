from sqlmodel import SQLModel, Field, Relationship
from sqlalchemy import Column, JSON
from typing import Optional
from sqlalchemy import Column, JSON
from datetime import datetime


class QueryHistory(SQLModel, table=True):
    """Query history model for the AI query system."""
    
    __tablename__ = "query_history"
    
    id: Optional[int] = Field(default=None, primary_key=True)
    investigation_id: int = Field(foreign_key="investigations.id")
    user_id: Optional[int] = Field(default=None, foreign_key="users.id")
    
    # Query Details
    question: str = Field(max_length=2000)
    query_type: Optional[str] = Field(default=None, max_length=100)  # explanation, drill_down, summary
    
    # Response Details
    answer: Optional[str] = Field(default=None)
    citations: Optional[list] = Field(default=None, sa_column=Column(JSON))  # List of transaction/alert IDs
    
    # Metadata
    context_used: Optional[dict] = Field(default=None, sa_column=Column(JSON))
    model_used: Optional[str] = Field(default=None, max_length=100)
    tokens_used: Optional[int] = Field(default=None)
    
    # Feedback
    helpful: Optional[bool] = Field(default=None)
    feedback: Optional[str] = Field(default=None, max_length=500)
    
    # Timestamps
    created_at: datetime = Field(default_factory=datetime.utcnow)
    
    # Relationships
    investigation: "Investigation" = Relationship(back_populates="queries")
    user: Optional["User"] = Relationship(back_populates="queries")


class QueryCreate(SQLModel):
    """Schema for query creation."""
    question: str
    query_type: Optional[str] = None


class QueryRead(SQLModel):
    """Schema for query response."""
    id: int
    investigation_id: int
    question: str
    answer: Optional[str] = None
    citations: Optional[list] = None
    created_at: datetime
