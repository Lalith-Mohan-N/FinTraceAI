from fastapi import APIRouter, Depends, HTTPException, status
from sqlmodel import Session, select
from typing import List, Optional
from app.core.database import get_session
from app.models.transaction import Transaction, TransactionCreate, TransactionUpdate, TransactionRead
from app.models.user import User

router = APIRouter(prefix="/transactions", tags=["transactions"])


@router.get("", response_model=List[TransactionRead])
async def list_transactions(
    investigation_id: Optional[int] = None,
    skip: int = 0,
    limit: int = 2000,
    session: Session = Depends(get_session)
):
    """List transactions with optional investigation filter."""
    query = select(Transaction)
    
    if investigation_id:
        query = query.where(Transaction.investigation_id == investigation_id)
    
    transactions = session.exec(
        query.offset(skip).limit(limit).order_by(Transaction.date.desc())
    ).all()
    return transactions


@router.get("/{transaction_id}", response_model=TransactionRead)
async def get_transaction(
    transaction_id: int,
    session: Session = Depends(get_session)
):
    """Get a specific transaction by ID."""
    transaction = session.get(Transaction, transaction_id)
    if not transaction:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Transaction not found"
        )
    return transaction


@router.post("", response_model=TransactionRead, status_code=status.HTTP_201_CREATED)
async def create_transaction(
    transaction: TransactionCreate,
    session: Session = Depends(get_session),
    current_user: User = Depends(lambda: None)  # TODO: Add proper auth
):
    """Create a new transaction."""
    db_transaction = Transaction.model_validate(transaction)
    session.add(db_transaction)
    session.commit()
    session.refresh(db_transaction)
    return db_transaction


@router.post("/bulk", response_model=List[TransactionRead], status_code=status.HTTP_201_CREATED)
async def create_transactions_bulk(
    transactions: List[TransactionCreate],
    session: Session = Depends(get_session),
    current_user: User = Depends(lambda: None)  # TODO: Add proper auth
):
    """Bulk create transactions."""
    db_transactions = [Transaction.model_validate(t) for t in transactions]
    session.add_all(db_transactions)
    session.commit()
    for t in db_transactions:
        session.refresh(t)
    return db_transactions


@router.put("/{transaction_id}", response_model=TransactionRead)
async def update_transaction(
    transaction_id: int,
    transaction_update: TransactionUpdate,
    session: Session = Depends(get_session)
):
    """Update a transaction."""
    db_transaction = session.get(Transaction, transaction_id)
    if not db_transaction:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Transaction not found"
        )
    
    transaction_data = transaction_update.model_dump(exclude_unset=True)
    for key, value in transaction_data.items():
        setattr(db_transaction, key, value)
    
    session.add(db_transaction)
    session.commit()
    session.refresh(db_transaction)
    return db_transaction


@router.get("/investigation/{investigation_id}/suspicious", response_model=List[TransactionRead])
async def get_suspicious_transactions(
    investigation_id: int,
    session: Session = Depends(get_session)
):
    """Get all suspicious transactions for an investigation."""
    transactions = session.exec(
        select(Transaction)
        .where(
            Transaction.investigation_id == investigation_id,
            Transaction.is_suspicious == True
        )
        .order_by(Transaction.risk_score.desc())
    ).all()
    return transactions
