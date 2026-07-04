from typing import List, Dict, Any, Optional
from datetime import datetime, timedelta
from app.models.transaction import Transaction
from app.models.alert import Alert, AlertCreate


class Rule:
    """Base class for suspicious activity detection rules."""
    
    def __init__(self, rule_id: str, rule_name: str, rule_category: str, severity: str = "MEDIUM"):
        self.rule_id = rule_id
        self.rule_name = rule_name
        self.rule_category = rule_category
        self.severity = severity
        self.description = ""
        self.suggested_action = ""
    
    def evaluate(self, transaction: Transaction, context: Dict[str, Any]) -> Optional[AlertCreate]:
        """
        Evaluate a transaction against this rule.
        Returns AlertCreate if rule triggers, None otherwise.
        """
        raise NotImplementedError
    
    def get_confidence(self) -> int:
        """Return confidence score for this rule (0-100)."""
        return 75


class LargeAmountRule(Rule):
    """Detect transactions above a threshold amount."""
    
    def __init__(self, threshold: float = 1000000):
        super().__init__(
            rule_id="LARGE_AMOUNT",
            rule_name="Large Amount Transaction",
            rule_category="amount_anomaly",
            severity="HIGH"
        )
        self.threshold = threshold
        self.description = f"Transaction amount exceeds ₹{threshold:,.0f}"
        self.suggested_action = "Verify source of funds and purpose of transaction"
    
    def evaluate(self, transaction: Transaction, context: Dict[str, Any]) -> Optional[AlertCreate]:
        if transaction.amount >= self.threshold:
            return AlertCreate(
                investigation_id=transaction.investigation_id,
                transaction_id=transaction.id,
                rule_id=self.rule_id,
                rule_name=self.rule_name,
                rule_category=self.rule_category,
                severity=self.severity,
                description=f"{self.description}: ₹{transaction.amount:,.2f}",
                suggested_action=self.suggested_action,
                confidence=self.get_confidence(),
                evidence_summary=f"Transaction amount ₹{transaction.amount:,.2f} exceeds threshold ₹{self.threshold:,.0f}",
                account_id=transaction.account_id
            )
        return None


class RoundAmountRule(Rule):
    """Detect round number transactions (potential structuring)."""
    
    def __init__(self, tolerance: float = 0.01):
        super().__init__(
            rule_id="ROUND_AMOUNT",
            rule_name="Round Amount Transaction",
            rule_category="structuring",
            severity="MEDIUM"
        )
        self.tolerance = tolerance
        self.description = "Transaction amount is a round number"
        self.suggested_action = "Check for potential structuring or layering activity"
    
    def evaluate(self, transaction: Transaction, context: Dict[str, Any]) -> Optional[AlertCreate]:
        if transaction.amount > 0:
            remainder = transaction.amount % 1000
            if remainder <= self.tolerance or remainder >= (1000 - self.tolerance):
                return AlertCreate(
                    investigation_id=transaction.investigation_id,
                    transaction_id=transaction.id,
                    rule_id=self.rule_id,
                    rule_name=self.rule_name,
                    rule_category=self.rule_category,
                    severity=self.severity,
                    description=f"{self.description}: ₹{transaction.amount:,.2f}",
                    suggested_action=self.suggested_action,
                    confidence=self.get_confidence(),
                    evidence_summary=f"Transaction amount ₹{transaction.amount:,.2f} is a round number",
                    account_id=transaction.account_id
                )
        return None


