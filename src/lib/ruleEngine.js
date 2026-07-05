// FinTraceAI Rule Engine — 100% deterministic, rule-based financial crime analysis
// Every alert is backed by evidence from actual transaction data.
// Thresholds calibrated for Indian banking (₹ INR).

export const RULE_DEFINITIONS = {
  largeAmount:       { id: 'R001', name: 'Large Value Transaction',          category: 'transaction', severity: 'MEDIUM',   weight: 15, description: 'Single transaction exceeds ₹5,00,000' },
  roundAmount:       { id: 'R002', name: 'Suspicious Round Amount',          category: 'transaction', severity: 'LOW',      weight: 8,  description: 'Round-number transfer ≥₹1,00,000 (multiples of ₹50K)' },
  rapidTransfer:     { id: 'R003', name: 'Rapid Consecutive Transfers',      category: 'pattern',     severity: 'HIGH',     weight: 22, description: '5+ outward transfers from same account on same day' },
  oddHour:           { id: 'R004', name: 'Late-Night Transaction',           category: 'transaction', severity: 'LOW',      weight: 8,  description: 'Transaction between 23:00–05:00 exceeding ₹50,000' },
  duplicatePayment:  { id: 'R005', name: 'Repeated Identical Payments',      category: 'pattern',     severity: 'MEDIUM',   weight: 14, description: '3+ identical amount+description payments within 7 days' },
  dormantActivity:   { id: 'R006', name: 'Dormant Account Reactivation',     category: 'account',     severity: 'HIGH',     weight: 25, description: 'No activity for 60+ days then high-value transaction' },
  balanceSpike:      { id: 'R007', name: 'Sudden Balance Spike',             category: 'account',     severity: 'HIGH',     weight: 20, description: 'Balance increased >500% in one transaction' },
  multipleIncoming:  { id: 'R008', name: 'Multiple Incoming Sources',        category: 'account',     severity: 'MEDIUM',   weight: 15, description: '8+ incoming from distinct descriptions in same day' },
  immediateWithdraw: { id: 'R009', name: 'Immediate Withdrawal After Deposit', category: 'pattern',   severity: 'HIGH',     weight: 25, description: 'Large deposit (≥₹1L) followed by ≥80% withdrawal same day' },
  circularFlow:      { id: 'R010', name: 'Circular Money Movement',          category: 'pattern',     severity: 'CRITICAL', weight: 38, description: 'Funds return to originating account via intermediate hops (A→B→C→A) within 7 days' },
  layering:          { id: 'R011', name: 'Layering Pattern',                 category: 'pattern',     severity: 'HIGH',     weight: 25, description: 'Large credit (≥₹5L) broken into 4+ smaller debits within 3 days' },
  funnelAccount:     { id: 'R012', name: 'Funnel / Collection Account',      category: 'pattern',     severity: 'HIGH',     weight: 22, description: '8+ distinct inflows consolidated into 1–2 large outflows within 7 days' },
  muleAccount:       { id: 'R013', name: 'Mule Account Pattern',             category: 'pattern',     severity: 'CRITICAL', weight: 35, description: 'Large deposit ≥₹1L with 90%+ withdrawn same day (pass-through)' },
  smurfing:          { id: 'R014', name: 'Structuring / Smurfing',           category: 'pattern',     severity: 'CRITICAL', weight: 30, description: '3+ deposits between ₹8–10L in same week (just below ₹10L reporting threshold)' },
  fanOutSplit:       { id: 'R015', name: 'Fan-Out Money Splitting',          category: 'pattern',     severity: 'CRITICAL', weight: 32, description: 'Single large credit immediately split to 3+ distinct recipients same day' },
  highFrequency:     { id: 'R016', name: 'High-Frequency Transfers',         category: 'transaction', severity: 'MEDIUM',   weight: 12, description: '15+ transfers to same counterparty in statement period' },
};

