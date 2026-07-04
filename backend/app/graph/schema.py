from app.core.neo4j_db import get_neo4j_session


class GraphSchema:
    """Neo4j graph schema management."""
    
    @staticmethod
    def create_constraints():
        """Create unique constraints for graph nodes."""
        session = get_neo4j_session()
        
        constraints = [
            # Account constraints
            "CREATE CONSTRAINT account_id_unique IF NOT EXISTS FOR (a:Account) REQUIRE a.account_id IS UNIQUE",
            
            # Entity constraints
            "CREATE CONSTRAINT entity_id_unique IF NOT EXISTS FOR (e:Entity) REQUIRE e.entity_id IS UNIQUE",
            
            # Transaction constraints
            "CREATE CONSTRAINT transaction_id_unique IF NOT EXISTS FOR (t:Transaction) REQUIRE t.transaction_id IS UNIQUE",
            
            # Investigation constraints
            "CREATE CONSTRAINT investigation_id_unique IF NOT EXISTS FOR (i:Investigation) REQUIRE i.investigation_id IS UNIQUE",
        ]
        
        for constraint in constraints:
            try:
                session.run(constraint)
            except Exception as e:
                print(f"Constraint creation warning: {e}")
        
        session.close()
    
    @staticmethod
    def create_indexes():
        """Create indexes for common queries."""
        session = get_neo4j_session()
        
        indexes = [
            # Account indexes
            "CREATE INDEX account_bank_name IF NOT EXISTS FOR (a:Account) ON (a.bank_name)",
            "CREATE INDEX account_holder IF NOT EXISTS FOR (a:Account) ON (a.account_holder)",
            
            # Entity indexes
            "CREATE INDEX entity_name IF NOT EXISTS FOR (e:Entity) ON (e.name)",
            "CREATE INDEX entity_type IF NOT EXISTS FOR (e:Entity) ON (e.entity_type)",
            
            # Transaction indexes
            "CREATE INDEX transaction_date IF NOT EXISTS FOR (t:Transaction) ON (t.date)",
            "CREATE INDEX transaction_amount IF NOT EXISTS FOR (t:Transaction) ON (t.amount)",
            "CREATE INDEX transaction_direction IF NOT EXISTS FOR (t:Transaction) ON (t.direction)",
        ]
        
        for index in indexes:
            try:
                session.run(index)
            except Exception as e:
                print(f"Index creation warning: {e}")
        
        session.close()
    
    @staticmethod
    def initialize_schema():
        """Initialize complete graph schema."""
        GraphSchema.create_constraints()
        GraphSchema.create_indexes()


# Node and Relationship Labels
class NodeLabels:
    ACCOUNT = "Account"
    ENTITY = "Entity"
    TRANSACTION = "Transaction"
    INVESTIGATION = "Investigation"


class RelationshipTypes:
    # Account relationships
    OWNS = "OWNS"
    OPERATED_BY = "OPERATED_BY"
    
    # Transaction relationships
    TRANSFERRED_TO = "TRANSFERRED_TO"
    TRANSFERRED_FROM = "TRANSFERRED_FROM"
    LINKED_TO = "LINKED_TO"
    
    # Entity relationships
    CONNECTED_TO = "CONNECTED_TO"
    SAME_AS = "SAME_AS"
    RELATED_TO = "RELATED_TO"
    
    # Investigation relationships
    CONTAINS = "CONTAINS"
    ANALYZES = "ANALYZES"
