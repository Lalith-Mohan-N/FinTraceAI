// FinTraceAI Rule Engine — 100% deterministic, rule-based financial analysis
// No AI, no hallucination. Every alert is backed by evidence from actual transaction data.

export const RULE_DEFINITIONS = {
  largeAmount:      { id: 'R001', name: 'Large Amount Transaction',        category: 'transaction', severity: 'HIGH',     weight: 20, description: 'Transaction exceeds large amount threshold' },
  roundAmount:      { id: 'R002', name: 'Round Amount Transfer',           category: 'transaction', severity: 'MEDIUM',   weight: 12, description: 'Amount is a round number (ends in 000)' },
  rapidTransfer:    { id: 'R003', name: 'Rapid Transfer Activity',         category: 'transaction', severity: 'HIGH',     weight: 22, description: 'Multiple transfers within 24 hours from same account' },
  oddHour:          { id: 'R004', name: 'Odd Hour Transaction',             category: 'transaction', severity: 'MEDIUM',   weight: 12, description: 'Transaction between 23:00 and 05:00' },
  duplicatePayment: { id: 'R005', name: 'Duplicate Payment',               category: 'transaction', severity: 'MEDIUM',   weight: 10, description: 'Same amount and description within 48 hours' },
  dormantActivity:  { id: 'R006', name: 'Dormant Account Reactivation',     category: 'account',     severity: 'HIGH',     weight: 25, description: 'Account inactive 60+ days then sudden high-value activity' },
  balanceSpike:     { id: 'R007', name: 'Sudden Balance Spike',            category: 'account',     severity: 'HIGH',     weight: 22, description: 'Balance increased >300% in a single day' },
  multipleIncoming: { id: 'R008', name: 'Multiple Incoming Sources',       category: 'account',     severity: 'HIGH',     weight: 20, description: '3+ different incoming sources within 24 hours' },
  immediateWithdraw:{ id: 'R009', name: 'Immediate Withdrawal After Deposit', category: 'pattern',  severity: 'CRITICAL', weight: 30, description: 'Funds withdrawn within 2 hours of deposit' },
  circularFlow:     { id: 'R010', name: 'Circular Fund Movement',          category: 'pattern',     severity: 'CRITICAL', weight: 35, description: 'Funds move A→B→C→A within 7 days' },
  layering:         { id: 'R011', name: 'Layering Pattern',                category: 'pattern',     severity: 'HIGH',     weight: 25, description: 'Large amount split into multiple smaller transfers' },
  funnelAccount:    { id: 'R012', name: 'Funnel Account',                  category: 'pattern',     severity: 'HIGH',     weight: 20, description: 'Many inflows concentrated to few outflows' },
  muleAccount:      { id: 'R013', name: 'Mule Account Pattern',            category: 'pattern',     severity: 'CRITICAL', weight: 30, description: 'High-velocity pass-through: deposit then immediate withdrawal' },
  smurfing:         { id: 'R014', name: 'Smurfing / Structured Deposits',  category: 'pattern',     severity: 'CRITICAL', weight: 28, description: 'Multiple deposits just below reporting threshold' },
  sharedUPI:        { id: 'R015', name: 'Shared UPI ID',                   category: 'relationship',severity: 'HIGH',     weight: 20, description: 'Same UPI ID linked to multiple account holders' },
  highFrequency:    { id: 'R016', name: 'High-Frequency Transfers',        category: 'transaction', severity: 'MEDIUM',   weight: 15, description: '10+ transfers to same beneficiary in 24 hours' },
};

export const CONFIG = {
  largeAmountThreshold: 500000,
  rapidTransferWindow: 24 * 60 * 60 * 1000,
  rapidTransferCount: 3,
  oddHourStart: 23,
  oddHourEnd: 5,
  duplicateWindow: 48 * 60 * 60 * 1000,
  dormantDays: 60,
  dormantMinAmount: 100000,
  balanceSpikePercent: 300,
  multipleIncomingCount: 3,
  multipleIncomingWindow: 24 * 60 * 60 * 1000,
  immediateWithdrawWindow: 2 * 60 * 60 * 1000,
  circularWindow: 7 * 24 * 60 * 60 * 1000,
  layeringThreshold: 500000,
  layeringMinSplits: 3,
  funnelRatio: 3,
  muleWithdrawalPercent: 80,
  smurfingThreshold: 49000,
  smurfingCount: 3,
  smurfingWindow: 24 * 60 * 60 * 1000,
  highFreqCount: 10,
};

function parseDate(d) {
  if (!d) return null;
  if (d instanceof Date) return d;
  return new Date(d);
}

