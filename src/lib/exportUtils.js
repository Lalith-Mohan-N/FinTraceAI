import jsPDF from 'jspdf';
import { formatINR } from './analysisUtils';

export function exportToCSV(investigation, transactions) {
  if (!transactions || transactions.length === 0) return;

  const headers = ['Date', 'Description', 'Debit', 'Credit', 'Balance', 'Category', 'Risk Score', 'Suspicious', 'Account ID'];
  const rows = transactions.map(t => [
    t.date,
    `"${(t.description || '').replace(/"/g, '""')}"`,
    t.direction === 'DEBIT' ? t.amount : '',
    t.direction === 'CREDIT' ? t.amount : '',
    t.balance,
    t.category,
    t.risk_score,
    t.is_suspicious ? 'Yes' : 'No',
    t.account_id
  ]);

  const csvContent = [
    headers.join(','),
    ...rows.map(e => e.join(','))
  ].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, `${investigation.title.replace(/\s+/g, '_')}_transactions.csv`);
}

export function exportToJSON(investigation, transactions, alerts, entities) {
  const data = {
    investigation,
    transactions,
    alerts,
    entities,
    exported_at: new Date().toISOString()
  };

  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  triggerDownload(blob, `${investigation.title.replace(/\s+/g, '_')}_full_export.json`);
}

export function exportToPDF(investigation, transactions, alerts) {
  const doc = new jsPDF();
  
  // Title & Header
  doc.setFontSize(20);
  doc.text('FinTraceAI Investigation Report', 14, 22);
  
  doc.setFontSize(12);
  doc.text(`Investigation: ${investigation.title}`, 14, 32);
  doc.text(`Case Reference: ${investigation.case_reference || 'N/A'}`, 14, 38);
  doc.text(`Type: ${investigation.investigation_type}`, 14, 44);
  doc.text(`Risk Score: ${investigation.risk_score} (${investigation.risk_level.toUpperCase()})`, 14, 50);
  doc.text(`Status: ${investigation.status.toUpperCase()}`, 14, 56);
  doc.text(`Generated On: ${new Date().toLocaleString()}`, 14, 62);

  // Stats
  doc.setFontSize(14);
  doc.text('Summary Statistics', 14, 75);
  doc.setFontSize(11);
  doc.text(`Total Transactions: ${investigation.total_transactions}`, 14, 82);
  doc.text(`Suspicious Transactions: ${investigation.suspicious_count}`, 14, 88);
  doc.text(`Identified Entities: ${investigation.entity_count}`, 14, 94);
  doc.text(`Total Volume Analyzed: INR ${formatINR(investigation.total_amount)}`, 14, 100);

  // Alerts Summary
  doc.setFontSize(14);
  doc.text('Top Alerts', 14, 115);
  doc.setFontSize(10);
  let yPos = 122;
  alerts.slice(0, 5).forEach((alert, index) => {
    if (yPos > 280) {
      doc.addPage();
      yPos = 20;
    }
    doc.text(`${index + 1}. [${alert.severity}] ${alert.rule_name}`, 14, yPos);
    doc.text(`   ${alert.description}`, 14, yPos + 5);
    yPos += 12;
  });

  // Top Suspicious Transactions
  doc.setFontSize(14);
  yPos += 10;
  if (yPos > 260) {
    doc.addPage();
    yPos = 20;
  }
  doc.text('Top Suspicious Transactions', 14, yPos);
  doc.setFontSize(10);
  yPos += 7;
  
  const suspiciousTxns = transactions.filter(t => t.is_suspicious).sort((a, b) => b.risk_score - a.risk_score).slice(0, 10);
  if (suspiciousTxns.length === 0) {
    doc.text('No suspicious transactions identified.', 14, yPos);
  } else {
    suspiciousTxns.forEach((t, i) => {
      if (yPos > 280) {
        doc.addPage();
        yPos = 20;
      }
      doc.text(`${i + 1}. Date: ${t.date} | Amount: INR ${formatINR(t.amount)} | Risk: ${t.risk_score}`, 14, yPos);
      doc.text(`   Desc: ${t.description.substring(0, 80)}`, 14, yPos + 5);
      yPos += 12;
    });
  }

  doc.save(`${investigation.title.replace(/\s+/g, '_')}_summary.pdf`);
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
