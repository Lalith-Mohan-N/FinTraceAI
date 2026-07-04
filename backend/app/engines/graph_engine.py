from typing import List, Dict, Any, Optional
from app.core.neo4j_db import get_neo4j_session
from app.graph.schema import NodeLabels, RelationshipTypes
from app.models.transaction import Transaction
from app.models.entity import InvestigationEntity
import networkx as nx


class GraphIntelligenceEngine:
    """Engine for building and analyzing financial relationship graphs."""
    
    def __init__(self):
        self.session = None
    
    def _get_session(self):
        """Get Neo4j session."""
        if not self.session:
            self.session = get_neo4j_session()
        return self.session
    
    def build_investigation_graph(
        self, 
        investigation_id: int,
        transactions: List[Transaction],
        entities: List[InvestigationEntity]
    ) -> Dict[str, Any]:
        """
        Build a graph for an investigation in Neo4j.
        Returns statistics about the built graph.
        """
        session = self._get_session()
        
        # Clear existing graph for this investigation
        self._clear_investigation_graph(session, investigation_id)
        
        # Create investigation node
        session.run(
            """
            CREATE (i:Investigation {
                investigation_id: $investigation_id,
                created_at: datetime()
            })
            """,
            investigation_id=investigation_id
        )
        
        # Create account nodes
        account_nodes = set()
        for txn in transactions:
            if txn.account_id and txn.account_id not in account_nodes:
                session.run(
                    """
                    CREATE (a:Account {
                        account_id: $account_id,
                        investigation_id: $investigation_id,
                        created_at: datetime()
                    })
                    """,
                    account_id=txn.account_id,
                    investigation_id=investigation_id
                )
                account_nodes.add(txn.account_id)
        
        # Create entity nodes
        for entity in entities:
            session.run(
                """
                CREATE (e:Entity {
                    entity_id: $entity_id,
                    canonical_name: $canonical_name,
                    entity_type: $entity_type,
                    investigation_id: $investigation_id,
                    risk_score: $risk_score,
                    created_at: datetime()
                })
                """,
                entity_id=entity.id,
                canonical_name=entity.canonical_name,
                entity_type=entity.entity_type,
                investigation_id=investigation_id,
                risk_score=entity.risk_score
            )
        
        # Create transaction nodes and relationships
        for txn in transactions:
            # Create transaction node
            session.run(
                """
                CREATE (t:Transaction {
                    transaction_id: $transaction_id,
                    investigation_id: $investigation_id,
                    date: $date,
                    amount: $amount,
                    direction: $direction,
                    description: $description,
                    risk_score: $risk_score,
                    is_suspicious: $is_suspicious,
                    created_at: datetime()
                })
                """,
                transaction_id=txn.id,
                investigation_id=investigation_id,
                date=txn.date,
                amount=txn.amount,
                direction=txn.direction,
                description=txn.description,
                risk_score=txn.risk_score,
                is_suspicious=txn.is_suspicious
            )
            
            # Link transaction to account
            if txn.account_id:
                session.run(
                    """
                    MATCH (a:Account {account_id: $account_id})
                    MATCH (t:Transaction {transaction_id: $transaction_id})
                    CREATE (a)-[:PERFORMED]->(t)
                    """,
                    account_id=txn.account_id,
                    transaction_id=txn.id
                )
            
            # Link transaction to counterparty
            if txn.counterparty:
                # Create counterparty node if it doesn't exist
                session.run(
                    """
                    MERGE (c:Counterparty {name: $counterparty})
                    SET c.investigation_id = $investigation_id
                    """,
                    counterparty=txn.counterparty,
                    investigation_id=investigation_id
                )
                
                # Create relationship based on direction
                rel_type = "TRANSFERRED_TO" if txn.direction == "DEBIT" else "RECEIVED_FROM"
                session.run(
                    """
                    MATCH (t:Transaction {transaction_id: $transaction_id})
                    MATCH (c:Counterparty {name: $counterparty})
                    CREATE (t)-[:%s {amount: $amount, date: $date}]->(c)
                    """ % rel_type,
                    transaction_id=txn.id,
                    counterparty=txn.counterparty,
                    amount=txn.amount,
                    date=txn.date
                )
        
        # Link entities to accounts
        for entity in entities:
            if entity.linked_accounts:
                for account_id in entity.linked_accounts:
                    session.run(
                        """
                        MATCH (e:Entity {entity_id: $entity_id})
                        MATCH (a:Account {account_id: $account_id})
                        CREATE (e)-[:OWNS]->(a)
                        """,
                        entity_id=entity.id,
                        account_id=account_id
                    )
        
        # Link investigation to all nodes
        session.run(
            """
            MATCH (i:Investigation {investigation_id: $investigation_id})
            MATCH (a:Account {investigation_id: $investigation_id})
            CREATE (i)-[:CONTAINS]->(a)
            """,
            investigation_id=investigation_id
        )
        
        session.close()
        
        return {
            "accounts": len(account_nodes),
            "entities": len(entities),
            "transactions": len(transactions)
        }
    
    def _clear_investigation_graph(self, session, investigation_id: int):
        """Clear existing graph data for an investigation."""
        session.run(
            """
            MATCH (n {investigation_id: $investigation_id})
            DETACH DELETE n
            """,
            investigation_id=investigation_id
        )
    
    def detect_circular_flows(
        self, 
        investigation_id: int,
        max_cycle_length: int = 5
    ) -> List[Dict[str, Any]]:
        """
        Detect circular fund flow patterns in the graph.
        Returns list of detected cycles with details.
        """
        session = self._get_session()
        
        # Use Neo4j to detect cycles
        result = session.run(
            """
            MATCH path = (a:Account)-[:PERFORMED]->(t:Transaction)-[:TRANSFERRED_TO]->(c:Counterparty)-[:RECEIVED_FROM]->t2:Transaction
            WHERE t.investigation_id = $investigation_id
            AND t2.investigation_id = $investigation_id
            AND a.account_id IN [node IN nodes(path) WHERE node:Account | node.account_id]
            RETURN path, length(path) as cycle_length
            LIMIT 100
            """,
            investigation_id=investigation_id
        )
        
        cycles = []
        for record in result:
            path = record["path"]
            cycles.append({
                "cycle_length": record["cycle_length"],
                "nodes": [node.get("account_id", node.get("name", "unknown")) for node in path.nodes],
                "total_amount": sum(rel.get("amount", 0) for rel in path.relationships)
            })
        
        session.close()
        return cycles
    
    def calculate_centrality_metrics(
        self, 
        investigation_id: int
    ) -> Dict[str, Dict[str, float]]:
        """
        Calculate centrality metrics for nodes in the graph.
        Returns dict mapping node_id to centrality metrics.
        """
        session = self._get_session()
        
        # Build NetworkX graph for centrality calculations
        result = session.run(
            """
            MATCH (a:Account {investigation_id: $investigation_id})
            OPTIONAL MATCH (a)-[r:PERFORMED]->(t:Transaction)
            RETURN a.account_id as account_id, 
                   t.transaction_id as transaction_id,
                   t.amount as amount
            """,
            investigation_id=investigation_id
        )
        
        # Create NetworkX graph
        G = nx.DiGraph()
        
        for record in result:
            account_id = record["account_id"]
            if account_id:
                G.add_node(account_id)
        
        # Add edges based on transactions
        result = session.run(
            """
            MATCH (t:Transaction {investigation_id: $investigation_id})
            MATCH (a:Account)-[:PERFORMED]->(t)
            OPTIONAL MATCH (t)-[:TRANSFERRED_TO]->(c:Counterparty)
            RETURN a.account_id as from_account, 
                   c.name as to_counterparty,
                   t.amount as amount
            """,
            investigation_id=investigation_id
        )
        
        for record in result:
            from_account = record["from_account"]
            to_counterparty = record["to_counterparty"]
            amount = record["amount"]
            
            if from_account and to_counterparty:
                if G.has_edge(from_account, to_counterparty):
                    G[from_account][to_counterparty]["weight"] += amount
                else:
                    G.add_edge(from_account, to_counterparty, weight=amount)
        
        session.close()
        
        # Calculate centrality metrics
        centrality_metrics = {}
        
        if G.number_of_nodes() > 0:
            try:
                degree_centrality = nx.degree_centrality(G)
                betweenness_centrality = nx.betweenness_centrality(G)
                closeness_centrality = nx.closeness_centrality(G)
                
                for node in G.nodes():
                    centrality_metrics[node] = {
                        "degree_centrality": degree_centrality.get(node, 0),
                        "betweenness_centrality": betweenness_centrality.get(node, 0),
                        "closeness_centrality": closeness_centrality.get(node, 0)
                    }
            except Exception as e:
                print(f"Centrality calculation error: {e}")
        
        return centrality_metrics
    
    def get_graph_data_for_frontend(
        self, 
        investigation_id: int
    ) -> Dict[str, Any]:
        """
        Get graph data formatted for frontend visualization.
        Returns nodes and edges in a format suitable for graph libraries.
        """
        session = self._get_session()
        
        # Get nodes
        nodes_result = session.run(
            """
            MATCH (n {investigation_id: $investigation_id})
            RETURN n
            """,
            investigation_id=investigation_id
        )
        
        nodes = []
        for record in nodes_result:
            node = record["n"]
            nodes.append({
                "id": node.get("account_id") or node.get("entity_id") or node.get("transaction_id") or str(node.element_id),
                "label": node.get("account_id") or node.get("canonical_name") or node.get("name") or "Unknown",
                "type": list(node.labels)[0] if node.labels else "Unknown",
                "risk_score": node.get("risk_score", 0)
            })
        
        # Get edges
        edges_result = session.run(
            """
            MATCH (n1 {investigation_id: $investigation_id})-[r]->(n2 {investigation_id: $investigation_id})
            RETURN n1, type(r) as relationship_type, n2, r
            """,
            investigation_id=investigation_id
        )
        
        edges = []
        for record in edges_result:
            n1 = record["n1"]
            n2 = record["n2"]
            rel = record["r"]
            
            source_id = n1.get("account_id") or n1.get("entity_id") or n1.get("transaction_id") or str(n1.element_id)
            target_id = n2.get("account_id") or n2.get("entity_id") or n2.get("transaction_id") or str(n2.element_id)
            
            edges.append({
                "source": source_id,
                "target": target_id,
                "relationship": record["relationship_type"],
                "amount": rel.get("amount", 0)
            })
        
        session.close()
        
        return {
            "nodes": nodes,
            "edges": edges,
            "node_count": len(nodes),
            "edge_count": len(edges)
        }
    
    def identify_high_risk_paths(
        self, 
        investigation_id: int,
        min_risk_score: int = 50
    ) -> List[Dict[str, Any]]:
        """
        Identify high-risk paths in the graph.
        Returns list of paths with cumulative risk scores.
        """
        session = self._get_session()
        
        result = session.run(
            """
            MATCH path = (a:Account {investigation_id: $investigation_id})-[:PERFORMED]->(t:Transaction)-[:TRANSFERRED_TO]->(c:Counterparty)
            WHERE t.risk_score >= $min_risk_score
            RETURN path, 
                   a.account_id as start_account,
                   c.name as end_counterparty,
                   t.risk_score as risk_score,
                   t.amount as amount
            ORDER BY t.risk_score DESC
            LIMIT 50
            """,
            investigation_id=investigation_id,
            min_risk_score=min_risk_score
        )
        
        paths = []
        for record in result:
            paths.append({
                "start_account": record["start_account"],
                "end_counterparty": record["end_counterparty"],
                "risk_score": record["risk_score"],
                "amount": record["amount"]
            })
        
        session.close()
        return paths
