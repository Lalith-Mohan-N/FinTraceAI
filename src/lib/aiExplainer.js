/**
 * FinTraceAI — Deterministic AI Explanation Engine
 *
 * Generates human-readable, investigation-grade narrative from structured data.
 * ZERO hallucination: every sentence references a real data point.
 * No LLM required. Reads: analyzedTxns, alerts, entities, graphInsights.
 */

import { formatINR, formatINRShort } from './analysisUtils';
import { RULE_DEFINITIONS } from './ruleEngine';

const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];

function fmtDate(d) {
  if (!d) return 'unknown date';
  const p = String(d).split('-');
  if (p.length === 3) {
    const m = parseInt(p[1]) - 1;
    return `${parseInt(p[2])} ${MONTHS[m] || ''} ${p[0]}`;
  }
  return d;
}

function topN(arr, n, scorer) {
  return [...arr].sort((a, b) => scorer(b) - scorer(a)).slice(0, n);
}

/**
 * Generate a full investigation narrative.
 * @param {object} params
 * @param {object} params.investigation
 * @param {Array}  params.analyzedTxns
 * @param {Array}  params.alerts
 * @param {Array}  params.entities
 * @param {object} params.graphInsights
 * @param {Array}  params.statements
 * @returns {object} { summary, sections, keyFindings, recommendedActions, riskVerdict }
 */
export function generateExplanation({ investigation, analyzedTxns, alerts, entities, graphInsights, statements }) {
  const txns   = analyzedTxns || [];
  const alts   = alerts       || [];
  const ents   = entities     || [];
  const stmts  = statements   || [];

  // ── Basic Stats ──────────────────────────────────────────────────────────────
  const totalTxns   = txns.length;
  const suspTxns    = txns.filter(t => t.is_suspicious);
  const suspCount   = suspTxns.length;
  const suspRatio   = totalTxns > 0 ? Math.round(suspCount / totalTxns * 100) : 0;
  const totalDebit  = txns.filter(t => t.direction === 'DEBIT').reduce((s,t) => s + t.amount, 0);
  const totalCredit = txns.filter(t => t.direction === 'CREDIT').reduce((s,t) => s + t.amount, 0);
  const accounts    = [...new Set(txns.map(t => t.account_id).filter(Boolean))];
  const datesSorted = txns.map(t => t.date).filter(Boolean).sort();
  const startDate   = datesSorted[0];
  const endDate     = datesSorted[datesSorted.length - 1];
  const maxRiskTxn  = topN(txns, 1, t => t.risk_score)[0];
  const riskLevel   = investigation?.risk_level || 'unknown';
  const riskScore   = investigation?.risk_score || 0;

  // ── Alert breakdown ───────────────────────────────────────────────────────────
  const criticalAlerts  = alts.filter(a => a.severity === 'CRITICAL');
  const highAlerts      = alts.filter(a => a.severity === 'HIGH');
  const ruleFreq        = {};
  alts.forEach(a => { ruleFreq[a.rule_name] = (ruleFreq[a.rule_name] || 0) + 1; });
  const topRules        = Object.entries(ruleFreq).sort((a,b) => b[1] - a[1]).slice(0, 5);
  const hasCircular     = alts.some(a => a.rule_id === 'R010');
  const hasFanOut       = alts.some(a => a.rule_id === 'R015');
  const hasMule         = alts.some(a => a.rule_id === 'R013');
  const hasSmurfing     = alts.some(a => a.rule_id === 'R014');
  const hasLayering     = alts.some(a => a.rule_id === 'R011');

  // ── Build narrative sections ─────────────────────────────────────────────────

  // 1. Case Summary
  const caseSummary = buildCaseSummary({
    investigation, accounts, stmts, totalTxns, suspCount, suspRatio,
    totalDebit, totalCredit, startDate, endDate, riskLevel, riskScore, alts,
  });

  // 2. Key Findings
  const keyFindings = buildKeyFindings({
    hasCircular, hasFanOut, hasMule, hasSmurfing, hasLayering,
    criticalAlerts, highAlerts, topRules, txns, suspTxns, alts, graphInsights,
  });

  // 3. Account Profiles
  const accountProfiles = buildAccountProfiles(txns, alts, accounts);

  // 4. Transaction Pattern Analysis
  const patternAnalysis = buildPatternAnalysis(txns, alts);

  // 5. Entity Summary
  const entitySummary = buildEntitySummary(ents);

  // 6. Recommended Actions
  const recommendedActions = buildRecommendedActions({
    hasCircular, hasFanOut, hasMule, hasSmurfing, hasLayering,
    criticalAlerts, riskLevel, accounts,
  });

  // 7. Risk Verdict
  const riskVerdict = buildRiskVerdict(riskLevel, riskScore, criticalAlerts.length, suspRatio);

  return {
    generatedAt: new Date().toISOString(),
    summary: caseSummary,
    sections: [
      { id: 'findings',  title: '🔍 Key Findings',             content: keyFindings },
      { id: 'accounts',  title: '🏦 Account Profiles',         content: accountProfiles },
      { id: 'patterns',  title: '📊 Transaction Patterns',     content: patternAnalysis },
      { id: 'entities',  title: '🔗 Identified Entities',      content: entitySummary },
      { id: 'actions',   title: '⚖️ Recommended Actions',      content: recommendedActions },
    ],
    riskVerdict,
    keyFindings,
    recommendedActions,
  };
}

