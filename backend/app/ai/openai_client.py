from typing import List, Dict, Any, Optional
from openai import OpenAI
from app.core.config import settings


class OpenAIClient:
    """Client for OpenAI API integration."""
    
    def __init__(self):
        if not settings.OPENAI_API_KEY:
            raise ValueError("OPENAI_API_KEY not configured")
        
        self.client = OpenAI(api_key=settings.OPENAI_API_KEY)
        self.model = settings.OPENAI_MODEL
        self.temperature = settings.OPENAI_TEMPERATURE
    
    def generate_query_response(
        self,
        question: str,
        context: Dict[str, Any],
        investigation_data: Dict[str, Any]
    ) -> Dict[str, Any]:
        """
        Generate a response to a user's question about an investigation.
        Uses RAG (Retrieval-Augmented Generation) with actual investigation data.
        
        Args:
            question: User's natural language question
            context: Query context (type, related entities, etc.)
            investigation_data: Actual investigation data (transactions, alerts, entities)
        
        Returns:
            Dict with answer, citations, and metadata
        """
        # Build system prompt with strict NO HALLUCINATION rules
        system_prompt = self._build_system_prompt()
        
        # Build user prompt with investigation context
        user_prompt = self._build_user_prompt(question, context, investigation_data)
        
        try:
            response = self.client.chat.completions.create(
                model=self.model,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt}
                ],
                temperature=self.temperature,
                max_tokens=1500
            )
            
            answer = response.choices[0].message.content
            tokens_used = response.usage.total_tokens if response.usage else 0
            
            # Extract citations from the response
            citations = self._extract_citations(answer, investigation_data)
            
            return {
                "answer": answer,
                "citations": citations,
                "model_used": self.model,
                "tokens_used": tokens_used,
                "success": True
            }
            
        except Exception as e:
            return {
                "answer": f"I apologize, but I encountered an error processing your question: {str(e)}",
                "citations": [],
                "model_used": self.model,
                "tokens_used": 0,
                "success": False,
                "error": str(e)
            }
    
    def _build_system_prompt(self) -> str:
        """Build system prompt with strict rules."""
        return """You are an AI assistant for financial investigation analysis. Your role is to help investigators understand their findings by answering questions based ONLY on the provided investigation data.

CRITICAL RULES:
1. NEVER invent, hallucinate, or generate fake data. All answers must be based on the provided investigation data.
2. If information is not available in the data, explicitly state "Information not available in the investigation data."
3. Always cite specific transactions, alerts, or entities when making claims.
4. Do not make assumptions beyond what the data shows.
5. Be precise and factual. Avoid speculation.
6. If you're uncertain about something, admit it rather than guessing.
7. Use the provided context to understand the investigation scope.

Your responses should be:
- Evidence-based with specific citations
- Clear and concise
- Professional and objective
- Focused on helping the investigator understand the data"""

    def _build_user_prompt(
        self,
        question: str,
        context: Dict[str, Any],
        investigation_data: Dict[str, Any]
    ) -> str:
        """Build user prompt with investigation context."""
        
        # Extract relevant data
        transactions = investigation_data.get("transactions", [])
        alerts = investigation_data.get("alerts", [])
        entities = investigation_data.get("entities", [])
        investigation = investigation_data.get("investigation", {})
        
        # Build context section
        context_section = f"""
INVESTIGATION CONTEXT:
- Title: {investigation.get('title', 'N/A')}
- Case Reference: {investigation.get('case_reference', 'N/A')}
- Total Transactions: {len(transactions)}
- Suspicious Alerts: {len(alerts)}
- Entities Identified: {len(entities)}
- Risk Score: {investigation.get('risk_score', 'N/A')}/100
"""
        
        # Add transaction summary if relevant
        if transactions:
            tx_summary = self._build_transaction_summary(transactions)
            context_section += f"\nTRANSACTION DATA:\n{tx_summary}\n"
        
        # Add alert summary if relevant
        if alerts:
            alert_summary = self._build_alert_summary(alerts)
            context_section += f"\nALERT DATA:\n{alert_summary}\n"
        
        # Add entity summary if relevant
        if entities:
            entity_summary = self._build_entity_summary(entities)
            context_section += f"\nENTITY DATA:\n{entity_summary}\n"
        
        # Build the full prompt
        prompt = f"""{context_section}

USER QUESTION:
{question}

Please answer this question based ONLY on the investigation data provided above. If the information is not available in the data, state that explicitly. Always cite specific evidence (transaction IDs, alert IDs, entity names) when making claims."""
        
        return prompt
    
    def _build_transaction_summary(self, transactions: List[Dict]) -> str:
        """Build summary of transaction data."""
        if not transactions:
            return "No transaction data available."
        
        # Limit to most relevant transactions (top 20 by amount or risk)
        sorted_txns = sorted(
            transactions,
            key=lambda x: (x.get("risk_score", 0), x.get("amount", 0)),
            reverse=True
        )[:20]
        
        summary = "Sample Transactions (top 20 by risk/amount):\n"
        for txn in sorted_txns:
            summary += f"- ID: {txn.get('id')}, Date: {txn.get('date')}, Amount: ₹{txn.get('amount', 0):,.2f}, "
            summary += f"Direction: {txn.get('direction')}, Risk: {txn.get('risk_score', 0)}/100, "
            summary += f"Suspicious: {txn.get('is_suspicious', False)}\n"
        
        return summary
    
    def _build_alert_summary(self, alerts: List[Dict]) -> str:
        """Build summary of alert data."""
        if not alerts:
            return "No alert data available."
        
        # Group by severity
        severity_counts = {}
        for alert in alerts:
            severity = alert.get("severity", "UNKNOWN")
            severity_counts[severity] = severity_counts.get(severity, 0) + 1
        
        summary = f"Alert Summary: {len(alerts)} total alerts\n"
        summary += f"Severity Breakdown: {severity_counts}\n\n"
        
        # Show top alerts
        sorted_alerts = sorted(alerts, key=lambda x: x.get("confidence", 0), reverse=True)[:10]
        summary += "Top Alerts (by confidence):\n"
        for alert in sorted_alerts:
            summary += f"- ID: {alert.get('id')}, Rule: {alert.get('rule_name')}, "
            summary += f"Severity: {alert.get('severity')}, Confidence: {alert.get('confidence', 0)}%\n"
            summary += f"  Description: {alert.get('description', 'N/A')}\n"
        
        return summary
    
    def _build_entity_summary(self, entities: List[Dict]) -> str:
        """Build summary of entity data."""
        if not entities:
            return "No entity data available."
        
        summary = f"Entity Summary: {len(entities)} entities identified\n\n"
        
        # Show high-risk entities
        high_risk = [e for e in entities if e.get("risk_score", 0) >= 50]
        summary += f"High-Risk Entities (risk >= 50): {len(high_risk)}\n"
        for entity in high_risk[:10]:
            summary += f"- ID: {entity.get('id')}, Name: {entity.get('canonical_name')}, "
            summary += f"Type: {entity.get('entity_type')}, Risk: {entity.get('risk_score', 0)}/100\n"
            summary += f"  Transactions: {entity.get('transaction_count', 0)}, "
            summary += f"Total Amount: ₹{entity.get('total_amount', 0):,.2f}\n"
        
        return summary
    
    def _extract_citations(
        self,
        answer: str,
        investigation_data: Dict[str, Any]
    ) -> List[Dict[str, Any]]:
        """Extract citations from the answer based on mentioned IDs."""
        citations = []
        
        # Look for transaction IDs mentioned in answer
        transactions = investigation_data.get("transactions", [])
        for txn in transactions:
            txn_id = str(txn.get("id"))
            if txn_id in answer:
                citations.append({
                    "type": "transaction",
                    "id": txn_id,
                    "reference": f"Transaction {txn_id}: ₹{txn.get('amount', 0):,.2f} on {txn.get('date')}"
                })
        
        # Look for alert IDs mentioned in answer
        alerts = investigation_data.get("alerts", [])
        for alert in alerts:
            alert_id = str(alert.get("id"))
            if alert_id in answer:
                citations.append({
                    "type": "alert",
                    "id": alert_id,
                    "reference": f"Alert {alert_id}: {alert.get('rule_name')} ({alert.get('severity')})"
                })
        
        # Look for entity names mentioned in answer
        entities = investigation_data.get("entities", [])
        for entity in entities:
            entity_name = entity.get("canonical_name")
            if entity_name and entity_name in answer:
                citations.append({
                    "type": "entity",
                    "id": str(entity.get("id")),
                    "reference": f"Entity: {entity_name} ({entity.get('entity_type')})"
                })
        
        return citations
    
    def generate_investigation_summary(
        self,
        investigation_data: Dict[str, Any]
    ) -> str:
        """
        Generate an executive summary of an investigation.
        """
        system_prompt = """You are an AI assistant for financial investigation. Generate a concise, professional executive summary of the investigation based on the provided data.

CRITICAL RULES:
1. Base the summary ONLY on the provided data
2. Highlight key findings, risk factors, and suspicious activities
3. Be factual and objective
4. Do not invent information not present in the data
5. Keep the summary under 500 words"""

        investigation = investigation_data.get("investigation", {})
        transactions = investigation_data.get("transactions", [])
        alerts = investigation_data.get("alerts", [])
        entities = investigation_data.get("entities", [])
        
        user_prompt = f"""
INVESTIGATION DATA:
- Title: {investigation.get('title', 'N/A')}
- Case Reference: {investigation.get('case_reference', 'N/A')}
- Risk Score: {investigation.get('risk_score', 'N/A')}/100
- Total Transactions: {len(transactions)}
- Total Amount: ₹{sum(t.get('amount', 0) for t in transactions):,.2f}
- Suspicious Transactions: {sum(1 for t in transactions if t.get('is_suspicious'))}
- Total Alerts: {len(alerts)}
- Entities Identified: {len(entities)}

KEY ALERTS:
{self._build_alert_summary(alerts)}

Please generate an executive summary of this investigation."""

        try:
            response = self.client.chat.completions.create(
                model=self.model,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt}
                ],
                temperature=0.3,
                max_tokens=800
            )
            
            return response.choices[0].message.content
            
        except Exception as e:
            return f"Error generating summary: {str(e)}"
