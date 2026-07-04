import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from sqlmodel import Session, select
from backend.app.main import engine, User, Investigation, Transaction, create_db_and_tables, get_password_hash


def seed():
    create_db_and_tables()
    with Session(engine) as session:
        admin = session.exec(select(User).where(User.email == 'admin@example.com')).first()
        if not admin:
            user = User(email='admin@example.com', hashed_password=get_password_hash('password'), role='admin')
            session.add(user)
            session.commit()
            session.refresh(user)
            print('Created admin user: admin@example.com / password')
        else:
            print('Admin user exists')

        inv = session.exec(select(Investigation).where(Investigation.title == 'Sample Investigation')).first()
        if not inv:
            inv = Investigation(title='Sample Investigation', description='Seeded investigation', owner_id=1)
            session.add(inv)
            session.commit()
            session.refresh(inv)
            print('Created sample investigation')
        else:
            print('Sample investigation exists')

        tx = session.exec(select(Transaction).where(Transaction.reference == 'REF123')).first()
        if not tx:
            tx = Transaction(investigation_id=inv.id, date='2026-07-04', amount=1000.0, direction='credit', description='Seed transaction', reference='REF123')
            session.add(tx)
            session.commit()
            print('Created sample transaction')
        else:
            print('Sample transaction exists')


if __name__ == '__main__':
    seed()