class HighFrequencyRule(Rule):
    """Detect high-frequency transactions from same account."""
    
    def __init__(self, threshold: int = 10, time_window_hours: int = 24):
        super().__init__(
            rule_id="HIGH_FREQUENCY",
            rule_name="High Frequency Transactions",
            rule_category="frequency_anomaly",
            severity="HIGH"
        )
        self.threshold = threshold
        self.time_window_hours = time_window_hours
        self.description = f"More than {threshold} transactions in {time_window_hours} hours"
        self.suggested_action = "Investigate potential automated transfers or money laundering"
    
    def evaluate(self, transaction: Transaction, context: Dict[str, Any]) -> Optional[AlertCreate]:
        account_txns = context.get("account_transactions", [])
        
        # Count transactions in time window
        cutoff_time = datetime.utcnow() - timedelta(hours=self.time_window_hours)
        recent_txns = [
            t for t in account_txns 
            if t.account_id == transaction.account_id 
            and datetime.fromisoformat(t.date) >= cutoff_time
        ]
        
        if len(recent_txns) >= self.threshold:
            return AlertCreate(
                investigation_id=transaction.investigation_id,
                transaction_id=transaction.id,
                rule_id=self.rule_id,
                rule_name=self.rule_name,
                rule_category=self.rule_category,
                severity=self.severity,
                description=f"{self.description}: {len(recent_txns)} transactions detected",
                suggested_action=self.suggested_action,
                confidence=self.get_confidence(),
                evidence_summary=f"Account {transaction.account_id} has {len(recent_txns)} transactions in last {self.time_window_hours} hours",
                account_id=transaction.account_id
            )
        return None


class RapidInOutRule(Rule):
    """Detect rapid in-and-out movement of funds (potential layering)."""
    
    def __init__(self, time_window_hours: int = 1, min_amount: float = 100000):
        super().__init__(
            rule_id="RAPID_IN_OUT",
            rule_name="Rapid In-Out Movement",
            rule_category="layering",
            severity="HIGH"
        )
        self.time_window_hours = time_window_hours
        self.min_amount = min_amount
        self.description = f"Credit followed by debit within {time_window_hours} hours"
        self.suggested_action = "Investigate potential layering or smurfing activity"
    
    def evaluate(self, transaction: Transaction, context: Dict[str, Any]) -> Optional[AlertCreate]:
        if transaction.direction != "DEBIT":
            return None
        
        if transaction.amount < self.min_amount:
            return None
        
        account_txns = context.get("account_transactions", [])
        
        # Look for credit in time window before this debit
        cutoff_time = datetime.fromisoformat(transaction.date) - timedelta(hours=self.time_window_hours)
        tx_time = datetime.fromisoformat(transaction.date)
        
        recent_credits = [
            t for t in account_txns
            if t.account_id == transaction.account_id
            and t.direction == "CREDIT"
            and cutoff_time <= datetime.fromisoformat(t.date) <= tx_time
            and t.amount >= self.min_amount
        ]
        
        if recent_credits:
            return AlertCreate(
                investigation_id=transaction.investigation_id,
                transaction_id=transaction.id,
                rule_id=self.rule_id,
                rule_name=self.rule_name,
                rule_category=self.rule_category,
                severity=self.severity,
                description=f"{self.description}: Credit of ₹{recent_credits[0].amount:,.2f} followed by debit of ₹{transaction.amount:,.2f}",
                suggested_action=self.suggested_action,
                confidence=self.get_confidence(),
                evidence_summary=f"Credit ₹{recent_credits[0].amount:,.2f} at {recent_credits[0].date} followed by debit ₹{transaction.amount:,.2f} at {transaction.date}",
                account_id=transaction.account_id
            )
        return None


class DormantAccountRule(Rule):
    """Detect activity on previously dormant accounts."""
    
    def __init__(self, dormant_days: int = 90):
        super().__init__(
            rule_id="DORMANT_ACCOUNT",
            rule_name="Dormant Account Activity",
            rule_category="account_anomaly",
            severity="MEDIUM"
        )
        self.dormant_days = dormant_days
        self.description = f"Activity on account dormant for {dormant_days}+ days"
        self.suggested_action = "Verify account holder and transaction legitimacy"
    
    def evaluate(self, transaction: Transaction, context: Dict[str, Any]) -> Optional[AlertCreate]:
        account_txns = context.get("account_transactions", [])
        
        if len(account_txns) < 2:
            return None
        
        # Sort by date
        sorted_txns = sorted(account_txns, key=lambda t: t.date)
        
        # Find previous transaction for this account
        prev_txns = [
            t for t in sorted_txns
            if t.account_id == transaction.account_id
            and t.date < transaction.date
        ]
        
        if not prev_txns:
            return None
        
        last_txn = prev_txns[-1]
        days_since_last = (datetime.fromisoformat(transaction.date) - datetime.fromisoformat(last_txn.date)).days
        
        if days_since_last >= self.dormant_days:
            return AlertCreate(
                investigation_id=transaction.investigation_id,
                transaction_id=transaction.id,
                rule_id=self.rule_id,
                rule_name=self.rule_name,
                rule_category=self.rule_category,
                severity=self.severity,
                description=f"{self.description}: {days_since_last} days since last transaction",
                suggested_action=self.suggested_action,
                confidence=self.get_confidence(),
                evidence_summary=f"Account {transaction.account_id} was dormant for {days_since_last} days before transaction on {transaction.date}",
                account_id=transaction.account_id
            )
        return None


