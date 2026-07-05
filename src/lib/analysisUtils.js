// FinTraceAI Analysis Utilities — normalization, entity resolution, graph building, chart data

import { runRuleEngine, calculateRiskLevel, categorizeTransaction, extractIdentifiers, getRiskColor, RULE_DEFINITIONS, CONFIG } from './ruleEngine';
import { buildTransferGraph, analyzeGraph } from './graphIntelligence';
import { generateExplanation } from './aiExplainer';

// ── Stage 3: Transaction Normalization ───────────────────────────────────────
export function normalizeTransactions(rawTxns, statementMeta) {
  if (!rawTxns || !Array.isArray(rawTxns)) return [];
  return rawTxns.map((raw, idx) => {
    const date      = normalizeDate(raw.date || raw.txn_date || raw.posting_date || raw['Txn Date'] || raw['Transaction Date'] || raw['Value Date']);
    const debit     = parseAmount(raw.debit  || raw.withdrawal || raw['Withdrawal'] || raw['Dr']  || raw['Debit Amount']);
    const credit    = parseAmount(raw.credit || raw.deposit    || raw['Deposit']    || raw['Cr']  || raw['Credit Amount']);
    const rawAmount = parseAmount(raw.amount || raw['Amount']);
    const amount    = debit || credit || rawAmount;
    const direction = debit > 0 ? 'DEBIT' : (credit > 0 ? 'CREDIT' : (rawAmount > 0 ? 'DEBIT' : 'CREDIT'));
    const balance   = parseAmount(raw.balance || raw['Balance'] || raw['Running Balance'] || raw['Closing Balance']);
    const description = raw.description || raw.particulars || raw.narration || raw['Narration'] || raw['Particulars'] || raw.details || '';
    const reference   = raw.reference   || raw['Reference No'] || raw['Chq No'] || raw['Ref No'] || raw['Chq/Ref No'] || raw.cheque_no || '';
    const time        = extractTimeStr(raw.time || raw.date || raw['Value Date']);

    return {
      id:              `txn_${statementMeta.statement_id}_${idx}`,
      investigation_id: statementMeta.investigation_id,
      statement_id:    statementMeta.statement_id,
      account_id:      statementMeta.account_number || 'unknown',
      date,
      time,
      amount:    Math.abs(amount || 0),
      direction,
      description: String(description).trim(),
      reference:   String(reference  || '').trim(),
      balance:     balance || 0,
      bank_name:   statementMeta.bank_name || '',
      category:    categorizeTransaction(description),
      risk_score:  0,
      is_suspicious: false,
      triggered_rules: [],
    };
  }).filter(t => t.date && t.amount > 0);
}

// ── Date normalizer ──────────────────────────────────────────────────────────
function normalizeDate(dateStr) {
  if (!dateStr) return null;
  if (dateStr instanceof Date) {
    if (isNaN(dateStr)) return null;
    return dateStr.toISOString().split('T')[0];
  }
  const s = String(dateStr).trim();
  if (!s || s === 'NaT' || s === 'nan' || s === 'None') return null;

  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/);
  if (dmy) {
    const day   = dmy[1].padStart(2, '0');
    const month = dmy[2].padStart(2, '0');
    const year  = dmy[3].length === 2 ? '20' + dmy[3] : dmy[3];
    if (parseInt(month) > 12) return `${year}-${day}-${month}`; // swap if month > 12
    return `${year}-${month}-${day}`;
  }
  // YYYY-MM-DD
  const iso = s.match(/^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})/);
  if (iso) return `${iso[1]}-${iso[2].padStart(2,'0')}-${iso[3].padStart(2,'0')}`;

  // "DD MMM YYYY" e.g. "05 Jan 2024"
  const named = s.match(/^(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\w*\s+(\d{2,4})/i);
  if (named) {
    const months = { jan:'01',feb:'02',mar:'03',apr:'04',may:'05',jun:'06',jul:'07',aug:'08',sep:'09',oct:'10',nov:'11',dec:'12' };
    const m = months[named[2].toLowerCase().substring(0,3)];
    const y = named[3].length === 2 ? '20' + named[3] : named[3];
    return `${y}-${m}-${named[1].padStart(2,'0')}`;
  }
  const d = new Date(s);
  if (!isNaN(d)) return d.toISOString().split('T')[0];
  return null;
}

function parseAmount(val) {
  if (val === undefined || val === null || val === '') return 0;
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  const cleaned = String(val).replace(/[₹,\s()]/g, '').replace(/[A-Za-z]/g,'');
  if (!cleaned) return 0;
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}

function extractTimeStr(dateStr) {
  if (!dateStr) return null;
  const s = String(dateStr);
  if (s.includes('T')) return s.split('T')[1]?.substring(0,5) || null;
  const m = s.match(/\d{2}:\d{2}/);
  return m ? m[0] : null;
}

// ── Stage 4–10: Full Analysis Pipeline ──────────────────────────────────────
/**
 * Runs the complete investigation pipeline on normalized transactions.
 * Returns all analysis outputs including graph intelligence and AI explanation.
 * @param {Array} transactions  Normalized transactions from normalizeTransactions()
 * @param {object} opts         { investigation, statements } for AI explainer
 */