// Config — all amounts in INR
export const CONFIG = {
  largeAmountThreshold: 500000,        // ₹5 Lakh
  roundAmountMin: 100000,              // ₹1 Lakh minimum for round-amount flag
  roundAmountModulo: 50000,            // must be a multiple of ₹50K
  rapidTransferCount: 5,               // 5+ same-day debits
  rapidTransferMinTotal: 200000,       // ₹2L total minimum
  oddHourStart: 23,
  oddHourEnd: 5,
  oddHourMinAmount: 50000,             // ₹50K minimum for odd-hour flag
  duplicateCount: 3,                   // 3+ identical payments
  duplicateWindowDays: 7,              // within 7 days
  duplicateMinAmount: 10000,           // ₹10K minimum
  dormantDays: 60,
  dormantMinAmount: 200000,            // ₹2L
  balanceSpikePercent: 500,            // 500% increase
  multipleIncomingCount: 8,            // 8+ distinct sources
  multipleIncomingMinTotal: 200000,    // ₹2L total
  immediateWithdrawMinDeposit: 100000, // ₹1L minimum deposit
  immediateWithdrawPercent: 80,        // 80% withdrawn
  layeringThreshold: 500000,           // ₹5L
  layeringMinSplits: 4,               // 4+ split debits
  layeringWindowDays: 3,
  funnelMinInflows: 8,                 // 8+ distinct inflows
  funnelWindowDays: 7,
  muleDepositMin: 100000,              // ₹1L
  muleWithdrawalPercent: 90,           // 90% withdrawn same day
  smurfingLow: 800000,                 // ₹8L
  smurfingHigh: 1000000,              // ₹10L (reporting threshold)
  smurfingCount: 3,                    // 3+ deposits in this band
  smurfingWindowDays: 7,
  circularWindowDays: 7,               // A→B→C→A must complete within 7 days
  circularMinAmount: 100000,           // ₹1L minimum to flag circular
  fanOutMinCredit: 200000,             // ₹2L single credit triggering fan-out
  fanOutMinRecipients: 3,              // 3+ distinct recipients same day
  highFreqCount: 15,                   // 15+ to same beneficiary
  suspiciousThreshold: 50,             // risk score needed to flag as suspicious
};

function parseDate(d) {
  if (!d) return null;
  if (d instanceof Date) return d;
  return new Date(d);
}

function sameDay(d1, d2) {
  if (!d1 || !d2) return false;
  const a = typeof d1 === 'string' ? d1.substring(0, 10) : parseDate(d1)?.toISOString().substring(0, 10);
  const b = typeof d2 === 'string' ? d2.substring(0, 10) : parseDate(d2)?.toISOString().substring(0, 10);
  return a === b;
}

function daysBetween(d1, d2) {
  const a = parseDate(d1);
  const b = parseDate(d2);
  if (!a || !b) return Infinity;
  return Math.abs(b - a) / (24 * 60 * 60 * 1000);
}

function extractHour(t) {
  if (!t) return null;
  const s = String(t);
  const m = s.match(/(\d{2}):(\d{2})/);
  if (m) return parseInt(m[1], 10);
  if (s.includes('T')) return new Date(s).getHours();
  return null; // Don't default to 12 — unknown time should not be flagged
}

function amountIsRound(amount) {
  return amount >= CONFIG.roundAmountMin && amount % CONFIG.roundAmountModulo === 0;
}

// Categorize transaction based on description/narration
export function categorizeTransaction(description) {
  if (!description) return 'OTHER';
  const desc = description.toUpperCase();
  if (desc.includes('UPI'))  return 'UPI';
  if (desc.includes('NEFT')) return 'NEFT';
  if (desc.includes('RTGS')) return 'RTGS';
  if (desc.includes('IMPS')) return 'IMPS';
  if (desc.includes('ATM'))  return 'ATM';
  if (desc.includes('CASH')) return 'CASH';
  if (desc.includes('CHQ') || desc.includes('CHEQUE')) return 'CHEQUE';
  if (desc.includes('CARD') || desc.includes('POS'))   return 'CARD';
  if (desc.includes('SALARY') || desc.includes('SAL')) return 'SALARY';
  if (desc.includes('LOAN') || desc.includes('EMI'))   return 'LOAN';
  if (desc.includes('INT') || desc.includes('INTEREST')) return 'INTEREST';
  if (desc.includes('FD') || desc.includes('FIXED DEPOSIT')) return 'FD';
  if (desc.includes('GST') || desc.includes('TAX'))    return 'TAX';
  return 'OTHER';
}

