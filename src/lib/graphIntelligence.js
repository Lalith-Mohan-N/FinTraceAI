/**
 * FinTraceAI — Graph Intelligence Engine
 * Analyses the fund-flow graph to detect network-level patterns:
 *   - Node centrality (who is most connected)
 *   - Collector nodes (high in-degree, low unique sources diversity)
 *   - Distributor nodes (high out-degree, many recipients)
 *   - Pure intermediary nodes (high in + high out, low net retention)
 *   - Isolated circular subgraphs
 * All logic is deterministic — derived from actual transaction data only.
 */

import { extractIdentifiers } from './ruleEngine';
import { formatINR } from './analysisUtils';

/**
 * Build a directed weighted graph from normalized transactions.
 * Nodes = accounts / UPI IDs / phones found in narrations.
 * Edges = transfer from account A to identified recipient B.
 */
export function buildTransferGraph(transactions) {
  const nodes = {};   // id → { id, label, type, totalIn, totalOut, txnCount, riskScore }
  const edges = {};   // `from|to` → { from, to, amount, count, transactions[] }

  function ensureNode(id, type = 'account', label = null) {
    if (!nodes[id]) {
      nodes[id] = {
        id, label: label || id, type,
        totalIn: 0, totalOut: 0, txnCount: 0, riskScore: 0,
        inDegree: 0, outDegree: 0,
      };
    }
    return nodes[id];
  }

  function addEdge(from, to, amount, txn) {
    const key = `${from}|${to}`;
    if (!edges[key]) {
      edges[key] = { from, to, amount: 0, count: 0, transactions: [] };
    }
    edges[key].amount += amount;
    edges[key].count++;
    edges[key].transactions.push(txn.id);
  }

  transactions.forEach(t => {
    const fromNode = ensureNode(t.account_id, 'account', t.account_id);
    fromNode.txnCount++;
    fromNode.riskScore = Math.max(fromNode.riskScore, t.risk_score || 0);

    if (t.direction === 'CREDIT') {
      fromNode.totalIn += t.amount;
    } else {
      fromNode.totalOut += t.amount;
    }

    // Extract recipients from narration
    if (t.direction === 'DEBIT') {
      const ids = extractIdentifiers(t.description);
      const recipients = [
        ...(ids.upi  || []).map(u => ({ id: `upi:${u}`,   label: u,     type: 'upi' })),
        ...(ids.phone|| []).map(p => ({ id: `ph:${p}`,    label: p,     type: 'phone' })),
        ...(ids.account || []).map(a => ({ id: a,          label: a,     type: 'account' })),
      ];

      recipients.forEach(({ id: toId, label, type }) => {
        const toNode = ensureNode(toId, type, label);
        toNode.totalIn += t.amount;
        addEdge(t.account_id, toId, t.amount, t);
      });
    }
  });

  // Compute in/out degree for each node from edges
  Object.values(edges).forEach(e => {
    if (nodes[e.from]) nodes[e.from].outDegree++;
    if (nodes[e.to])   nodes[e.to].inDegree++;
  });

  return {
    nodes: Object.values(nodes),
    edges: Object.values(edges),
  };
}

/**
 * Run graph intelligence analysis on a built transfer graph.
 * Returns: node classifications, centrality scores, cycle hints.
 */