export function runFullAnalysis(transactions, opts = {}) {
  // Stage 4: Rule Engine
  const { alerts, txnRiskMap } = runRuleEngine(transactions);

  // Stage 5: Risk Scoring — update each transaction
  const analyzedTxns = transactions.map(t => {
    const key   = t.id || `${t.date}_${t.amount}`;
    const risk  = txnRiskMap[key] || { score: 0, rules: [] };
    const score = Math.min(100, risk.score);
    return {
      ...t,
      risk_score:      score,
      is_suspicious:   score >= CONFIG.suspiciousThreshold,
      triggered_rules: risk.rules,
    };
  });

  // Stage 6: Entity Resolution
  const entities = resolveEntities(analyzedTxns);

  // Investigation-level risk
  const investigationRisk = calculateInvestigationRisk(analyzedTxns, alerts);

  // Stage 7+9: Graph Intelligence (fund flow + network analysis)
  const graph        = buildTransferGraph(analyzedTxns);
  const graphInsights = analyzeGraph(graph, analyzedTxns);

  // Stage 8: Timeline data
  const timeline = buildTimeline(analyzedTxns, alerts);

  // Stage 10: AI Explanation
  const aiExplanation = generateExplanation({
    investigation:    opts.investigation || {},
    analyzedTxns,
    alerts,
    entities,
    graphInsights,
    statements:       opts.statements || [],
  });

  // Chart data for UI
  const chartData = generateChartData(analyzedTxns, alerts, entities);

  return {
    analyzedTxns,
    alerts,
    entities,
    investigationRisk,
    graph,
    graphInsights,
    timeline,
    aiExplanation,
    chartData,
  };
}

// ── Stage 6: Entity Resolution ───────────────────────────────────────────────
function resolveEntities(transactions) {
  const entityMap = {};
  let entityId = 0;

  function upsert(key, type, canonical, extra = {}) {
    if (!entityMap[key]) {
      entityMap[key] = {
        id: `ent_${++entityId}`,
        entity_type: type,
        canonical_name: canonical,
        alternate_names: [],
        linked_accounts: [],
        identifiers: extra,
        risk_score: 0,
        transaction_count: 0,
        total_amount: 0,
      };
    }
    return entityMap[key];
  }

  transactions.forEach(t => {
    const ids = extractIdentifiers(t.description);
    (ids.upi   || []).forEach(upi   => {
      const e = upsert(`upi:${upi}`,   'upi_id', upi,   { upi });
      if (!e.linked_accounts.includes(t.account_id)) e.linked_accounts.push(t.account_id);
      e.transaction_count++; e.total_amount += t.amount;
      e.risk_score = Math.max(e.risk_score, t.risk_score);
    });
    (ids.phone || []).forEach(ph    => {
      const e = upsert(`phone:${ph}`, 'phone',  ph,    { phone: ph });
      if (!e.linked_accounts.includes(t.account_id)) e.linked_accounts.push(t.account_id);
      e.transaction_count++; e.total_amount += t.amount;
      e.risk_score = Math.max(e.risk_score, t.risk_score);
    });
    if (t.account_id && t.account_id !== 'unknown') {
      const e = upsert(`account:${t.account_id}`, 'account', t.account_id, { account: t.account_id, bank: t.bank_name });
      e.transaction_count++; e.total_amount += t.amount;
      e.risk_score = Math.max(e.risk_score, t.risk_score);
    }
  });

  return Object.values(entityMap);
}

// ── Stage 5: Investigation-Level Risk ────────────────────────────────────────
function calculateInvestigationRisk(transactions, alerts) {
  if (transactions.length === 0) return { score: 0, level: 'low' };
  const suspCount   = transactions.filter(t => t.is_suspicious).length;
  const suspRatio   = suspCount / transactions.length;
  const critAlerts  = alerts.filter(a => a.severity === 'CRITICAL').length;
  const highAlerts  = alerts.filter(a => a.severity === 'HIGH').length;
  const avgTxnRisk  = transactions.reduce((s,t) => s + t.risk_score, 0) / transactions.length;

  const score = Math.min(100, Math.round(
    suspRatio * 100 * 0.4 +
    Math.min(critAlerts * 20, 100) * 0.3 +
    Math.min(highAlerts * 10, 100) * 0.2 +
    avgTxnRisk * 0.1
  ));
  return { score, level: calculateRiskLevel(score) };
}

// ── Stage 8: Timeline ────────────────────────────────────────────────────────
function buildTimeline(transactions, alerts) {
  const events = [];

  // Add key transactions (high risk or large amounts)
  transactions
    .filter(t => t.risk_score >= 50 || t.amount >= 500000)
    .slice(0, 50)
    .forEach(t => events.push({
      date:     t.date,
      type:     'transaction',
      severity: t.risk_score >= 80 ? 'CRITICAL' : t.risk_score >= 50 ? 'HIGH' : 'MEDIUM',
      title:    `${t.direction} ₹${formatINRShort(t.amount)}`,
      detail:   t.description.substring(0, 80),
      account:  t.account_id,
      amount:   t.amount,
      riskScore: t.risk_score,
    }));

  // Add alert events
  alerts
    .filter(a => a.severity === 'CRITICAL' || a.severity === 'HIGH')
    .slice(0, 30)
    .forEach(a => events.push({
      date:     null, // alerts don't always have dates
      type:     'alert',
      severity: a.severity,
      title:    a.rule_name,
      detail:   a.description,
      account:  a.account_id,
    }));

  return events.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
}

