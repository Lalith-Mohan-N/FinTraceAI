// FinTraceAI Analysis Utilities — normalization, entity resolution, graph building, chart data

import { runRuleEngine, calculateRiskLevel, categorizeTransaction, extractIdentifiers, getRiskColor, RULE_DEFINITIONS } from './ruleEngine';

// Normalize raw extracted transactions into unified schema
export function normalizeTransactions(rawTxns, statementMeta) {
  if (!rawTxns || !Array.isArray(rawTxns)) return [];
  return rawTxns.map((raw, idx) => {
    const date = normalizeDate(raw.date || raw.txn_date || raw.posting_date || raw['Txn Date'] || raw['Transaction Date']);
    const debit = parseAmount(raw.debit || raw.withdrawal || raw['Withdrawal'] || raw['Dr'] || raw['Debit Amount']);
    const credit = parseAmount(raw.credit || raw.deposit || raw['Deposit'] || raw['Cr'] || raw['Credit Amount']);
    const amount = debit || credit || parseAmount(raw.amount);
    const direction = debit > 0 ? 'DEBIT' : 'CREDIT';
    const balance = parseAmount(raw.balance || raw['Balance'] || raw['Running Balance']);
    const description = raw.description || raw.particulars || raw.narration || raw['Narration'] || raw.details || '';
    const reference = raw.reference || raw['Reference No'] || raw['Chq No'] || raw['Ref No'] || raw.cheque_no || '';
    const time = extractTimeStr(raw.date || raw.time || raw['Value Date']);

    return {
      id: `txn_${idx}`,
      investigation_id: statementMeta.investigation_id,
      statement_id: statementMeta.statement_id,
      account_id: statementMeta.account_number || 'unknown',
      date: date,
      time: time,
      amount: Math.abs(amount || 0),
      direction,
      description: String(description).trim(),
      reference: String(reference || '').trim(),
      balance: balance || 0,
      bank_name: statementMeta.bank_name || '',
      category: categorizeTransaction(description),
      risk_score: 0,
      is_suspicious: false,
      triggered_rules: [],
    };
  }).filter(t => t.date && t.amount > 0);
}

function normalizeDate(dateStr) {
  if (!dateStr) return null;
  if (dateStr instanceof Date) return dateStr.toISOString().split('T')[0];
  const s = String(dateStr).trim();
  // Try DD/MM/YYYY
  const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
  if (dmy) {
    const day = dmy[1].padStart(2, '0');
    const month = dmy[2].padStart(2, '0');
    const year = dmy[3].length === 2 ? '20' + dmy[3] : dmy[3];
    return `${year}-${month}-${day}`;
  }
  // Try MM/DD/YYYY
  const mdy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
  if (mdy) {
    const month = mdy[1].padStart(2, '0');
    const day = mdy[2].padStart(2, '0');
    const year = mdy[3].length === 2 ? '20' + mdy[3] : mdy[3];
    return `${year}-${month}-${day}`;
  }
  // Try ISO
  const iso = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
  if (iso) {
    return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
  }
  // Fallback
  const d = new Date(s);
  if (!isNaN(d)) return d.toISOString().split('T')[0];
  return s;
}

function parseAmount(val) {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  const cleaned = String(val).replace(/[₹,\s]/g, '').replace(/[A-Za-z]/g, '');
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}

function extractTimeStr(dateStr) {
  if (!dateStr) return null;
  const s = String(dateStr);
  if (s.includes('T')) {
    const timePart = s.split('T')[1];
    return timePart.substring(0, 5);
  }
  if (s.match(/\d{2}:\d{2}/)) {
    return s.match(/\d{2}:\d{2}/)[0];
  }
  return null;
}

// Run full analysis pipeline on a set of transactions
export function runFullAnalysis(transactions) {
  const { alerts, txnRiskMap } = runRuleEngine(transactions);

  // Update transaction risk scores
  const analyzedTxns = transactions.map(t => {
    const key = t.id || `${t.date}_${t.amount}`;
    const risk = txnRiskMap[key] || { score: 0, rules: [] };
    return {
      ...t,
      risk_score: Math.min(100, risk.score),
      is_suspicious: risk.score > 0,
      triggered_rules: risk.rules,
    };
  });

  // Entity resolution
  const entities = resolveEntities(analyzedTxns);

  // Calculate investigation-level risk
  const investigationRisk = calculateInvestigationRisk(analyzedTxns, alerts);

  // Build graph data
  const graphData = buildGraphData(analyzedTxns, entities);

  // Generate chart data
  const chartData = generateChartData(analyzedTxns, alerts, entities);

  return { analyzedTxns, alerts, entities, investigationRisk, graphData, chartData };
}