function extractTime(dateStr) {
  if (!dateStr) return null;
  if (dateStr.includes('T')) return new Date(dateStr).getHours();
  if (dateStr.includes(':')) {
    const parts = dateStr.split(' ');
    const timePart = parts[parts.length - 1];
    return parseInt(timePart.split(':')[0], 10);
  }
  return 12;
}

function amountIsRound(amount) {
  if (!amount) return false;
  return amount >= 1000 && amount % 1000 === 0;
}

// Categorize transaction based on description/narration
export function categorizeTransaction(description) {
  if (!description) return 'OTHER';
  const desc = description.toUpperCase();
  if (desc.includes('UPI')) return 'UPI';
  if (desc.includes('NEFT')) return 'NEFT';
  if (desc.includes('RTGS')) return 'RTGS';
  if (desc.includes('IMPS')) return 'IMPS';
  if (desc.includes('ATM')) return 'ATM';
  if (desc.includes('CASH')) return 'CASH';
  if (desc.includes('CHQ') || desc.includes('CHEQUE')) return 'CHEQUE';
  if (desc.includes('CARD') || desc.includes('POS') || desc.includes('DEBIT')) return 'CARD';
  if (desc.includes('SALARY') || desc.includes('SAL')) return 'SALARY';
  if (desc.includes('LOAN') || desc.includes('EMI')) return 'LOAN';
  if (desc.includes('INT') || desc.includes('INTEREST')) return 'INTEREST';
  return 'OTHER';
}

// Extract identifiers from narration: UPI IDs, phone numbers, emails
export function extractIdentifiers(description) {
  const ids = {};
  if (!description) return ids;
  const upiMatch = description.match(/[a-zA-Z0-9.\-_]{2,}@[a-zA-Z]{2,}/g);
  if (upiMatch) ids.upi = upiMatch;
  const phoneMatch = description.match(/\b[6-9]\d{9}\b/g);
  if (phoneMatch) ids.phone = phoneMatch;
  const emailMatch = description.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(?![a-zA-Z0-9.\-_]{2,}@)/g);
  if (emailMatch) ids.email = emailMatch.filter(e => !e.match(/^[a-zA-Z0-9.\-_]+@[a-zA-Z]{2,}$/));
  const panMatch = description.match(/\b[A-Z]{5}\d{4}[A-Z]\b/g);
  if (panMatch) ids.pan = panMatch;
  return ids;
}

