from sqlmodel import SQLModel, Field, Relationship
from typing import Optional
from datetime import datetime


class Statement(SQLModel, table=True):
    """Bank statement model for uploaded financial documents."""
    
    __tablename__ = "statements"
    
    id: Optional[int] = Field(default=None, primary_key=True)
    investigation_id: int = Field(foreign_key="investigations.id")
    
    # File Information
    file_name: str = Field(max_length=500)
    file_path: str = Field(max_length=1000)
    file_size: int = Field(default=0)
    file_type: str = Field(max_length=50)  # pdf, csv, xlsx, etc.
    
    # Bank Information
    bank_name: Optional[str] = Field(default=None, max_length=255)
    account_number: Optional[str] = Field(default=None, max_length=100)
    account_holder: Optional[str] = Field(default=None, max_length=255)
    
    # Processing Status
    parse_status: str = Field(default="pending", max_length=50)  # pending, processing, parsed, failed
    transaction_count: int = Field(default=0)
    
    # Timestamps
    uploaded_at: datetime = Field(default_factory=datetime.utcnow)
    processed_at: Optional[datetime] = None
    
    # Error Information
    error_message: Optional[str] = Field(default=None)
    
    # Relationships
    investigation: "Investigation" = Relationship(back_populates="statements")


class StatementCreate(SQLModel):
    """Schema for statement creation."""
    file_name: str
    file_path: str
    file_size: int
    file_type: str
    bank_name: Optional[str] = None
    account_number: Optional[str] = None


class StatementRead(SQLModel):
    """Schema for statement response."""
    id: int
    investigation_id: int
    file_name: str
    bank_name: Optional[str] = None
    account_number: Optional[str] = None
    parse_status: str
    transaction_count: int
    uploaded_at: datetime
