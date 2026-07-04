import re
from typing import List, Dict, Any, Optional, Set
from collections import defaultdict
from app.models.transaction import Transaction
from app.models.entity import InvestigationEntity, InvestigationEntityCreate


class EntityResolutionEngine:
    """Engine for resolving entities from transaction data."""
    
    def __init__(self):
        # Patterns for extracting identifiers
        self.upi_pattern = re.compile(r'[a-zA-Z0-9.\-_]{2,}@[a-zA-Z]{2,}')
        self.phone_pattern = re.compile(r'[+]?[0-9]{10,15}')
        self.email_pattern = re.compile(r'[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}')
        self.account_pattern = re.compile(r'[A-Z]{4}[0-9A-Z]{10,16}')  # IFSC-like pattern
        self.aadhaar_pattern = re.compile(r'[0-9]{12}')
        self.pan_pattern = re.compile(r'[A-Z]{5}[0-9]{4}[A-Z]{1}')
    
    def extract_identifiers(self, text: str) -> Dict[str, List[str]]:
        """Extract various identifiers from text."""
        if not text:
            return {}
        
        identifiers = {
            "upi_ids": list(set(self.upi_pattern.findall(text))),
            "phone_numbers": list(set(self.phone_pattern.findall(text))),
            "emails": list(set(self.email_pattern.findall(text))),
            "account_numbers": list(set(self.account_pattern.findall(text))),
            "aadhaar_numbers": list(set(self.aadhaar_pattern.findall(text))),
            "pan_numbers": list(set(self.pan_pattern.findall(text))),
        }
        
        return identifiers
    
    def resolve_entities(
        self, 
        transactions: List[Transaction],
        investigation_id: int
    ) -> List[InvestigationEntityCreate]:
        """
        Resolve entities from transactions in an investigation.
        Returns list of InvestigationEntityCreate objects.
        """
        # Collect all identifiers from transactions
        entity_data: Dict[str, Dict[str, Any]] = {}
        
        for txn in transactions:
            # Extract identifiers from description
            identifiers = self.extract_identifiers(txn.description)
            
            # Also extract from counterparty if available
            if txn.counterparty:
                counterparty_ids = self.extract_identifiers(txn.counterparty)
                for key, values in counterparty_ids.items():
                    identifiers[key].extend(values)
            
            # Group by identifier type
            for id_type, id_list in identifiers.items():
                for identifier in id_list:
                    if identifier not in entity_data:
                        entity_data[identifier] = {
                            "type": self._map_id_type_to_entity_type(id_type),
                            "identifiers": {id_type: []},
                            "accounts": set(),
                            "total_amount": 0.0,
                            "transaction_count": 0
                        }
                    
                    entity_data[identifier]["identifiers"][id_type].append(identifier)
                    entity_data[identifier]["transaction_count"] += 1
                    entity_data[identifier]["total_amount"] += txn.amount
                    
                    if txn.account_id:
                        entity_data[identifier]["accounts"].add(txn.account_id)
        
        # Convert to InvestigationEntityCreate objects
        entities = []
        for identifier, data in entity_data.items():
            entity_create = InvestigationEntityCreate(
                investigation_id=investigation_id,
                canonical_name=self._generate_canonical_name(identifier, data),
                entity_type=data["type"],
                linked_accounts=list(data["accounts"]) if data["accounts"] else None,
                linked_upi_ids=data["identifiers"].get("upi_ids", []) or None,
                linked_phones=data["identifiers"].get("phone_numbers", []) or None,
                linked_emails=data["identifiers"].get("emails", []) or None
            )
            entities.append(entity_create)
        
        return entities
    
    def _map_id_type_to_entity_type(self, id_type: str) -> str:
        """Map identifier type to entity type."""
        mapping = {
            "upi_ids": "upi",
            "phone_numbers": "phone",
            "emails": "email",
            "account_numbers": "account",
            "aadhaar_numbers": "individual",
            "pan_numbers": "individual"
        }
        return mapping.get(id_type, "unknown")
    
    def _generate_canonical_name(self, identifier: str, data: Dict[str, Any]) -> str:
        """Generate a canonical name for an entity."""
        # Use the primary identifier as the name
        if "@" in identifier:  # UPI ID
            return identifier
        elif "@" in identifier and "." in identifier:  # Email
            return identifier.split("@")[0]
        elif identifier.isdigit() and len(identifier) == 10:  # Phone
            return f"Phone-{identifier[-4:]}"
        elif identifier.isdigit() and len(identifier) == 12:  # Aadhaar
            return f"Aadhaar-{identifier[-4:]}"
        elif re.match(r'^[A-Z]{5}[0-9]{4}[A-Z]{1}$', identifier):  # PAN
            return f"PAN-{identifier[:5]}"
        else:
            return identifier[:20]  # Truncate if too long
    
    def merge_similar_entities(
        self, 
        entities: List[InvestigationEntity]
    ) -> List[InvestigationEntity]:
        """
        Merge entities that likely represent the same real-world entity.
        Uses fuzzy matching on identifiers.
        """
        # Group entities by similarity
        merged: Dict[str, InvestigationEntity] = {}
        
        for entity in entities:
            # Create a key for grouping
            key = self._create_entity_key(entity)
            
            if key in merged:
                # Merge with existing entity
                existing = merged[key]
                self._merge_entity_data(existing, entity)
            else:
                merged[key] = entity
        
        return list(merged.values())
    
    def _create_entity_key(self, entity: InvestigationEntity) -> str:
        """Create a key for entity grouping."""
        # Use phone numbers as primary key if available
        if entity.linked_phones:
            return f"phone_{entity.linked_phones[0]}"
        
        # Use emails as secondary key
        if entity.linked_emails:
            return f"email_{entity.linked_emails[0]}"
        
        # Use UPI IDs as tertiary key
        if entity.linked_upi_ids:
            return f"upi_{entity.linked_upi_ids[0]}"
        
        # Use account numbers as fallback
        if entity.linked_accounts:
            return f"account_{entity.linked_accounts[0]}"
        
        # Use canonical name as last resort
        return f"name_{entity.canonical_name}"
    
    def _merge_entity_data(
        self, 
        target: InvestigationEntity, 
        source: InvestigationEntity
    ):
        """Merge data from source entity into target entity."""
        # Merge linked accounts
        if target.linked_accounts and source.linked_accounts:
            target.linked_accounts = list(set(target.linked_accounts + source.linked_accounts))
        elif source.linked_accounts:
            target.linked_accounts = source.linked_accounts
        
        # Merge UPI IDs
        if target.linked_upi_ids and source.linked_upi_ids:
            target.linked_upi_ids = list(set(target.linked_upi_ids + source.linked_upi_ids))
        elif source.linked_upi_ids:
            target.linked_upi_ids = source.linked_upi_ids
        
        # Merge phone numbers
        if target.linked_phones and source.linked_phones:
            target.linked_phones = list(set(target.linked_phones + source.linked_phones))
        elif source.linked_phones:
            target.linked_phones = source.linked_phones
        
        # Merge emails
        if target.linked_emails and source.linked_emails:
            target.linked_emails = list(set(target.linked_emails + source.linked_emails))
        elif source.linked_emails:
            target.linked_emails = source.linked_emails
        
        # Aggregate statistics
        target.transaction_count += source.transaction_count
        target.total_amount += source.total_amount
        
        # Update canonical name if source has more complete data
        if len(source.canonical_name) > len(target.canonical_name):
            target.canonical_name = source.canonical_name
    
    def calculate_entity_relationships(
        self, 
        entities: List[InvestigationEntity],
        transactions: List[Transaction]
    ) -> Dict[str, List[str]]:
        """
        Calculate relationships between entities based on shared transactions.
        Returns dict mapping entity_id to list of related entity_ids.
        """
        entity_relationships: Dict[str, List[str]] = defaultdict(list)
        
        # Build entity-to-accounts mapping
        entity_accounts: Dict[int, Set[str]] = {}
        for entity in entities:
            entity_accounts[entity.id] = set(entity.linked_accounts or [])
        
        # Find entities that share accounts
        for i, entity1 in enumerate(entities):
            for entity2 in entities[i+1:]:
                # Check if they share any accounts
                shared_accounts = entity_accounts[entity1.id] & entity_accounts[entity2.id]
                if shared_accounts:
                    entity_relationships[str(entity1.id)].append(str(entity2.id))
                    entity_relationships[str(entity2.id)].append(str(entity1.id))
        
        return dict(entity_relationships)