export function runRuleEngine(transactions) {
  const alerts = [];
  const txnRiskMap = {};

  transactions.forEach(t => { txnRiskMap[t.id || `${t.date}_${t.amount}`] = { score: 0, rules: [] }; });

  const byAccount = groupBy(transactions, 'account_id');
  const sortedTxns = [...transactions].sort((a, b) => parseDate(a.date) - parseDate(b.date));

  // R001: Large Amount
  transactions.forEach(t => {
    if (Math.abs(t.amount) >= CONFIG.largeAmountThreshold) {
      addAlert(alerts, txnRiskMap, t, 'largeAmount', `Transaction of ₹${formatINR(t.amount)} exceeds threshold of ₹${formatINR(CONFIG.largeAmountThreshold)}`);
    }
  });

  // R002: Round Amount
  transactions.forEach(t => {
    if (amountIsRound(Math.abs(t.amount))) {
      addAlert(alerts, txnRiskMap, t, 'roundAmount', `Round amount transfer of ₹${formatINR(t.amount)}`);
    }
  });

  // R003: Rapid Transfer (3+ within 24hrs from same account)
  Object.entries(byAccount).forEach(([accountId, txns]) => {
    const debits = txns.filter(t => t.direction === 'DEBIT').sort((a, b) => parseDate(a.date) - parseDate(b.date));
    for (let i = 0; i < debits.length; i++) {
      const window = debits.filter(t => Math.abs(parseDate(t.date) - parseDate(debits[i].date)) <= CONFIG.rapidTransferWindow);
      if (window.length >= CONFIG.rapidTransferCount) {
        window.forEach(t => addAlert(alerts, txnRiskMap, t, 'rapidTransfer', `${window.length} transfers within 24 hours from account ${accountId}`));
        i += window.length;
      }
    }
  });

  // R004: Odd Hour
  transactions.forEach(t => {
    const hour = extractTime(t.time || t.date);
    if (hour !== null && (hour >= CONFIG.oddHourStart || hour < CONFIG.oddHourEnd)) {
      addAlert(alerts, txnRiskMap, t, 'oddHour', `Transaction at ${hour}:00 (odd hours)`);
    }
  });

  // R005: Duplicate Payment
  const descMap = {};
  transactions.forEach(t => {
    const key = `${t.amount}_${(t.description || '').toLowerCase().trim()}`;
    if (!descMap[key]) descMap[key] = [];
    descMap[key].push(t);
  });
  Object.values(descMap).forEach(group => {
    if (group.length < 2) return;
    group.sort((a, b) => parseDate(a.date) - parseDate(b.date));
    for (let i = 1; i < group.length; i++) {
      if (Math.abs(parseDate(group[i].date) - parseDate(group[i - 1].date)) <= CONFIG.duplicateWindow) {
        addAlert(alerts, txnRiskMap, group[i], 'duplicatePayment', `Duplicate payment of ₹${formatINR(group[i].amount)} — same as earlier transaction`);
      }
    }
  });

  // R006: Dormant Account Activity
  Object.entries(byAccount).forEach(([accountId, txns]) => {
    const sorted = txns.sort((a, b) => parseDate(a.date) - parseDate(b.date));
    for (let i = 1; i < sorted.length; i++) {
      const gap = parseDate(sorted[i].date) - parseDate(sorted[i - 1].date);
      if (gap >= CONFIG.dormantDays * 24 * 60 * 60 * 1000 && Math.abs(sorted[i].amount) >= CONFIG.dormantMinAmount) {
        addAlert(alerts, txnRiskMap, sorted[i], 'dormantActivity', `Account dormant for ${Math.round(gap / (24*60*60*1000))} days then ₹${formatINR(sorted[i].amount)} transaction`);
      }
    }
  });

  // R007: Sudden Balance Spike
  Object.entries(byAccount).forEach(([accountId, txns]) => {
    const credits = txns.filter(t => t.direction === 'CREDIT').sort((a, b) => parseDate(a.date) - parseDate(b.date));
    credits.forEach(t => {
      if (t.balance && t.balance > 0) {
        const prevTxns = txns.filter(x => parseDate(x.date) < parseDate(t.date)).sort((a, b) => parseDate(b.date) - parseDate(a.date));
        const prevBalance = prevTxns[0]?.balance || 0;
        if (prevBalance > 0 && ((t.balance - prevBalance) / prevBalance) * 100 >= CONFIG.balanceSpikePercent) {
          addAlert(alerts, txnRiskMap, t, 'balanceSpike', `Balance spiked by ${Math.round(((t.balance - prevBalance) / prevBalance) * 100)}% in a single transaction`);
        }
      }
    });
  });

  // R008: Multiple Incoming Sources
  Object.entries(byAccount).forEach(([accountId, txns]) => {
    const credits = txns.filter(t => t.direction === 'CREDIT');
    for (let i = 0; i < credits.length; i++) {
      const window = credits.filter(t => Math.abs(parseDate(t.date) - parseDate(credits[i].date)) <= CONFIG.multipleIncomingWindow);
      const uniqueSources = new Set(window.map(t => t.description?.split('/')[0] || t.reference || 'unknown'));
      if (uniqueSources.size >= CONFIG.multipleIncomingCount) {
        addAlert(alerts, txnRiskMap, credits[i], 'multipleIncoming', `${uniqueSources.size} different incoming sources within 24 hours`);
      }
    }
  });

  // R009: Immediate Withdrawal After Deposit
  Object.entries(byAccount).forEach(([accountId, txns]) => {
    const sorted = txns.sort((a, b) => parseDate(a.date) - parseDate(b.date));
    for (let i = 0; i < sorted.length; i++) {
      if (sorted[i].direction !== 'CREDIT') continue;
      const after = sorted.filter(t => parseDate(t.date) > parseDate(sorted[i].date) && t.direction === 'DEBIT');
      for (const w of after) {
        if (parseDate(w.date) - parseDate(sorted[i].date) <= CONFIG.immediateWithdrawWindow && w.amount >= sorted[i].amount * 0.7) {
          addAlert(alerts, txnRiskMap, sorted[i], 'immediateWithdraw', `₹${formatINR(w.amount)} withdrawn within 2 hours of ₹${formatINR(sorted[i].amount)} deposit`);
          addAlert(alerts, txnRiskMap, w, 'immediateWithdraw', `Withdrawal within 2 hours of deposit (pass-through pattern)`);
          break;
        }
      }
    }
  });

  // R010: Circular Flow (A→B→C→A within 7 days)
  const transferGraph = buildTransferGraph(transactions);
  const cycles = detectCycles(transferGraph, CONFIG.circularWindow);
  cycles.forEach(cycle => {
    cycle.forEach(nodeTxn => {
      addAlert(alerts, txnRiskMap, nodeTxn, 'circularFlow', `Circular fund movement: ${cycle.map(c => c.account_id).join(' → ')} → ${cycle[0].account_id}`);
    });
  });

  // R011: Layering (large amount split into smaller ones)
  Object.entries(byAccount).forEach(([accountId, txns]) => {
    const credits = txns.filter(t => t.direction === 'CREDIT').sort((a, b) => parseDate(a.date) - parseDate(b.date));
    for (let i = 0; i < credits.length; i++) {
      if (credits[i].amount < CONFIG.layeringThreshold) continue;
      const after = txns.filter(t => t.direction === 'DEBIT' && parseDate(t.date) >= parseDate(credits[i].date) && parseDate(t.date) <= parseDate(credits[i].date) + CONFIG.circularWindow);
      const totalOut = after.reduce((s, t) => s + t.amount, 0);
      if (after.length >= CONFIG.layeringMinSplits && totalOut >= credits[i].amount * 0.8) {
        after.forEach(t => addAlert(alerts, txnRiskMap, t, 'layering', `Layering: ₹${formatINR(credits[i].amount)} split into ${after.length} transfers`));
      }
    }
  });

  // R012: Funnel Account
  Object.entries(byAccount).forEach(([accountId, txns]) => {
    const inflowCount = txns.filter(t => t.direction === 'CREDIT').length;
    const outflowCount = txns.filter(t => t.direction === 'DEBIT').length;
    if (inflowCount >= CONFIG.funnelRatio * Math.max(outflowCount, 1) && inflowCount >= 5) {
      txns.forEach(t => addAlert(alerts, txnRiskMap, t, 'funnelAccount', `Funnel account: ${inflowCount} inflows vs ${outflowCount} outflows`));
    }
  });

  // R013: Mule Account (deposit then 80%+ withdrawal)
  Object.entries(byAccount).forEach(([accountId, txns]) => {
    const credits = txns.filter(t => t.direction === 'CREDIT');
    const debits = txns.filter(t => t.direction === 'DEBIT');
    const totalIn = credits.reduce((s, t) => s + t.amount, 0);
    const totalOut = debits.reduce((s, t) => s + t.amount, 0);
    if (totalIn > 0 && totalOut / totalIn * 100 >= CONFIG.muleWithdrawalPercent && credits.length >= 3) {
      txns.forEach(t => addAlert(alerts, txnRiskMap, t, 'muleAccount', `Mule account: ${Math.round(totalOut / totalIn * 100)}% of deposits withdrawn (pass-through)`));
    }
  });

  // R014: Smurfing (structured deposits just below threshold)
  Object.entries(byAccount).forEach(([accountId, txns]) => {
    const credits = txns.filter(t => t.direction === 'CREDIT' && t.amount >= CONFIG.smurfingThreshold * 0.8 && t.amount < CONFIG.largeAmountThreshold);
    for (let i = 0; i < credits.length; i++) {
      const window = credits.filter(t => Math.abs(parseDate(t.date) - parseDate(credits[i].date)) <= CONFIG.smurfingWindow);
      if (window.length >= CONFIG.smurfingCount) {
        window.forEach(t => addAlert(alerts, txnRiskMap, t, 'smurfing', `Structured deposits: ${window.length} deposits of ₹${formatINR(t.amount)} (just below threshold)`));
      }
    }
  });

  // R015: Shared UPI ID
  const upiMap = {};
  transactions.forEach(t => {
    const ids = extractIdentifiers(t.description);
    if (ids.upi) {
      ids.upi.forEach(upi => {
        if (!upiMap[upi]) upiMap[upi] = new Set();
        upiMap[upi].add(t.account_id);
      });
    }
  });
  Object.entries(upiMap).forEach(([upi, accounts]) => {
    if (accounts.size >= 2) {
      transactions.forEach(t => {
        const ids = extractIdentifiers(t.description);
        if (ids.upi?.includes(upi)) {
          addAlert(alerts, txnRiskMap, t, 'sharedUPI', `UPI ID ${upi} linked to ${accounts.size} accounts`);
        }
      });
    }
  });

  // R016: High Frequency transfers to same beneficiary
  const beneficiaryMap = {};
  transactions.forEach(t => {
    if (t.direction !== 'DEBIT') return;
    const beneficiary = t.description?.split('/')[0] || t.reference;
    const key = `${t.account_id}_${beneficiary}`;
    if (!beneficiaryMap[key]) beneficiaryMap[key] = [];
    beneficiaryMap[key].push(t);
  });
  Object.values(beneficiaryMap).forEach(group => {
    if (group.length >= CONFIG.highFreqCount) {
      group.forEach(t => addAlert(alerts, txnRiskMap, t, 'highFrequency', `${group.length} transfers to same beneficiary within statement period`));
    }
  });

  return { alerts, txnRiskMap };
}