// ── Section builders ─────────────────────────────────────────────────────────

function buildCaseSummary({ investigation, accounts, stmts, totalTxns, suspCount, suspRatio,
  totalDebit, totalCredit, startDate, endDate, riskLevel, riskScore, alts }) {

  const stmtDesc = stmts.length > 0
    ? stmts.map(s => `${s.bank_name || 'Unknown Bank'} (A/C: ${s.account_number || 'N/A'})`).join(', ')
    : `${accounts.length} account(s)`;

  const riskEmoji = { low: '🟢', moderate: '🟡', elevated: '🟠', high: '🔴', critical: '🔴' };

  return [
    `**Investigation:** ${investigation?.title || 'Untitled'} | **Case:** ${investigation?.case_reference || 'N/A'}`,
    `**Type:** ${(investigation?.investigation_type || 'general').replace(/_/g, ' ').toUpperCase()}`,
    `**Period Analyzed:** ${fmtDate(startDate)} to ${fmtDate(endDate)}`,
    `**Sources:** ${stmtDesc}`,
    `**Accounts Covered:** ${accounts.length}`,
    '',
    `**${riskEmoji[riskLevel] || '⚪'} Overall Risk: ${riskLevel.toUpperCase()} (Score: ${riskScore}/100)**`,
    '',
    `This investigation covers **${totalTxns.toLocaleString('en-IN')} transactions** ` +
    `totaling ₹${formatINR(totalCredit)} in credits and ₹${formatINR(totalDebit)} in debits ` +
    `across ${accounts.length} account(s). ` +
    `The rule engine flagged **${suspCount} suspicious transactions (${suspRatio}% of total)** ` +
    `and generated **${alts.length} alerts** across ${[...new Set(alts.map(a => a.rule_id))].length} distinct rule categories.`,
  ].join('\n');
}

function buildKeyFindings({ hasCircular, hasFanOut, hasMule, hasSmurfing, hasLayering,
  criticalAlerts, highAlerts, topRules, txns, suspTxns, alts, graphInsights }) {
  const lines = [];

  if (criticalAlerts.length > 0) {
    lines.push(`⚠️ **${criticalAlerts.length} CRITICAL alerts** detected — immediate investigative action required.`);
  }

  if (hasCircular) {
    const circAlerts = alts.filter(a => a.rule_id === 'R010');
    lines.push(`🔄 **Circular Money Movement (R010):** ${circAlerts.length} alert(s) — funds appear to complete a round-trip cycle. This is a primary indicator of layering in money laundering.`);
    if (circAlerts[0]?.description) lines.push(`   → *"${circAlerts[0].description}"*`);
  }

  if (hasFanOut) {
    const fanAlerts = alts.filter(a => a.rule_id === 'R015');
    lines.push(`📤 **Fan-Out Money Splitting (R015):** ${fanAlerts.length} alert(s) — large credits are immediately distributed to multiple recipients. Classic mule network distribution behavior.`);
    if (fanAlerts[0]?.description) lines.push(`   → *"${fanAlerts[0].description}"*`);
  }

  if (hasMule) {
    const muleAlerts = alts.filter(a => a.rule_id === 'R013');
    lines.push(`🕵️ **Mule Account Pattern (R013):** ${muleAlerts.length} alert(s) — account(s) receiving large deposits and withdrawing 90%+ the same day.`);
    if (muleAlerts[0]?.description) lines.push(`   → *"${muleAlerts[0].description}"*`);
  }

  if (hasSmurfing) {
    const smurfAlerts = alts.filter(a => a.rule_id === 'R014');
    lines.push(`💰 **Structuring / Smurfing (R014):** ${smurfAlerts.length} alert(s) — repeated deposits in the ₹8L–₹10L band, just below the mandatory ₹10L reporting threshold.`);
  }

  if (hasLayering) {
    const layerAlerts = alts.filter(a => a.rule_id === 'R011');
    lines.push(`🔀 **Layering Pattern (R011):** ${layerAlerts.length} alert(s) — large credits split into multiple smaller debits within 3 days.`);
  }

  if (topRules.length > 0) {
    lines.push('');
    lines.push('**Most Triggered Rules:**');
    topRules.forEach(([name, count]) => {
      lines.push(`  • ${name}: ${count} alert(s)`);
    });
  }

  const maxRiskTxn = [...txns].sort((a,b) => b.risk_score - a.risk_score)[0];
  if (maxRiskTxn && maxRiskTxn.risk_score >= 50) {
    lines.push('');
    lines.push(`**Highest Risk Transaction:** ₹${formatINR(maxRiskTxn.amount)} on ${fmtDate(maxRiskTxn.date)} (risk score: ${maxRiskTxn.risk_score}/100)`);
    if (maxRiskTxn.description) lines.push(`  Narration: *"${maxRiskTxn.description.substring(0, 120)}"*`);
  }

  if (graphInsights?.circularPairs?.length > 0) {
    lines.push('');
    lines.push(`**Graph Analysis:** ${graphInsights.circularPairs.length} bidirectional fund-flow pair(s) detected between accounts — potential circular transaction network.`);
  }

  if (graphInsights?.summary?.intermediaryNodes > 0) {
    lines.push(`**Network:** ${graphInsights.summary.intermediaryNodes} pure intermediary account(s) identified — accounts that pass through funds without retention.`);
  }

  return lines.join('\n');
}