// ── Chart Data ───────────────────────────────────────────────────────────────
function generateChartData(transactions, alerts, entities) {
  // 1. Transaction Volume Timeline
  const byDate = {};
  transactions.forEach(t => {
    const d = t.date;
    if (!byDate[d]) byDate[d] = { date: d, debit: 0, credit: 0, count: 0, suspicious: 0 };
    if (t.direction === 'DEBIT') byDate[d].debit += t.amount;
    else byDate[d].credit += t.amount;
    byDate[d].count++;
    if (t.is_suspicious) byDate[d].suspicious++;
  });
  const timelineData = Object.values(byDate).sort((a,b) => a.date.localeCompare(b.date));

  // 2. Risk Distribution
  const riskBuckets = { '0-20':0, '21-40':0, '41-60':0, '61-80':0, '81-100':0 };
  transactions.forEach(t => {
    if      (t.risk_score <= 20) riskBuckets['0-20']++;
    else if (t.risk_score <= 40) riskBuckets['21-40']++;
    else if (t.risk_score <= 60) riskBuckets['41-60']++;
    else if (t.risk_score <= 80) riskBuckets['61-80']++;
    else riskBuckets['81-100']++;
  });
  const riskDistribution = Object.entries(riskBuckets).map(([range,count]) => ({ range, count }));

  // 3. Top Suspicious
  const topSuspicious = [...transactions]
    .filter(t => t.is_suspicious)
    .sort((a,b) => b.risk_score - a.risk_score)
    .slice(0, 15)
    .map(t => ({ description: (t.description||'').substring(0,25), amount: t.amount, risk: t.risk_score }));

  // 4. Category Breakdown
  const catMap = {};
  transactions.forEach(t => { catMap[t.category] = (catMap[t.category]||0) + t.amount; });
  const categoryData = Object.entries(catMap).map(([category,amount]) => ({ category, amount }));

  // 5. Hourly Heatmap (only real time data)
  const hourlyData = Array.from({length:24},(_,h) => ({ hour:h, count:0, amount:0 }));
  transactions.forEach(t => {
    if (!t.time) return;
    const hour = parseInt(t.time.split(':')[0], 10);
    if (hour >= 0 && hour < 24) { hourlyData[hour].count++; hourlyData[hour].amount += t.amount; }
  });

  // 6. Alert Severity Distribution
  const severityMap = { LOW:0, MEDIUM:0, HIGH:0, CRITICAL:0 };
  alerts.forEach(a => { severityMap[a.severity]++; });
  const alertSeverityData = Object.entries(severityMap).map(([severity,count]) => ({ severity, count }));

  // 7. Rule Frequency
  const ruleFreq = {};
  alerts.forEach(a => { ruleFreq[a.rule_name] = (ruleFreq[a.rule_name]||0) + 1; });
  const ruleFreqData = Object.entries(ruleFreq)
    .map(([rule,count]) => ({ rule, count }))
    .sort((a,b) => b.count-a.count)
    .slice(0,10);

  // 8. Account Risk Comparison
  const accountRiskMap = {};
  transactions.forEach(t => {
    if (!accountRiskMap[t.account_id]) accountRiskMap[t.account_id] = { account: t.account_id, risk:0, txnCount:0, amount:0 };
    accountRiskMap[t.account_id].risk = Math.max(accountRiskMap[t.account_id].risk, t.risk_score);
    accountRiskMap[t.account_id].txnCount++;
    accountRiskMap[t.account_id].amount += t.amount;
  });
  const accountRiskData = Object.values(accountRiskMap).sort((a,b) => b.risk-a.risk);

  return { timeline: timelineData, riskDistribution, topSuspicious, categoryData, hourly: hourlyData, alertSeverity: alertSeverityData, ruleFrequency: ruleFreqData, accountRisk: accountRiskData };
}

// ── Formatters ───────────────────────────────────────────────────────────────
export function formatINR(amount) {
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.abs(amount||0));
}
export function formatINRShort(amount) {
  const abs = Math.abs(amount||0);
  if (abs >= 10000000) return `₹${(abs/10000000).toFixed(2)}Cr`;
  if (abs >= 100000)   return `₹${(abs/100000).toFixed(2)}L`;
  if (abs >= 1000)     return `₹${(abs/1000).toFixed(1)}K`;
  return `₹${abs}`;
}
export function getSeverityColor(severity) {
  return { LOW:'#10B981', MEDIUM:'#F59E0B', HIGH:'#F97316', CRITICAL:'#EF4444' }[severity] || '#94A3B8';
}
export function getRuleDefinitions() { return RULE_DEFINITIONS; }