function addAlert(alerts, txnRiskMap, txn, ruleKey, description) {
  const rule = RULE_DEFINITIONS[ruleKey];
  if (!rule) return;
  const txnKey = txn.id || `${txn.date}_${txn.amount}`;
  if (!txnRiskMap[txnKey]) txnRiskMap[txnKey] = { score: 0, rules: [] };
  if (txnRiskMap[txnKey].rules.includes(rule.id)) return;
  txnRiskMap[txnKey].score += rule.weight;
  txnRiskMap[txnKey].rules.push(rule.id);
  alerts.push({
    rule_id: rule.id,
    rule_name: rule.name,
    rule_category: rule.category,
    severity: rule.severity,
    confidence: Math.min(100, 60 + rule.weight),
    description,
    supporting_transaction_ids: [txn.id].filter(Boolean),
    account_id: txn.account_id,
    suggested_action: getSuggestedAction(ruleKey),
  });
}

function getSuggestedAction(ruleKey) {
  const actions = {
    largeAmount: 'Verify source and purpose of large transaction',
    roundAmount: 'Investigate reason for round-number transfer',
    rapidTransfer: 'Check for layering or structuring behavior',
    oddHour: 'Verify legitimacy of after-hours transaction',
    duplicatePayment: 'Confirm if duplicate was intentional or error',
    dormantActivity: 'Review account reactivation circumstances',
    balanceSpike: 'Trace source of sudden fund influx',
    multipleIncoming: 'Identify all incoming sources and their legitimacy',
    immediateWithdrawal: 'Flag as potential pass-through / mule activity',
    circularFlow: 'Trace complete circular chain and identify beneficiary',
    layering: 'Map layering structure and identify final beneficiary',
    funnelAccount: 'Review all outflow destinations',
    muleAccount: 'Flag account as potential mule, request KYC',
    smurfing: 'Report as structured deposits, potential evasion',
    sharedUPI: 'Verify identity behind shared UPI ID',
    highFrequency: 'Review beneficiary relationship and transaction purpose',
  };
  return actions[ruleKey] || 'Review transaction details';
}