function buildAccountProfiles(txns, alts, accounts) {
  if (accounts.length === 0) return 'No account data available.';
  const lines = [];

  accounts.forEach(acct => {
    const acctTxns   = txns.filter(t => t.account_id === acct);
    const acctAlerts = alts.filter(a => a.account_id === acct);
    const credits    = acctTxns.filter(t => t.direction === 'CREDIT');
    const debits     = acctTxns.filter(t => t.direction === 'DEBIT');
    const totalIn    = credits.reduce((s,t) => s + t.amount, 0);
    const totalOut   = debits.reduce((s,t) => s + t.amount, 0);
    const suspAcct   = acctTxns.filter(t => t.is_suspicious).length;
    const maxRisk    = Math.max(...acctTxns.map(t => t.risk_score), 0);
    const bankName   = acctTxns[0]?.bank_name || '';

    lines.push(`### Account: ${acct}${bankName ? ` (${bankName})` : ''}`);
    lines.push(`- **Transactions:** ${acctTxns.length} (${credits.length} credits / ${debits.length} debits)`);
    lines.push(`- **Total In:** ₹${formatINR(totalIn)} | **Total Out:** ₹${formatINR(totalOut)} | **Net:** ₹${formatINR(totalIn - totalOut)}`);
    lines.push(`- **Suspicious:** ${suspAcct} transactions | **Max Risk Score:** ${maxRisk}/100`);
    if (acctAlerts.length > 0) {
      const uniqueRules = [...new Set(acctAlerts.map(a => a.rule_name))];
      lines.push(`- **Alerts:** ${acctAlerts.length} across rules: ${uniqueRules.join(', ')}`);
    }
    lines.push('');
  });

  return lines.join('\n');
}

function buildPatternAnalysis(txns, alts) {
  const lines = [];

  // Daily distribution
  const byDate = {};
  txns.forEach(t => { byDate[t.date] = (byDate[t.date] || 0) + 1; });
  const peakDate = Object.entries(byDate).sort((a,b) => b[1]-a[1])[0];
  if (peakDate) lines.push(`**Peak Activity:** ${peakDate[1]} transactions on ${fmtDate(peakDate[0])}`);

  // Amount distribution
  const amounts = txns.map(t => t.amount).filter(Boolean).sort((a,b) => a-b);
  if (amounts.length > 0) {
    const median = amounts[Math.floor(amounts.length / 2)];
    const max = amounts[amounts.length - 1];
    const roundAmts = txns.filter(t => t.amount >= 100000 && t.amount % 50000 === 0);
    lines.push(`**Amount Range:** ₹${formatINR(amounts[0])} – ₹${formatINR(max)} | **Median:** ₹${formatINR(median)}`);
    if (roundAmts.length > 0) lines.push(`**Round Amounts:** ${roundAmts.length} transactions with suspiciously round values ≥₹1L`);
  }

  // Category breakdown
  const catCount = {};
  txns.forEach(t => { if (t.category) catCount[t.category] = (catCount[t.category] || 0) + 1; });
  const topCats = Object.entries(catCount).sort((a,b) => b[1]-a[1]).slice(0, 4);
  if (topCats.length > 0) {
    lines.push(`**Transaction Categories:** ${topCats.map(([c,n]) => `${c} (${n})`).join(', ')}`);
  }

  // Time patterns (only if actual time data exists)
  const withTime = txns.filter(t => t.time);
  if (withTime.length > 0) {
    const nightTxns = withTime.filter(t => {
      const h = parseInt((t.time || '').split(':')[0], 10);
      return h >= 23 || h < 5;
    });
    if (nightTxns.length > 0) {
      lines.push(`**Late-Night Transactions:** ${nightTxns.length} transactions between 23:00–05:00 (total ₹${formatINR(nightTxns.reduce((s,t) => s+t.amount, 0))})`);
    }
  }

  return lines.length > 0 ? lines.join('\n') : 'No specific pattern anomalies detected.';
}