// Extract identifiers from narration: UPI IDs, phone numbers
export function extractIdentifiers(description) {
  const ids = {};
  if (!description) return ids;
  const upiMatch = description.match(/[a-zA-Z0-9.\-_]{2,}@[a-zA-Z]{2,}/g);
  if (upiMatch) ids.upi = upiMatch;
  const phoneMatch = description.match(/\b[6-9]\d{9}\b/g);
  if (phoneMatch) ids.phone = phoneMatch;
  const accountMatch = description.match(/\b\d{9,18}\b/g);
  if (accountMatch) ids.account = accountMatch.filter(a => !ids.phone || !ids.phone.includes(a));
  return ids;
}

// Get a short description key for deduplication and beneficiary matching
function descKey(desc) {
  if (!desc) return '';
  // Normalize: strip whitespace, lowercase, remove dates and reference numbers
  return desc.toLowerCase().replace(/\d{2}[-/]\d{2}[-/]\d{2,4}/g, '').replace(/\s+/g, ' ').trim().substring(0, 60);
}

export function runRuleEngine(transactions) {
  const alerts = [];
  const txnRiskMap = {};
  const alertSet = new Set(); // for deduplication

  transactions.forEach(t => { txnRiskMap[t.id || `${t.date}_${t.amount}`] = { score: 0, rules: [] }; });

  const byAccount = groupBy(transactions, 'account_id');

  // R001: Large Amount (single transaction ≥ ₹5L)
  transactions.forEach(t => {
    if (t.amount >= CONFIG.largeAmountThreshold) {
      addAlert(alerts, alertSet, txnRiskMap, t, 'largeAmount',
        `Single transaction of ₹${fmtINR(t.amount)} (threshold: ₹${fmtINR(CONFIG.largeAmountThreshold)})`);
    }
  });

  // R002: Round Amount (≥₹1L, multiple of ₹50K)
  transactions.forEach(t => {
    if (amountIsRound(t.amount)) {
      addAlert(alerts, alertSet, txnRiskMap, t, 'roundAmount',
        `Round amount ₹${fmtINR(t.amount)} (multiple of ₹${fmtINR(CONFIG.roundAmountModulo)})`);
    }
  });

  // R003: Rapid Transfers (5+ debits from same account on same day)
  Object.entries(byAccount).forEach(([accountId, txns]) => {
    const debits = txns.filter(t => t.direction === 'DEBIT');
    const byDay = groupBy(debits, 'date');
    Object.entries(byDay).forEach(([date, dayDebits]) => {
      if (dayDebits.length >= CONFIG.rapidTransferCount) {
        const total = dayDebits.reduce((s, t) => s + t.amount, 0);
        if (total >= CONFIG.rapidTransferMinTotal) {
          dayDebits.forEach(t => addAlert(alerts, alertSet, txnRiskMap, t, 'rapidTransfer',
            `${dayDebits.length} outward transfers on ${date} totaling ₹${fmtINR(total)} from account ${accountId}`));
        }
      }
    });
  });

  // R004: Odd Hour (only if time data is available — never guess)
  transactions.forEach(t => {
    if (t.amount < CONFIG.oddHourMinAmount) return;
    const hour = extractHour(t.time);
    if (hour !== null && (hour >= CONFIG.oddHourStart || hour < CONFIG.oddHourEnd)) {
      addAlert(alerts, alertSet, txnRiskMap, t, 'oddHour',
        `₹${fmtINR(t.amount)} at ${hour}:00 (late-night window)`);
    }
  });

  // R005: Repeated Identical Payments (3+ same amount+description within 7 days)
  const descGroups = {};
  transactions.forEach(t => {
    if (t.amount < CONFIG.duplicateMinAmount) return;
    const key = `${t.amount}_${descKey(t.description)}`;
    if (!descGroups[key]) descGroups[key] = [];
    descGroups[key].push(t);
  });
  Object.values(descGroups).forEach(group => {
    if (group.length < CONFIG.duplicateCount) return;
    group.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    // Sliding window: find clusters of 3+ within 7 days
    for (let i = 0; i <= group.length - CONFIG.duplicateCount; i++) {
      const window = [group[i]];
      for (let j = i + 1; j < group.length; j++) {
        if (daysBetween(group[i].date, group[j].date) <= CONFIG.duplicateWindowDays) {
          window.push(group[j]);
        }
      }
      if (window.length >= CONFIG.duplicateCount) {
        window.forEach(t => addAlert(alerts, alertSet, txnRiskMap, t, 'duplicatePayment',
          `${window.length}× identical payment of ₹${fmtINR(t.amount)} within ${CONFIG.duplicateWindowDays} days`));
        break; // Only flag once per group
      }
    }
  });

  // R006: Dormant Account Reactivation (60+ day gap then ≥₹2L transaction)
  Object.entries(byAccount).forEach(([accountId, txns]) => {
    const sorted = [...txns].sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    for (let i = 1; i < sorted.length; i++) {
      const gap = daysBetween(sorted[i - 1].date, sorted[i].date);
      if (gap >= CONFIG.dormantDays && sorted[i].amount >= CONFIG.dormantMinAmount) {
        addAlert(alerts, alertSet, txnRiskMap, sorted[i], 'dormantActivity',
          `Account ${accountId} dormant for ${Math.round(gap)} days, then ₹${fmtINR(sorted[i].amount)} transaction`);
      }
    }
  });

  // R007: Sudden Balance Spike (balance increase >500% in single transaction)
  Object.entries(byAccount).forEach(([accountId, txns]) => {
    const sorted = [...txns].sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    for (let i = 1; i < sorted.length; i++) {
      const prevBal = sorted[i - 1].balance;
      const currBal = sorted[i].balance;
      if (prevBal > 0 && currBal > prevBal) {
        const pctIncrease = ((currBal - prevBal) / prevBal) * 100;
        if (pctIncrease >= CONFIG.balanceSpikePercent && sorted[i].direction === 'CREDIT') {
          addAlert(alerts, alertSet, txnRiskMap, sorted[i], 'balanceSpike',
            `Balance spiked ${Math.round(pctIncrease)}% (₹${fmtINR(prevBal)} → ₹${fmtINR(currBal)})`);
        }
      }
    }
  });

  // R008: Multiple Incoming Sources (8+ distinct sources on same day)
  Object.entries(byAccount).forEach(([accountId, txns]) => {
    const credits = txns.filter(t => t.direction === 'CREDIT');
    const byDay = groupBy(credits, 'date');
    Object.entries(byDay).forEach(([date, dayCredits]) => {
      const uniqueDescs = new Set(dayCredits.map(t => descKey(t.description)));
      const total = dayCredits.reduce((s, t) => s + t.amount, 0);
      if (uniqueDescs.size >= CONFIG.multipleIncomingCount && total >= CONFIG.multipleIncomingMinTotal) {
        dayCredits.forEach(t => addAlert(alerts, alertSet, txnRiskMap, t, 'multipleIncoming',
          `${uniqueDescs.size} distinct incoming sources on ${date}, totaling ₹${fmtINR(total)}`));
      }
    });
  });

  // R009: Immediate Withdrawal After Deposit (same day, ≥₹1L deposit, 80%+ withdrawn)
  Object.entries(byAccount).forEach(([accountId, txns]) => {
    const sorted = [...txns].sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    const credits = sorted.filter(t => t.direction === 'CREDIT' && t.amount >= CONFIG.immediateWithdrawMinDeposit);
    credits.forEach(credit => {
      const sameDayDebits = sorted.filter(t =>
        t.direction === 'DEBIT' && sameDay(t.date, credit.date) &&
        (a_date_str(t) >= a_date_str(credit)) // debit after or same time as credit
      );
      const totalOut = sameDayDebits.reduce((s, t) => s + t.amount, 0);
      if (totalOut >= credit.amount * (CONFIG.immediateWithdrawPercent / 100)) {
        addAlert(alerts, alertSet, txnRiskMap, credit, 'immediateWithdraw',
          `₹${fmtINR(credit.amount)} deposited, ₹${fmtINR(totalOut)} (${Math.round(totalOut / credit.amount * 100)}%) withdrawn same day`);
        sameDayDebits.forEach(t => addAlert(alerts, alertSet, txnRiskMap, t, 'immediateWithdraw',
          `Same-day withdrawal after ₹${fmtINR(credit.amount)} deposit`));
      }
    });
  });

  // R011: Layering (large credit ≥₹5L split into 4+ smaller debits within 3 days)
  Object.entries(byAccount).forEach(([accountId, txns]) => {
    const sorted = [...txns].sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    const credits = sorted.filter(t => t.direction === 'CREDIT' && t.amount >= CONFIG.layeringThreshold);
    credits.forEach(credit => {
      const after = sorted.filter(t =>
        t.direction === 'DEBIT' &&
        t.date >= credit.date &&
        daysBetween(credit.date, t.date) <= CONFIG.layeringWindowDays &&
        t.amount < credit.amount * 0.5 // each piece is less than half the original
      );
      const totalOut = after.reduce((s, t) => s + t.amount, 0);
      if (after.length >= CONFIG.layeringMinSplits && totalOut >= credit.amount * 0.7) {
        after.forEach(t => addAlert(alerts, alertSet, txnRiskMap, t, 'layering',
          `₹${fmtINR(credit.amount)} credit split into ${after.length} debits (₹${fmtINR(totalOut)} total) within ${CONFIG.layeringWindowDays} days`));
      }
    });
  });

  // R012: Funnel Account (8+ distinct inflows, 1-2 large outflows within 7 days)
  Object.entries(byAccount).forEach(([accountId, txns]) => {
    const sorted = [...txns].sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    const debits = sorted.filter(t => t.direction === 'DEBIT' && t.amount >= 100000);
    debits.forEach(debit => {
      const windowInflows = sorted.filter(t =>
        t.direction === 'CREDIT' &&
        t.date <= debit.date &&
        daysBetween(t.date, debit.date) <= CONFIG.funnelWindowDays
      );
      const uniqueSources = new Set(windowInflows.map(t => descKey(t.description)));
      const totalIn = windowInflows.reduce((s, t) => s + t.amount, 0);
      if (uniqueSources.size >= CONFIG.funnelMinInflows && debit.amount >= totalIn * 0.6) {
        addAlert(alerts, alertSet, txnRiskMap, debit, 'funnelAccount',
          `₹${fmtINR(debit.amount)} outflow consolidating ${uniqueSources.size} distinct inflows (₹${fmtINR(totalIn)} total) within ${CONFIG.funnelWindowDays} days`);
      }
    });
  });

  // R013: Mule Account (deposit ≥₹1L, 90%+ withdrawn same day)
  Object.entries(byAccount).forEach(([accountId, txns]) => {
    const sorted = [...txns].sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    const credits = sorted.filter(t => t.direction === 'CREDIT' && t.amount >= CONFIG.muleDepositMin);
    credits.forEach(credit => {
      const sameDayDebits = sorted.filter(t => t.direction === 'DEBIT' && sameDay(t.date, credit.date));
      const totalOut = sameDayDebits.reduce((s, t) => s + t.amount, 0);
      if (totalOut >= credit.amount * (CONFIG.muleWithdrawalPercent / 100)) {
        addAlert(alerts, alertSet, txnRiskMap, credit, 'muleAccount',
          `Mule pattern: ₹${fmtINR(credit.amount)} deposited, ${Math.round(totalOut / credit.amount * 100)}% withdrawn same day (account ${accountId})`);
      }
    });
  });

  // R014: Smurfing / Structuring (3+ deposits between ₹8-10L within 7 days)
  Object.entries(byAccount).forEach(([accountId, txns]) => {
    const credits = txns.filter(t =>
      t.direction === 'CREDIT' && t.amount >= CONFIG.smurfingLow && t.amount < CONFIG.smurfingHigh
    );
    if (credits.length < CONFIG.smurfingCount) return;
    credits.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    for (let i = 0; i <= credits.length - CONFIG.smurfingCount; i++) {
      const window = credits.filter(t => daysBetween(credits[i].date, t.date) <= CONFIG.smurfingWindowDays);
      if (window.length >= CONFIG.smurfingCount) {
        const total = window.reduce((s, t) => s + t.amount, 0);
        window.forEach(t => addAlert(alerts, alertSet, txnRiskMap, t, 'smurfing',
          `${window.length} deposits between ₹${fmtINR(CONFIG.smurfingLow)}–₹${fmtINR(CONFIG.smurfingHigh)} within 7 days (total ₹${fmtINR(total)}, just below ₹10L reporting threshold)`));
        break;
      }
    }
  });

  // R010: Circular Money Movement (A→B→C→A within 7 days)
  // Strategy: build a transfer graph from narrations. If account X sends to Y and
  // within 7 days Y sends back (directly or via intermediaries) to X, flag as circular.
  {
    // Build transfer map: from_account → Set of narration-extracted recipients
    const transferMap = {}; // key: account_id → [{to, date, amount, txn}]
    transactions.forEach(t => {
      if (t.direction !== 'DEBIT') return;
      const ids = extractIdentifiers(t.description);
      const recipients = [
        ...(ids.upi || []),
        ...(ids.account || []),
      ];
      recipients.forEach(to => {
        if (!transferMap[t.account_id]) transferMap[t.account_id] = [];
        transferMap[t.account_id].push({ to, date: t.date, amount: t.amount, txn: t });
      });
    });

    // For each account, check if it receives back what it sent
    // Simple 2-hop: A sent to B, and B's account is in our statement and sent back to A
    const accountIds = new Set(transactions.map(t => t.account_id));
    Object.entries(transferMap).forEach(([fromAcct, outflows]) => {
      outflows.forEach(({ to: intermediary, date: sendDate, amount: sentAmt, txn: sendTxn }) => {
        if (!accountIds.has(intermediary)) return; // intermediary must be in our data
        const returnFlows = (transferMap[intermediary] || []).filter(flow => {
          // Return flow goes back toward fromAcct
          const returnRecipients = [
            ...extractIdentifiers(flow.txn?.description || '').upi || [],
            ...extractIdentifiers(flow.txn?.description || '').account || [],
          ];
          const goesBack = returnRecipients.some(r =>
            r === fromAcct ||
            transactions.filter(t => t.account_id === fromAcct).some(t =>
              (extractIdentifiers(t.description).upi || []).includes(r) ||
              (extractIdentifiers(t.description).account || []).includes(r)
            )
          );
          return goesBack &&
            flow.date >= sendDate &&
            daysBetween(sendDate, flow.date) <= CONFIG.circularWindowDays &&
            sentAmt >= CONFIG.circularMinAmount;
        });
        if (returnFlows.length > 0) {
          addAlert(alerts, alertSet, txnRiskMap, sendTxn, 'circularFlow',
            `Circular flow: ${fromAcct} → ${intermediary} → back, ₹${fmtINR(sentAmt)} completing cycle within ${CONFIG.circularWindowDays} days`);
          returnFlows.forEach(rf => {
            if (rf.txn) addAlert(alerts, alertSet, txnRiskMap, rf.txn, 'circularFlow',
              `Return leg of circular flow from ${fromAcct} via ${intermediary}, ₹${fmtINR(rf.amount)}`);
          });
        }
      });
    });
  }

  // R015: Fan-Out Splitting (1 large credit → 3+ distinct DEBIT transfers same day)
  Object.entries(byAccount).forEach(([accountId, txns]) => {
    const sorted = [...txns].sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    const credits = sorted.filter(t => t.direction === 'CREDIT' && t.amount >= CONFIG.fanOutMinCredit);
    credits.forEach(credit => {
      const sameDayDebits = sorted.filter(t =>
        t.direction === 'DEBIT' &&
        sameDay(t.date, credit.date) &&
        t.amount > 0
      );
      // Extract distinct recipients from narrations
      const recipients = new Set();
      sameDayDebits.forEach(t => {
        const ids = extractIdentifiers(t.description);
        const r = (ids.upi || []).concat(ids.account || []).concat(ids.phone || []);
        if (r.length > 0) r.forEach(x => recipients.add(x));
        else recipients.add(descKey(t.description)); // fallback: use desc as recipient
      });
      const totalOut = sameDayDebits.reduce((s, t) => s + t.amount, 0);
      if (recipients.size >= CONFIG.fanOutMinRecipients && totalOut >= credit.amount * 0.5) {
        addAlert(alerts, alertSet, txnRiskMap, credit, 'fanOutSplit',
          `Fan-out: ₹${fmtINR(credit.amount)} credit split to ${recipients.size} distinct recipients (₹${fmtINR(totalOut)} total) on same day`);
        sameDayDebits.forEach(t => addAlert(alerts, alertSet, txnRiskMap, t, 'fanOutSplit',
          `Split transfer: part of ₹${fmtINR(credit.amount)} fan-out to ${recipients.size} recipients from ${accountId}`));
      }
    });
  });

  // R016: High Frequency (15+ to same beneficiary in statement period)
  const beneficiaryMap = {};
  transactions.forEach(t => {
    if (t.direction !== 'DEBIT') return;
    const beneficiary = descKey(t.description);
    if (!beneficiary) return;
    const key = `${t.account_id}_${beneficiary}`;
    if (!beneficiaryMap[key]) beneficiaryMap[key] = [];
    beneficiaryMap[key].push(t);
  });
  Object.values(beneficiaryMap).forEach(group => {
    if (group.length >= CONFIG.highFreqCount) {
      const total = group.reduce((s, t) => s + t.amount, 0);
      group.forEach(t => addAlert(alerts, alertSet, txnRiskMap, t, 'highFrequency',
        `${group.length} transfers to same beneficiary, totaling ₹${fmtINR(total)}`));
    }
  });

  return { alerts, txnRiskMap };
}