function groupBy(arr, key) {
  return arr.reduce((acc, item) => {
    const k = item[key] || 'unknown';
    if (!acc[k]) acc[k] = [];
    acc[k].push(item);
    return acc;
  }, {});
}

function buildTransferGraph(transactions) {
  const graph = {};
  transactions.forEach(t => {
    const from = t.account_id || 'unknown';
    const to = extractIdentifiers(t.description)?.upi?.[0] || t.description?.split('/')[0] || t.reference || 'external';
    if (!graph[from]) graph[from] = [];
    graph[from].push({ to, txn: t, date: parseDate(t.date).getTime() });
  });
  return graph;
}

function detectCycles(graph, windowMs) {
  const cycles = [];
  const nodes = Object.keys(graph);
  nodes.forEach(start => {
    dfsCycle(graph, start, start, [start], [], cycles, windowMs, new Set([start]));
  });
  return cycles.slice(0, 20);
}

function dfsCycle(graph, current, start, path, txnPath, cycles, windowMs, visited) {
  if (path.length > 4) return;
  const edges = graph[current] || [];
  for (const edge of edges) {
    if (edge.to === start && path.length >= 3) {
      const timeSpan = edge.date - txnPath[0]?.date;
      if (timeSpan <= windowMs && txnPath.length >= 2) {
        cycles.push(txnPath);
      }
      continue;
    }
    if (visited.has(edge.to)) continue;
    if (path.length >= 4) continue;
    visited.add(edge.to);
    dfsCycle(graph, edge.to, start, [...path, edge.to], [...txnPath, edge.txn], cycles, windowMs, visited);
    visited.delete(edge.to);
  }
}

function formatINR(amount) {
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.abs(amount || 0));
}

export function calculateRiskLevel(score) {
  if (score <= 20) return 'low';
  if (score <= 40) return 'moderate';
  if (score <= 60) return 'elevated';
  if (score <= 80) return 'high';
  return 'critical';
}

export function getRiskColor(level) {
  const colors = {
    low: '#10B981', moderate: '#F59E0B', elevated: '#F97316', high: '#EF4444', critical: '#DC2626'
  };
  return colors[level] || colors.low;
}