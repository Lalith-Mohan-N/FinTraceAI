import argparse
import sys
import json
from datetime import datetime, timedelta
import collections
import collections

# Attempt imports gracefully to make script crash-proof on import issues
try:
    from sqlmodel import Session, select
    from app.core.database import engine
    from app.models.transaction import Transaction
    from app.engines.graph_engine import GraphIntelligenceEngine
    from dateutil import parser
except ImportError as e:
    print(f"Error importing modules: {e}")
    print("Please ensure you are running this script from the 'backend' directory with the correct virtual environment activated.")
    sys.exit(1)


def fetch_transactions(investigation_id: int):
    try:
        with Session(engine) as session:
            statement = select(Transaction).where(Transaction.investigation_id == investigation_id).order_by(Transaction.date)
            transactions = session.exec(statement).all()
            return transactions
    except Exception as e:
        print(f"Error fetching transactions: {e}")
        return []


def detect_money_splitting(transactions, time_window_hours=24, min_large_amount=50000, split_count_threshold=3):
    """
    Detects if a person is splitting money.
    Pattern 1: Large CREDIT followed by multiple smaller DEBITs within time_window_hours.
    Pattern 2: Multiple small CREDITs followed by a large DEBIT.
    """
    alerts = []
    
    # Group transactions by account
    accounts_txns = collections.defaultdict(list)
    for t in transactions:
        if t.account_id:
            accounts_txns[t.account_id].append(t)
            
    for account_id, txns in accounts_txns.items():
        # Sort by date (should be already, but ensuring)
        txns = sorted(txns, key=lambda x: x.date)
        
        for i, tx in enumerate(txns):
            try:
                tx_time = parser.parse(tx.date)
            except Exception:
                continue
            
            # Pattern 1: Large Credit -> Split Debits
            if tx.direction == "CREDIT" and tx.amount >= min_large_amount:
                # Look ahead for debits
                cutoff = tx_time + timedelta(hours=time_window_hours)
                subsequent_debits = []
                for t in txns[i+1:]:
                    if t.direction == "DEBIT":
                        try:
                            if parser.parse(t.date) <= cutoff:
                                subsequent_debits.append(t)
                        except Exception:
                            pass
                
                if len(subsequent_debits) >= split_count_threshold:
                    total_debit = sum(t.amount for t in subsequent_debits)
                    if total_debit >= (tx.amount * 0.5): # At least 50% of the large credit is split
                        alerts.append({
                            "type": "Money Splitting (Structuring Out)",
                            "account_id": account_id,
                            "trigger_txn_id": tx.id,
                            "trigger_amount": tx.amount,
                            "trigger_date": tx.date,
                            "split_count": len(subsequent_debits),
                            "total_split_amount": total_debit,
                            "description": f"Large credit of ₹{tx.amount:,.2f} followed by {len(subsequent_debits)} smaller debits totaling ₹{total_debit:,.2f} within {time_window_hours}h."
                        })
                        
            # Pattern 2: Split Credits -> Large Debit
            if tx.direction == "DEBIT" and tx.amount >= min_large_amount:
                # Look behind for credits
                cutoff = tx_time - timedelta(hours=time_window_hours)
                preceding_credits = []
                for t in txns[:i]:
                    if t.direction == "CREDIT":
                        try:
                            if parser.parse(t.date) >= cutoff:
                                preceding_credits.append(t)
                        except Exception:
                            pass
                
                if len(preceding_credits) >= split_count_threshold:
                    total_credit = sum(t.amount for t in preceding_credits)
                    if total_credit >= (tx.amount * 0.5):
                        alerts.append({
                            "type": "Money Splitting (Structuring In)",
                            "account_id": account_id,
                            "trigger_txn_id": tx.id,
                            "trigger_amount": tx.amount,
                            "trigger_date": tx.date,
                            "split_count": len(preceding_credits),
                            "total_split_amount": total_credit,
                            "description": f"{len(preceding_credits)} smaller credits totaling ₹{total_credit:,.2f} followed by large debit of ₹{tx.amount:,.2f} within {time_window_hours}h."
                        })
                        
    return alerts