function addAlert(alerts, alertSet, txnRiskMap, txn, ruleKey, description) {
  const rule = RULE_DEFINITIONS[ruleKey];
  if (!rule) return;
  const txnKey = txn.id || `${txn.date}_${txn.amount}`;
  if (!txnRiskMap[txnKey]) txnRiskMap[txnKey] = { score: 0, rules: [] };
  // Don't apply same rule twice to same transaction
  if (txnRiskMap[txnKey].rules.includes(rule.id)) return;
  txnRiskMap[txnKey].score += rule.weight;
  txnRiskMap[txnKey].rules.push(rule.id);

  // Deduplicate alerts
  const alertKey = `${rule.id}|${description}`;
  if (alertSet.has(alertKey)) return;
  alertSet.add(alertKey);

  alerts.push({
    rule_id: rule.id,
    rule_name: rule.name,
    rule_category: rule.category,
    severity: rule.severity,
    confidence: Math.min(100, 50 + rule.weight),
    description,
    supporting_transaction_ids: [txn.id].filter(Boolean),
    account_id: txn.account_id,
    suggested_action: getSuggestedAction(ruleKey),
  });
}

function getSuggestedAction(ruleKey) {
  const actions = {
    largeAmount: 'Verify source/purpose of large transaction with account holder',
    roundAmount: 'Cross-check with invoices — round amounts may indicate cash layering',
    rapidTransfer: 'Review all same-day transfers for layering or structuring',
    oddHour: 'Verify if account holder authorized this late-night transaction',
    duplicatePayment: 'Confirm whether repeated payments are legitimate recurring charges',
    dormantActivity: 'Review KYC and verify account holder identity before proceeding',
    balanceSpike: 'Trace source of sudden large inflow — request supporting documents',
    multipleIncoming: 'Identify all incoming sources and verify legitimacy of each',
    immediateWithdraw: 'Flag as potential pass-through — request explanation from account holder',
    circularFlow: 'Map the complete circular chain, identify originator and ultimate beneficiary — file STR',
    layering: 'Map the split-transfer chain and identify final beneficiaries',
    funnelAccount: 'Investigate all outflow destinations — likely collection account',
    muleAccount: 'Freeze account pending KYC review — strong mule account indicators',
    smurfing: 'Report as structured deposits designed to evade ₹10L reporting threshold',
    fanOutSplit: 'Trace all recipient accounts — classic mule network distribution pattern',
    highFrequency: 'Review beneficiary relationship — high volume may indicate tunneling',
  };
  return actions[ruleKey] || 'Review transaction details and supporting documents';
}

function groupBy(arr, key) {
  return arr.reduce((acc, item) => {
    const k = item[key] || 'unknown';
    if (!acc[k]) acc[k] = [];
    acc[k].push(item);
    return acc;
  }, {});
}

function a_date_str(t) {
  return (t.date || '') + (t.time || '');
}

function fmtINR(amount) {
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