from typing import List, Dict, Any, Optional
from datetime import datetime
from app.models.pattern import AnalysisPattern, AnalysisPatternCreate, AnalysisPatternUpdate
from app.models.alert import Alert
from app.models.transaction import Transaction
from sqlmodel import Session, select
from app.core.database import get_session


class PatternLearningEngine:
    """Engine for learning patterns from previous investigations."""
    
    def __init__(self):
        self.min_detections_for_learning = 3
        self.min_effectiveness_score = 0.6
    
    def learn_from_investigation(
        self, 
        investigation_id: int,
        transactions: List[Transaction],
        alerts: List[Alert]
    ) -> List[AnalysisPatternCreate]:
        """
        Analyze an investigation to extract learnable patterns.
        Returns list of new patterns discovered.
        """
        new_patterns = []
        
        # Learn transaction patterns
        tx_patterns = self._learn_transaction_patterns(transactions, alerts)
        new_patterns.extend(tx_patterns)
        
        # Learn entity patterns
        entity_patterns = self._learn_entity_patterns(transactions, alerts)
        new_patterns.extend(entity_patterns)
        
        # Learn flow patterns
        flow_patterns = self._learn_flow_patterns(transactions, alerts)
        new_patterns.extend(flow_patterns)
        
        return new_patterns
    
    def _learn_transaction_patterns(
        self, 
        transactions: List[Transaction],
        alerts: List[Alert]
    ) -> List[AnalysisPatternCreate]:
        """Learn patterns from transaction characteristics."""
        patterns = []
        
        # Group alerts by rule
        alert_groups: Dict[str, List[Alert]] = {}
        for alert in alerts:
            if alert.rule_id not in alert_groups:
                alert_groups[alert.rule_id] = []
            alert_groups[alert.rule_id].append(alert)
        
        # Analyze each rule's performance
        for rule_id, rule_alerts in alert_groups.items():
            if len(rule_alerts) >= self.min_detections_for_learning:
                # Calculate effectiveness
                confirmed = sum(1 for a in rule_alerts if a.status == "confirmed")
                dismissed = sum(1 for a in rule_alerts if a.status == "dismissed")
                
                if confirmed + dismissed > 0:
                    effectiveness = confirmed / (confirmed + dismissed)
                else:
                    effectiveness = 0.5
                
                if effectiveness >= self.min_effectiveness_score:
                    # Extract common characteristics
                    related_txns = [
                        t for t in transactions 
                        if any(a.transaction_id == t.id for a in rule_alerts)
                    ]
                    
                    if related_txns:
                        pattern_config = self._extract_transaction_config(related_txns)
                        
                        pattern = AnalysisPatternCreate(
                            pattern_type="transaction_pattern",
                            pattern_name=f"Learned Pattern: {rule_id}",
                            pattern_description=f"Pattern learned from {len(rule_alerts)} detections with {effectiveness:.2%} effectiveness",
                            pattern_config=pattern_config
                        )
                        patterns.append(pattern)
        
        return patterns
    
    def _learn_entity_patterns(
        self, 
        transactions: List[Transaction],
        alerts: List[Alert]
    ) -> List[AnalysisPatternCreate]:
        """Learn patterns related to entities."""
        patterns = []
        
        # Find entities that frequently appear in alerts
        entity_alert_counts: Dict[str, int] = {}
        for alert in alerts:
            if alert.account_id:
                entity_alert_counts[alert.account_id] = entity_alert_counts.get(alert.account_id, 0) + 1
        
        # Identify high-risk entities
        for account_id, count in entity_alert_counts.items():
            if count >= self.min_detections_for_learning:
                entity_txns = [t for t in transactions if t.account_id == account_id]
                
                if entity_txns:
                    pattern_config = {
                        "account_id": account_id,
                        "avg_amount": sum(t.amount for t in entity_txns) / len(entity_txns),
                        "transaction_count": len(entity_txns),
                        "directions": [t.direction for t in entity_txns]
                    }
                    
                    pattern = AnalysisPatternCreate(
                        pattern_type="entity_pattern",
                        pattern_name=f"High-Risk Entity: {account_id}",
                        pattern_description=f"Entity involved in {count} suspicious transactions",
                        pattern_config=pattern_config
                    )
                    patterns.append(pattern)
        
        return patterns
    
    def _learn_flow_patterns(
        self, 
        transactions: List[Transaction],
        alerts: List[Alert]
    ) -> List[AnalysisPatternCreate]:
        """Learn patterns from fund flow characteristics."""
        patterns = []
        
        # Analyze circular flows
        circular_alerts = [a for a in alerts if a.rule_category == "circularity"]
        
        if len(circular_alerts) >= self.min_detections_for_learning:
            # Extract common flow characteristics
            related_txns = [
                t for t in transactions 
                if any(a.transaction_id == t.id for a in circular_alerts)
            ]
            
            if related_txns:
                pattern_config = {
                    "avg_cycle_amount": sum(t.amount for t in related_txns) / len(related_txns),
                    "common_directions": [t.direction for t in related_txns],
                    "time_windows": self._extract_time_windows(related_txns)
                }
                
                pattern = AnalysisPatternCreate(
                    pattern_type="flow_pattern",
                    pattern_name="Circular Flow Pattern",
                    pattern_description=f"Pattern learned from {len(circular_alerts)} circular flow detections",
                    pattern_config=pattern_config
                )
                patterns.append(pattern)
        
        return patterns
    
    def _extract_transaction_config(self, transactions: List[Transaction]) -> Dict[str, Any]:
        """Extract common configuration from transactions."""
        if not transactions:
            return {}
        
        amounts = [t.amount for t in transactions]
        directions = [t.direction for t in transactions]
        
        return {
            "avg_amount": sum(amounts) / len(amounts),
            "min_amount": min(amounts),
            "max_amount": max(amounts),
            "common_directions": directions,
            "amount_ranges": self._get_amount_ranges(amounts)
        }
    
    def _extract_time_windows(self, transactions: List[Transaction]) -> List[str]:
        """Extract common time windows from transactions."""
        # Simplified: return hour ranges
        hours = []
        for txn in transactions:
            if txn.time:
                hour = int(txn.time.split(":")[0])
                hours.append(f"{hour}:00-{hour+1}:00")
        return hours
    
    def _get_amount_ranges(self, amounts: List[float]) -> List[str]:
        """Categorize amounts into ranges."""
        ranges = []
        for amount in amounts:
            if amount < 10000:
                ranges.append("<10k")
            elif amount < 100000:
                ranges.append("10k-100k")
            elif amount < 1000000:
                ranges.append("100k-1M")
            else:
                ranges.append(">1M")
        return ranges
    
    def update_pattern_feedback(
        self, 
        pattern_id: int,
        is_correct: bool
    ):
        """
        Update pattern effectiveness based on feedback.
        """
        session = next(get_session())
        
        try:
            pattern = session.get(AnalysisPattern, pattern_id)
            if pattern:
                pattern.detection_count += 1
                
                if is_correct:
                    pattern.true_positive_count += 1
                else:
                    pattern.false_positive_count += 1
                
                # Recalculate effectiveness score
                total = pattern.true_positive_count + pattern.false_positive_count
                if total > 0:
                    pattern.effectiveness_score = pattern.true_positive_count / total
                
                pattern.updated_at = datetime.utcnow()
                pattern.last_used_at = datetime.utcnow()
                
                # Deactivate if effectiveness drops below threshold
                if pattern.effectiveness_score < self.min_effectiveness_score:
                    pattern.is_active = False
                
                session.commit()
        finally:
            session.close()
    
    def get_effective_patterns(
        self, 
        pattern_type: Optional[str] = None
    ) -> List[AnalysisPattern]:
        """
        Get all active and effective patterns.
        Optionally filter by pattern type.
        """
        session = next(get_session())
        
        try:
            query = select(AnalysisPattern).where(
                AnalysisPattern.is_active == True,
                AnalysisPattern.effectiveness_score >= self.min_effectiveness_score
            )
            
            if pattern_type:
                query = query.where(AnalysisPattern.pattern_type == pattern_type)
            
            patterns = session.exec(query).all()
            return patterns
        finally:
            session.close()
    
    def match_patterns_to_transactions(
        self, 
        transactions: List[Transaction]
    ) -> Dict[str, List[Transaction]]:
        """
        Match learned patterns to new transactions.
        Returns dict mapping pattern_id to list of matching transactions.
        """
        patterns = self.get_effective_patterns()
        matches: Dict[str, List[Transaction]] = {}
        
        for pattern in patterns:
            matching_txns = []
            
            for txn in transactions:
                if self._transaction_matches_pattern(txn, pattern):
                    matching_txns.append(txn)
            
            if matching_txns:
                matches[str(pattern.id)] = matching_txns
        
        return matches
    
    def _transaction_matches_pattern(
        self, 
        transaction: Transaction,
        pattern: AnalysisPattern
    ) -> bool:
        """Check if a transaction matches a learned pattern."""
        config = pattern.pattern_config
        
        if pattern.pattern_type == "transaction_pattern":
            # Check amount range
            avg_amount = config.get("avg_amount", 0)
            if avg_amount > 0:
                # Allow 20% variance
                if abs(transaction.amount - avg_amount) / avg_amount > 0.2:
                    return False
            
            # Check direction
            common_directions = config.get("common_directions", [])
            if common_directions and transaction.direction not in common_directions:
                return False
            
            return True
        
        elif pattern.pattern_type == "entity_pattern":
            # Check account match
            pattern_account = config.get("account_id")
            if pattern_account and transaction.account_id == pattern_account:
                return True
            
            return False
        
        elif pattern.pattern_type == "flow_pattern":
            # Check amount range
            avg_cycle_amount = config.get("avg_cycle_amount", 0)
            if avg_cycle_amount > 0:
                if abs(transaction.amount - avg_cycle_amount) / avg_cycle_amount > 0.3:
                    return False
            
            return True
        
        return False
