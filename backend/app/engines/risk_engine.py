from typing import List, Dict, Any
from app.models.transaction import Transaction
from app.models.alert import Alert
from app.models.entity import InvestigationEntity


class RiskScoringEngine:
    """Engine for calculating risk scores at various levels."""
    
    def __init__(self):
        # Risk weights for different factors
        self.weights = {
            "large_amount": 0.3,
            "round_amount": 0.15,
            "high_frequency": 0.25,
            "rapid_in_out": 0.35,
            "dormant_account": 0.2,
            "circular_flow": 0.4,
        }
    
    def calculate_transaction_risk(
        self, 
        transaction: Transaction, 
        alerts: List[Alert]
    ) -> int:
        """
        Calculate risk score for a single transaction (0-100).
        Based on triggered alerts and transaction characteristics.
        """
        risk_score = 0
        
        # Base risk from alerts
        for alert in alerts:
            if alert.transaction_id == transaction.id:
                severity_multiplier = {
                    "LOW": 20,
                    "MEDIUM": 40,
                    "HIGH": 60,
                    "CRITICAL": 80
                }.get(alert.severity, 30)
                
                confidence_factor = alert.confidence / 100.0
                risk_score += severity_multiplier * confidence_factor
        
        # Adjust based on transaction amount
        if transaction.amount > 10000000:  # > 1 crore
            risk_score += 15
        elif transaction.amount > 1000000:  # > 10 lakhs
            risk_score += 10
        elif transaction.amount > 100000:  # > 1 lakh
            risk_score += 5
        
        # Cap at 100
        return min(100, int(risk_score))
    
    def calculate_account_risk(
        self, 
        transactions: List[Transaction], 
        alerts: List[Alert]
    ) -> Dict[str, int]:
        """
        Calculate risk scores for all accounts in an investigation.
        Returns dict mapping account_id to risk score.
        """
        account_risks = {}
        account_txns: Dict[str, List[Transaction]] = {}
        account_alerts: Dict[str, List[Alert]] = {}
        
        # Group by account
        for txn in transactions:
            if txn.account_id:
                if txn.account_id not in account_txns:
                    account_txns[txn.account_id] = []
                account_txns[txn.account_id].append(txn)
        
        for alert in alerts:
            if alert.account_id:
                if alert.account_id not in account_alerts:
                    account_alerts[alert.account_id] = []
                account_alerts[alert.account_id].append(alert)
        
        # Calculate risk for each account
        for account_id in account_txns:
            txns = account_txns[account_id]
            alrts = account_alerts.get(account_id, [])
            
            # Base risk from transaction risks
            txn_risks = [
                self.calculate_transaction_risk(txn, alerts)
                for txn in txns
            ]
            
            if txn_risks:
                avg_txn_risk = sum(txn_risks) / len(txn_risks)
            else:
                avg_txn_risk = 0
            
            # Alert density factor
            alert_density = len(alrts) / len(txns) if txns else 0
            alert_risk = alert_density * 50
            
            # Total account risk
            account_risk = avg_txn_risk * 0.7 + alert_risk * 0.3
            account_risks[account_id] = min(100, int(account_risk))
        
        return account_risks
    
    def calculate_entity_risk(
        self, 
        entity: InvestigationEntity, 
        account_risks: Dict[str, int]
    ) -> int:
        """
        Calculate risk score for an entity based on linked accounts.
        """
        if not entity.linked_accounts:
            return 0
        
        # Get risks for linked accounts
        linked_risks = [
            account_risks.get(acc, 0)
            for acc in entity.linked_accounts
            if acc in account_risks
        ]
        
        if not linked_risks:
            return 0
        
        # Entity risk is average of linked account risks
        avg_risk = sum(linked_risks) / len(linked_risks)
        
        # Boost based on transaction count
        transaction_factor = min(1.5, 1 + (entity.transaction_count / 100))
        
        # Boost based on total amount
        amount_factor = min(1.3, 1 + (entity.total_amount / 10000000))
        
        entity_risk = avg_risk * transaction_factor * amount_factor
        
        return min(100, int(entity_risk))
    
    def calculate_investigation_risk(
        self, 
        transactions: List[Transaction], 
        alerts: List[Alert], 
        entities: List[InvestigationEntity]
    ) -> Dict[str, Any]:
        """
        Calculate overall investigation risk assessment.
        Returns dict with risk_score, risk_level, and breakdown.
        """
        # Calculate account risks
        account_risks = self.calculate_account_risk(transactions, alerts)
        
        # Calculate entity risks
        entity_risks = {}
        for entity in entities:
            entity_risk = self.calculate_entity_risk(entity, account_risks)
            entity_risks[entity.id] = entity_risk
        
        # Calculate transaction risks
        txn_risks = [
            self.calculate_transaction_risk(txn, alerts)
            for txn in transactions
        ]
        
        # Overall investigation risk
        if txn_risks:
            avg_txn_risk = sum(txn_risks) / len(txn_risks)
        else:
            avg_txn_risk = 0
        
        if account_risks:
            avg_account_risk = sum(account_risks.values()) / len(account_risks)
        else:
            avg_account_risk = 0
        
        if entity_risks:
            avg_entity_risk = sum(entity_risks.values()) / len(entity_risks)
        else:
            avg_entity_risk = 0
        
        # Alert severity weighting
        severity_weights = {"LOW": 10, "MEDIUM": 30, "HIGH": 60, "CRITICAL": 90}
        alert_risk = sum(
            severity_weights.get(alert.severity, 30) * (alert.confidence / 100)
            for alert in alerts
        )
        avg_alert_risk = alert_risk / len(alerts) if alerts else 0
        
        # Combined investigation risk
        investigation_risk = (
            avg_txn_risk * 0.3 +
            avg_account_risk * 0.3 +
            avg_entity_risk * 0.2 +
            avg_alert_risk * 0.2
        )
        
        # Determine risk level
        risk_level = self._get_risk_level(investigation_risk)
        
        return {
            "risk_score": min(100, int(investigation_risk)),
            "risk_level": risk_level,
            "breakdown": {
                "avg_transaction_risk": avg_txn_risk,
                "avg_account_risk": avg_account_risk,
                "avg_entity_risk": avg_entity_risk,
                "avg_alert_risk": avg_alert_risk,
                "account_risks": account_risks,
                "entity_risks": entity_risks
            }
        }
    
    def _get_risk_level(self, risk_score: float) -> str:
        """Convert risk score to risk level."""
        if risk_score >= 80:
            return "critical"
        elif risk_score >= 60:
            return "high"
        elif risk_score >= 40:
            return "medium"
        elif risk_score >= 20:
            return "low"
        else:
            return "minimal"
