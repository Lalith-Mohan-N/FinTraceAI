from neo4j import GraphDatabase
from app.core.config import settings

class Neo4jConnection:
    """Neo4j database connection manager."""
    
    def __init__(self):
        self.driver = None
        
    def connect(self):
        """Establish connection to Neo4j."""
        if not self.driver:
            self.driver = GraphDatabase.driver(
                settings.NEO4J_URI,
                auth=(settings.NEO4J_USER, settings.NEO4J_PASSWORD)
            )
        return self.driver
    
    def close(self):
        """Close Neo4j connection."""
        if self.driver:
            self.driver.close()
            self.driver = None
    
    def get_session(self):
        """Get Neo4j session."""
        if not self.driver:
            self.connect()
        return self.driver.session()


# Global Neo4j connection instance
neo4j_conn = Neo4jConnection()


def get_neo4j_session():
    """Get Neo4j session for dependency injection."""
    return neo4j_conn.get_session()