class CircularFlowRule(Rule):
    """Detect circular fund movement patterns."""
    
    def __init__(self, cycle_length: int = 3):
        super().__init__(
            rule_id="CIRCULAR_FLOW",
            rule_name="Circular Fund Movement",
            rule_category="circularity",
            severity="CRITICAL"
        )
        self.cycle_length = cycle_length
        self.description = f"Funds moving in a circular pattern of {cycle_length}+ transactions"
        self.suggested_action = "Investigate potential money laundering or circular trading"
    
    def evaluate(self, transaction: Transaction, context: Dict[str, Any]) -> Optional[AlertCreate]:
        # This requires graph analysis - simplified version here
        # Full implementation would use Neo4j to detect cycles
        flow_graph = context.get("flow_graph", {})
        
        # Check if this transaction creates a cycle
        # Simplified: check if counterparty appears as source in recent transactions
        account_txns = context.get("account_transactions", [])
        
        if transaction.counterparty:
            counterparty_as_source = [
                t for t in account_txns
                if t.account_id == transaction.counterparty
                and t.direction == "DEBIT"
            ]
            
            if counterparty_as_source:
                return AlertCreate(
                    investigation_id=transaction.investigation_id,
                    transaction_id=transaction.id,
                    rule_id=self.rule_id,
                    rule_name=self.rule_name,
                    rule_category=self.rule_category,
                    severity=self.severity,
                    description=f"{self.description}: Potential circular flow with {transaction.counterparty}",
                    suggested_action=self.suggested_action,
                    confidence=self.get_confidence(),
                    evidence_summary=f"Counterparty {transaction.counterparty} also appears as source in other transactions",
                    account_id=transaction.account_id
                )
        return None


class RuleEngine:
    """Main rule engine for suspicious activity detection."""
    
    def __init__(self):
        self.rules: List[Rule] = []
        self._initialize_default_rules()
    
    def _initialize_default_rules(self):
        """Initialize default set of detection rules."""
        self.rules = [
            LargeAmountRule(threshold=1000000),
            RoundAmountRule(tolerance=0.01),
            HighFrequencyRule(threshold=10, time_window_hours=24),
            RapidInOutRule(time_window_hours=1, min_amount=100000),
            DormantAccountRule(dormant_days=90),
            CircularFlowRule(cycle_length=3),
        ]
    
    def add_rule(self, rule: Rule):
        """Add a custom rule to the engine."""
        self.rules.append(rule)
    
    def remove_rule(self, rule_id: str):
        """Remove a rule by ID."""
        self.rules = [r for r in self.rules if r.rule_id != rule_id]
    
    def evaluate_transaction(
        self, 
        transaction: Transaction, 
        context: Dict[str, Any]
    ) -> List[AlertCreate]:
        """
        Evaluate a transaction against all rules.
        Returns list of alerts for triggered rules.
        """
        alerts = []
        for rule in self.rules:
            alert = rule.evaluate(transaction, context)
            if alert:
                alerts.append(alert)
        return alerts
    
    def evaluate_investigation(
        self, 
        transactions: List[Transaction]
    ) -> List[AlertCreate]:
        """
        Evaluate all transactions in an investigation.
        Returns list of all triggered alerts.
        """
        all_alerts = []
        
        # Build context for each transaction
        context = {
            "account_transactions": transactions,
            "flow_graph": {}
        }
        
        for transaction in transactions:
            alerts = self.evaluate_transaction(transaction, context)
            all_alerts.extend(alerts)
        
        return all_alerts