function resolveEntities(transactions) {
  const entityMap = {};
  let entityId = 0;

  transactions.forEach(t => {
    const ids = extractIdentifiers(t.description);
    // Group by UPI
    if (ids.upi) {
      ids.upi.forEach(upi => {
        if (!entityMap[`upi:${upi}`]) {
          entityMap[`upi:${upi}`] = {
            id: `ent_${++entityId}`,
            entity_type: 'upi_id',
            canonical_name: upi,
            alternate_names: [],
            linked_accounts: [],
            identifiers: { upi: upi },
            risk_score: 0,
            transaction_count: 0,
            total_amount: 0,
          };
        }
        const e = entityMap[`upi:${upi}`];
        if (!e.linked_accounts.includes(t.account_id)) e.linked_accounts.push(t.account_id);
        e.transaction_count++;
        e.total_amount += t.amount;
        e.risk_score = Math.max(e.risk_score, t.risk_score);
      });
    }
    // Group by phone
    if (ids.phone) {
      ids.phone.forEach(phone => {
        if (!entityMap[`phone:${phone}`]) {
          entityMap[`phone:${phone}`] = {
            id: `ent_${++entityId}`,
            entity_type: 'phone',
            canonical_name: phone,
            alternate_names: [],
            linked_accounts: [],
            identifiers: { phone: phone },
            risk_score: 0,
            transaction_count: 0,
            total_amount: 0,
          };
        }
        const e = entityMap[`phone:${phone}`];
        if (!e.linked_accounts.includes(t.account_id)) e.linked_accounts.push(t.account_id);
        e.transaction_count++;
        e.total_amount += t.amount;
        e.risk_score = Math.max(e.risk_score, t.risk_score);
      });
    }
    // Account entities
    if (t.account_id && t.account_id !== 'unknown') {
      if (!entityMap[`account:${t.account_id}`]) {
        entityMap[`account:${t.account_id}`] = {
          id: `ent_${++entityId}`,
          entity_type: 'account',
          canonical_name: t.account_id,
          alternate_names: [],
          linked_accounts: [t.account_id],
          identifiers: { account: t.account_id, bank: t.bank_name },
          risk_score: 0,
          transaction_count: 0,
          total_amount: 0,
        };
      }
      const e = entityMap[`account:${t.account_id}`];
      e.transaction_count++;
      e.total_amount += t.amount;
      e.risk_score = Math.max(e.risk_score, t.risk_score);
    }
  });

  return Object.values(entityMap);
}

function calculateInvestigationRisk(transactions, alerts) {
  if (transactions.length === 0) return { score: 0, level: 'low' };
  const avgTxnRisk = transactions.reduce((s, t) => s + t.risk_score, 0) / transactions.length;
  const criticalAlerts = alerts.filter(a => a.severity === 'CRITICAL').length;
  const highAlerts = alerts.filter(a => a.severity === 'HIGH').length;
  const suspiciousRatio = transactions.filter(t => t.is_suspicious).length / transactions.length;
  const score = Math.min(100, Math.round(avgTxnRisk * 0.4 + suspiciousRatio * 100 * 0.3 + Math.min(criticalAlerts * 15 + highAlerts * 5, 100) * 0.3));
  return { score, level: calculateRiskLevel(score) };
}

function buildGraphData(transactions, entities) {
  const nodes = [];
  const edges = [];
  const nodeMap = new Map();

  // Add account nodes
  const accounts = [...new Set(transactions.map(t => t.account_id).filter(Boolean))];
  accounts.forEach(acc => {
    const id = `account:${acc}`;
    nodeMap.set(id, true);
    const accTxns = transactions.filter(t => t.account_id === acc);
    const risk = Math.max(...accTxns.map(t => t.risk_score), 0);
    nodes.push({ id, label: acc, type: 'account', risk, size: Math.min(40, 15 + accTxns.length) });
  });

  // Add entity nodes (UPI, phone)
  entities.forEach(e => {
    if (e.entity_type === 'upi_id' || e.entity_type === 'phone') {
      const id = `${e.entity_type}:${e.canonical_name}`;
      if (!nodeMap.has(id)) {
        nodeMap.set(id, true);
        nodes.push({ id, label: e.canonical_name, type: e.entity_type, risk: e.risk_score, size: 12 });
      }
    }
  });

  // Build edges from transactions
  transactions.forEach(t => {
    const from = `account:${t.account_id}`;
    const ids = extractIdentifiers(t.description);
    if (ids.upi?.[0]) {
      const to = `upi_id:${ids.upi[0]}`;
      if (!edges.find(e => e.source === from && e.target === to)) {
        edges.push({ source: from, target: to, amount: t.amount, direction: t.direction, label: `₹${formatINR(t.amount)}` });
      }
    }
  });

  return { nodes, edges };
}