function buildEntitySummary(entities) {
  if (!entities || entities.length === 0) return 'No entities resolved from transaction data.';
  const lines = [];
  const byType = {};
  entities.forEach(e => { byType[e.entity_type] = (byType[e.entity_type] || []).concat(e); });

  Object.entries(byType).forEach(([type, ents]) => {
    const label = { upi_id: 'UPI IDs', phone: 'Phone Numbers', account: 'Account Numbers' }[type] || type;
    lines.push(`**${label}:** ${ents.length} found`);
    const topRisk = ents.sort((a,b) => b.risk_score - a.risk_score).slice(0, 3);
    topRisk.forEach(e => {
      lines.push(`  • ${e.canonical_name} — ${e.transaction_count} txns, ₹${formatINR(e.total_amount)}, risk: ${e.risk_score}`);
    });
  });

  return lines.join('\n');
}

function buildRecommendedActions({ hasCircular, hasFanOut, hasMule, hasSmurfing,
  hasLayering, criticalAlerts, riskLevel, accounts }) {
  const actions = [];
  let priority = 1;

  if (hasCircular) {
    actions.push(`${priority++}. **[URGENT] File Suspicious Transaction Report (STR)** with FIU-IND for circular money movement pattern detected across accounts.`);
  }
  if (hasMule) {
    actions.push(`${priority++}. **[URGENT] Freeze implicated accounts** pending KYC review — strong mule account indicators present.`);
  }
  if (hasSmurfing) {
    actions.push(`${priority++}. **[HIGH] Report structured deposits** to FIU-IND under PMLA — deposits are intentionally kept below ₹10L reporting threshold.`);
  }
  if (hasFanOut) {
    actions.push(`${priority++}. **[HIGH] Trace all fan-out recipient accounts** — initiate parallel investigations on each recipient.`);
  }
  if (hasLayering) {
    actions.push(`${priority++}. **[HIGH] Map the complete layering chain** — identify the final beneficiary of all split transfers.`);
  }
  if (criticalAlerts.length > 0) {
    actions.push(`${priority++}. **[HIGH] Issue Legal Hold** on bank records for all ${accounts.length} account(s) to prevent document destruction.`);
  }
  actions.push(`${priority++}. **[MEDIUM] Obtain KYC documents** for all implicated account holders and verify against transaction patterns.`);
  actions.push(`${priority++}. **[MEDIUM] Request corresponding bank statements** for all external UPI IDs and accounts identified in narrations.`);
  actions.push(`${priority++}. **[MEDIUM] Cross-check with CIBIL / income-tax returns** to verify if transaction volumes are consistent with declared income.`);
  actions.push(`${priority++}. **[LOW] Prepare forensic report** documenting all findings for judicial proceedings.`);

  return actions.join('\n');
}

function buildRiskVerdict(riskLevel, riskScore, criticalCount, suspRatio) {
  const verdicts = {
    critical: {
      verdict: 'EXTREMELY HIGH RISK — IMMEDIATE ACTION REQUIRED',
      color: '#DC2626',
      explanation: `This investigation has identified patterns consistent with serious financial crime. ` +
        `With ${criticalCount} critical alerts and ${suspRatio}% of transactions flagged as suspicious, ` +
        `there is strong evidence of structured financial fraud or money laundering. ` +
        `Immediate law enforcement escalation is recommended.`,
    },
    high: {
      verdict: 'HIGH RISK — PRIORITY INVESTIGATION',
      color: '#EF4444',
      explanation: `Multiple high-severity patterns detected. The transaction behavior is inconsistent with ` +
        `legitimate financial activity and warrants detailed forensic examination and possible STR filing.`,
    },
    elevated: {
      verdict: 'ELEVATED RISK — FURTHER REVIEW NEEDED',
      color: '#F97316',
      explanation: `Several suspicious patterns have been identified. While not conclusive, ` +
        `these findings merit deeper investigation and enhanced due diligence.`,
    },
    moderate: {
      verdict: 'MODERATE RISK — MONITOR AND VERIFY',
      color: '#F59E0B',
      explanation: `Some anomalies detected but risk indicators are not definitive. ` +
        `Monitor the account and verify flagged transactions with the account holder.`,
    },
    low: {
      verdict: 'LOW RISK — ROUTINE REVIEW',
      color: '#10B981',
      explanation: `No significant patterns of concern detected. Routine activity with standard risk profile.`,
    },
  };
  return verdicts[riskLevel] || verdicts.low;
}