def generate_report(investigation_id: int, output_file: str = None):
    print(f"Generating report for Investigation ID: {investigation_id}...")
    
    transactions = fetch_transactions(investigation_id)
    if not transactions:
        msg = f"No transactions found for Investigation ID {investigation_id} or database error occurred."
        print(msg)
        return

    # Basic Stats
    total_debit = sum(t.amount for t in transactions if t.direction == "DEBIT")
    total_credit = sum(t.amount for t in transactions if t.direction == "CREDIT")
    total_txns = len(transactions)
    accounts_involved = set(t.account_id for t in transactions if t.account_id)
    
    # Advanced Stats
    splitting_alerts = detect_money_splitting(transactions)
    
    # Graph detection
    cycles = []
    try:
        graph_engine = GraphIntelligenceEngine()
        cycles = graph_engine.detect_circular_flows(investigation_id)
    except Exception as e:
        print(f"Warning: GraphEngine failed to detect circular flows (is Neo4j running?): {e}")
        
    # Build Report Markdown
    report = []
    report.append(f"# Investigation Report - ID: {investigation_id}")
    report.append(f"**Generated On:** {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
    report.append("")
    
    report.append("## 1. Summary")
    report.append(f"- **Total Transactions:** {total_txns}")
    report.append(f"- **Total Accounts Involved:** {len(accounts_involved)}")
    report.append(f"- **Total Amount Debited:** ₹{total_debit:,.2f}")
    report.append(f"- **Total Amount Credited:** ₹{total_credit:,.2f}")
    report.append("")
    
    report.append("## 2. Suspicious Patterns Detected")
    
    report.append("### Circular Flows (Graph/Round Transactions)")
    if cycles:
        for idx, cycle in enumerate(cycles):
            report.append(f"#### Cycle {idx + 1}")
            report.append(f"- **Path:** {' -> '.join(cycle['nodes'])}")
            report.append(f"- **Total Amount in Cycle:** ₹{cycle['total_amount']:,.2f}")
            report.append(f"- **Length:** {cycle['cycle_length']} hops")
    else:
        report.append("*No circular flows detected or graph database unavailable.*")
    report.append("")
        
    report.append("### Money Splitting (Structuring/Smurfing)")
    if splitting_alerts:
        for idx, alert in enumerate(splitting_alerts):
            report.append(f"#### Alert {idx + 1}: {alert['type']}")
            report.append(f"- **Account ID:** {alert['account_id']}")
            report.append(f"- **Trigger Date:** {alert['trigger_date']}")
            report.append(f"- **Trigger Amount:** ₹{alert['trigger_amount']:,.2f}")
            report.append(f"- **Split Transactions Count:** {alert['split_count']}")
            report.append(f"- **Description:** {alert['description']}")
    else:
        report.append("*No money splitting patterns detected.*")
    report.append("")
        
    report.append("## 3. Detailed Transaction Log")
    report.append("| Txn ID | Date | Account ID | Counterparty | Direction | Amount (₹) | Category | Suspicious | Risk Score |")
    report.append("|---|---|---|---|---|---|---|---|---|")
    for t in transactions:
        suspicious = "Yes" if t.is_suspicious else "No"
        category = t.category or "Uncategorized"
        counterparty = t.counterparty or "Unknown"
        acc = t.account_id or "Unknown"
        report.append(f"| {t.id} | {t.date} | {acc} | {counterparty} | {t.direction} | {t.amount:,.2f} | {category} | {suspicious} | {t.risk_score} |")
        
    report_text = "\n".join(report)
    
    if output_file:
        try:
            with open(output_file, 'w', encoding='utf-8') as f:
                f.write(report_text)
            print(f"Report successfully saved to {output_file}")
        except Exception as e:
            print(f"Error saving report to file: {e}")
            print("\nPrinting report to console instead:\n")
            print(report_text)
    else:
        print("\n--- BEGIN REPORT ---\n")
        print(report_text)
        print("\n--- END REPORT ---\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Generate a detailed investigation report.")
    parser.add_argument("--investigation-id", type=int, required=True, help="ID of the investigation.")
    parser.add_argument("--output", type=str, default="investigation_report.md", help="Output file path (default: investigation_report.md).")
    
    args = parser.parse_args()
    generate_report(args.investigation_id, args.output)