function generateChartData(transactions, alerts, entities) {
  // 1. Transaction Volume Timeline
  const byDate = {};
  transactions.forEach(t => {
    const d = t.date;
    if (!byDate[d]) byDate[d] = { date: d, debit: 0, credit: 0, count: 0 };
    if (t.direction === 'DEBIT') byDate[d].debit += t.amount;
    else byDate[d].credit += t.amount;
    byDate[d].count++;
  });
  const timelineData = Object.values(byDate).sort((a, b) => a.date.localeCompare(b.date));

  // 2. Risk Distribution
  const riskBuckets = { '0-20': 0, '21-40': 0, '41-60': 0, '61-80': 0, '81-100': 0 };
  transactions.forEach(t => {
    if (t.risk_score <= 20) riskBuckets['0-20']++;
    else if (t.risk_score <= 40) riskBuckets['21-40']++;
    else if (t.risk_score <= 60) riskBuckets['41-60']++;
    else if (t.risk_score <= 80) riskBuckets['61-80']++;
    else riskBuckets['81-100']++;
  });
  const riskDistribution = Object.entries(riskBuckets).map(([range, count]) => ({ range, count }));

  // 3. Top Suspicious Transactions
  const topSuspicious = [...transactions]
    .filter(t => t.is_suspicious)
    .sort((a, b) => b.risk_score - a.risk_score)
    .slice(0, 15)
    .map(t => ({ description: (t.description || '').substring(0, 25), amount: t.amount, risk: t.risk_score }));

  // 4. Category Breakdown
  const catMap = {};
  transactions.forEach(t => {
    catMap[t.category] = (catMap[t.category] || 0) + t.amount;
  });
  const categoryData = Object.entries(catMap).map(([category, amount]) => ({ category, amount }));

  // 5. Hourly Heatmap
  const hourlyData = Array.from({ length: 24 }, (_, h) => ({ hour: h, count: 0, amount: 0 }));
  transactions.forEach(t => {
    const hour = t.time ? parseInt(t.time.split(':')[0], 10) : new Date(t.date).getHours();
    if (hour >= 0 && hour < 24) {
      hourlyData[hour].count++;
      hourlyData[hour].amount += t.amount;
    }
  });

  // 6. Alert Severity Distribution
  const severityMap = { LOW: 0, MEDIUM: 0, HIGH: 0, CRITICAL: 0 };
  alerts.forEach(a => { severityMap[a.severity]++; });
  const alertSeverityData = Object.entries(severityMap).map(([severity, count]) => ({ severity, count }));

  // 7. Rule Frequency
  const ruleFreq = {};
  alerts.forEach(a => {
    ruleFreq[a.rule_name] = (ruleFreq[a.rule_name] || 0) + 1;
  });
  const ruleFreqData = Object.entries(ruleFreq)
    .map(([rule, count]) => ({ rule, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  // 8. Account Risk Comparison
  const accountRiskMap = {};
  transactions.forEach(t => {
    if (!accountRiskMap[t.account_id]) accountRiskMap[t.account_id] = { account: t.account_id, risk: 0, txnCount: 0, amount: 0 };
    accountRiskMap[t.account_id].risk = Math.max(accountRiskMap[t.account_id].risk, t.risk_score);
    accountRiskMap[t.account_id].txnCount++;
    accountRiskMap[t.account_id].amount += t.amount;
  });
  const accountRiskData = Object.values(accountRiskMap).sort((a, b) => b.risk - a.risk);

  return {
    timeline: timelineData,
    riskDistribution,
    topSuspicious,
    categoryData,
    hourly: hourlyData,
    alertSeverity: alertSeverityData,
    ruleFrequency: ruleFreqData,
    accountRisk: accountRiskData,
  };
}

export function formatINR(amount) {
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.abs(amount || 0));
}

export function formatINRShort(amount) {
  const abs = Math.abs(amount || 0);
  if (abs >= 10000000) return `₹${(abs / 10000000).toFixed(2)}Cr`;
  if (abs >= 100000) return `₹${(abs / 100000).toFixed(2)}L`;
  if (abs >= 1000) return `₹${(abs / 1000).toFixed(1)}K`;
  return `₹${abs}`;
}

export function getSeverityColor(severity) {
  const colors = { LOW: '#10B981', MEDIUM: '#F59E0B', HIGH: '#F97316', CRITICAL: '#EF4444' };
  return colors[severity] || '#94A3B8';
}

export function getRuleDefinitions() {
  return RULE_DEFINITIONS;
}