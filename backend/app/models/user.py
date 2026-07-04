from sqlmodel import SQLModel, Field, Relationship
from typing import Optional, List
from datetime import datetime


class User(SQLModel, table=True):
    """User model for authentication and authorization."""
    
    __tablename__ = "users"
    
    id: Optional[int] = Field(default=None, primary_key=True)
    email: str = Field(index=True, unique=True, max_length=255)
    google_sub: Optional[str] = Field(default=None, index=True, unique=True)
    name: Optional[str] = Field(default=None, max_length=255)
    role: str = Field(default="user", max_length=50)  # user, admin, investigator
    is_active: bool = Field(default=True)
    
    # Timestamps
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)
    last_login: Optional[datetime] = None
    
    # Relationships
    investigations: List["Investigation"] = Relationship(back_populates="owner")
    queries: List["QueryHistory"] = Relationship(back_populates="user")


class UserCreate(SQLModel):
    """Schema for user creation."""
    email: str
    name: Optional[str] = None
    role: str = "user"


class UserUpdate(SQLModel):
    """Schema for user update."""
    name: Optional[str] = None
    role: Optional[str] = None
    is_active: Optional[bool] = None


class UserRead(SQLModel):
    """Schema for user response."""
    id: int
    email: str
    name: Optional[str] = None
    role: str
    is_active: bool
    created_at: datetime