export function analyzeGraph(graph, transactions) {
  const { nodes, edges } = graph;
  const findings = [];
  const nodeInsights = {};

  nodes.forEach(n => {
    const netFlow = n.totalIn - n.totalOut;
    const totalFlow = n.totalIn + n.totalOut;
    const retentionRatio = totalFlow > 0 ? n.totalIn / totalFlow : 0;
    const passThruRatio  = totalFlow > 0 ? Math.min(n.totalIn, n.totalOut) / (totalFlow / 2) : 0;

    let role = 'normal';
    let roleLabel = 'Normal Account';
    let roleColor = '#94A3B8';

    if (n.inDegree >= 5 && n.outDegree >= 5 && passThruRatio > 0.7) {
      role = 'intermediary';
      roleLabel = 'Pure Intermediary (Pass-Through)';
      roleColor = '#EF4444';
    } else if (n.inDegree >= 4 && n.outDegree <= 1 && n.totalIn > 100000) {
      role = 'collector';
      roleLabel = 'Collection / Funnel Account';
      roleColor = '#F97316';
    } else if (n.outDegree >= 4 && n.inDegree <= 2 && n.totalOut > 100000) {
      role = 'distributor';
      roleLabel = 'Distribution / Fan-Out Account';
      roleColor = '#F59E0B';
    } else if (n.riskScore >= 50) {
      role = 'risky';
      roleLabel = 'High-Risk Account';
      roleColor = '#EF4444';
    } else if (netFlow > 500000) {
      role = 'accumulator';
      roleLabel = 'Accumulator (Net receiver)';
      roleColor = '#A78BFA';
    }

    // Centrality score = normalized (inDegree + outDegree)
    const maxDegree = Math.max(...nodes.map(x => x.inDegree + x.outDegree), 1);
    const centrality = Math.round(((n.inDegree + n.outDegree) / maxDegree) * 100);

    nodeInsights[n.id] = {
      ...n,
      role,
      roleLabel,
      roleColor,
      centrality,
      netFlow,
      passThruRatio: Math.round(passThruRatio * 100),
    };

    // Flag high-centrality suspicious actors
    if (centrality >= 80 && role !== 'normal') {
      findings.push({
        type: 'high_centrality',
        severity: 'HIGH',
        title: `High-Centrality ${roleLabel}`,
        detail: `Account ${n.label} is the most connected node (centrality ${centrality}/100): ` +
          `${n.inDegree} incoming + ${n.outDegree} outgoing edges, ₹${formatINR(n.totalIn)} in / ₹${formatINR(n.totalOut)} out`,
        account: n.label,
      });
    }
  });

  // Top 5 nodes by total flow volume
  const topByVolume = [...Object.values(nodeInsights)]
    .sort((a, b) => (b.totalIn + b.totalOut) - (a.totalIn + a.totalOut))
    .slice(0, 5);

  // Top 5 by centrality
  const topByCentrality = [...Object.values(nodeInsights)]
    .sort((a, b) => b.centrality - a.centrality)
    .slice(0, 5);

  // Detect possible circular subgraphs (simple: edge A→B and edge B→A both exist)
  const circularPairs = [];
  const edgeSet = new Set(edges.map(e => `${e.from}|${e.to}`));
  edges.forEach(e => {
    const reverseKey = `${e.to}|${e.from}`;
    if (edgeSet.has(reverseKey) && e.from < e.to) { // avoid duplicates
      circularPairs.push({
        a: e.from, b: e.to,
        aToB: e.amount,
        bToA: edges.find(x => x.from === e.to && x.to === e.from)?.amount || 0,
      });
    }
  });

  if (circularPairs.length > 0) {
    findings.push({
      type: 'circular_pair',
      severity: 'CRITICAL',
      title: `${circularPairs.length} Bidirectional Money Flows Detected`,
      detail: `Funds flow in both directions between ${circularPairs.length} account pair(s). ` +
        `Strongest: ${circularPairs[0].a} ↔ ${circularPairs[0].b} ` +
        `(₹${formatINR(circularPairs[0].aToB)} / ₹${formatINR(circularPairs[0].bToA)})`,
      pairs: circularPairs,
    });
  }

  return {
    nodeInsights: Object.values(nodeInsights),
    findings,
    topByVolume,
    topByCentrality,
    circularPairs,
    summary: {
      totalNodes: nodes.length,
      totalEdges: edges.length,
      intermediaryNodes: Object.values(nodeInsights).filter(n => n.role === 'intermediary').length,
      collectorNodes:   Object.values(nodeInsights).filter(n => n.role === 'collector').length,
      distributorNodes: Object.values(nodeInsights).filter(n => n.role === 'distributor').length,
      circularPairsCount: circularPairs.length,
    },
  };
}

/**
 * Build layout positions for visualization (force-directed approximation).
 * Returns nodes with x,y coordinates placed in a circle with clusters.
 */
export function layoutGraph(nodes, edges, width = 600, height = 450) {
  if (nodes.length === 0) return [];
  
  const cx = width / 2;
  const cy = height / 2;
  
  // Initialize nodes randomly near the center
  const layoutNodes = nodes.map(n => ({
    ...n,
    x: cx + (Math.random() - 0.5) * 50,
    y: cy + (Math.random() - 0.5) * 50,
    vx: 0,
    vy: 0
  }));
  
  // Simple force-directed layout (Fruchterman-Reingold inspired)
  const iterations = 80;
  const k = Math.sqrt((width * height) / layoutNodes.length); // Optimal distance
  const temperature = width / 10;
  
  for (let iter = 0; iter < iterations; iter++) {
    const t = temperature * (1 - iter / iterations);
    
    // Repulsive forces (all nodes push each other away)
    for (let i = 0; i < layoutNodes.length; i++) {
      for (let j = i + 1; j < layoutNodes.length; j++) {
        const u = layoutNodes[i];
        const v = layoutNodes[j];
        const dx = u.x - v.x;
        const dy = u.y - v.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const force = (k * k) / dist;
        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;
        
        u.vx += fx;
        u.vy += fy;
        v.vx -= fx;
        v.vy -= fy;
      }
    }
    
    // Attractive forces (edges pull connected nodes together)
    edges.forEach(e => {
      const u = layoutNodes.find(n => n.id === e.from);
      const v = layoutNodes.find(n => n.id === e.to);
      if (!u || !v) return;
      
      const dx = v.x - u.x;
      const dy = v.y - u.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const force = (dist * dist) / k;
      const fx = (dx / dist) * force;
      const fy = (dy / dist) * force;
      
      u.vx += fx;
      u.vy += fy;
      v.vx -= fx;
      v.vy -= fy;
    });
    
    // Gravity (pull towards center to prevent flying away)
    layoutNodes.forEach(n => {
      const dx = cx - n.x;
      const dy = cy - n.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      // High centrality nodes are pulled more strongly to the center
      const pull = (n.centrality || 0) > 10 ? 0.05 : 0.01;
      n.vx += dx * pull;
      n.vy += dy * pull;
    });
    
    // Update positions and constrain to bounding box
    layoutNodes.forEach(n => {
      const vDist = Math.sqrt(n.vx * n.vx + n.vy * n.vy) || 1;
      const vLimit = Math.min(vDist, t);
      
      n.x += (n.vx / vDist) * vLimit;
      n.y += (n.vy / vDist) * vLimit;
      
      // Keep within bounds with padding
      n.x = Math.max(30, Math.min(width - 30, n.x));
      n.y = Math.max(30, Math.min(height - 30, n.y));
      
      // Dampen velocity for next iteration
      n.vx = 0;
      n.vy = 0;
    });
  }
  
  return layoutNodes;
}
