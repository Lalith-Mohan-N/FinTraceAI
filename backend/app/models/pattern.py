from sqlmodel import SQLModel, Field
from sqlalchemy import Column, JSON
from typing import Optional, List
from sqlalchemy import Column, JSON
from datetime import datetime


class AnalysisPattern(SQLModel, table=True):
    """Pattern learning model for cross-case learning."""
    
    __tablename__ = "analysis_patterns"
    
    id: Optional[int] = Field(default=None, primary_key=True)
    
    # Pattern Details
    pattern_type: str = Field(max_length=100)  # transaction_pattern, entity_pattern, flow_pattern
    pattern_name: str = Field(max_length=255)
    pattern_description: Optional[str] = Field(default=None)
    
    # Pattern Configuration
    pattern_config: dict = Field(default={}, sa_column=Column(JSON))
    
    # Learning Metrics
    detection_count: int = Field(default=0)  # How many times this pattern was detected
    true_positive_count: int = Field(default=0)  # How many times it was confirmed as suspicious
    false_positive_count: int = Field(default=0)  # How many times it was dismissed
    
    # Effectiveness Score
    effectiveness_score: float = Field(default=0.0, ge=0.0, le=1.0)  # Calculated from TP/FP ratio
    
    # Source Investigation (for traceability)
    source_investigation_id: Optional[int] = Field(default=None)
    
    # Timestamps
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)
    last_used_at: Optional[datetime] = None
    
    # Status
    is_active: bool = Field(default=True)


class AnalysisPatternCreate(SQLModel):
    """Schema for pattern creation."""
    pattern_type: str
    pattern_name: str
    pattern_description: Optional[str] = None
    pattern_config: dict = {}


class AnalysisPatternUpdate(SQLModel):
    """Schema for pattern update."""
    detection_count: Optional[int] = None
    true_positive_count: Optional[int] = None
    false_positive_count: Optional[int] = None
    effectiveness_score: Optional[float] = None
    is_active: Optional[bool] = None


class AnalysisPatternRead(SQLModel):
    """Schema for pattern response."""
    id: int
    pattern_type: str
    pattern_name: str
    pattern_description: Optional[str] = None
    detection_count: int
    true_positive_count: int
    false_positive_count: int
    effectiveness_score: float
    is_active: bool
    created_at: datetime
