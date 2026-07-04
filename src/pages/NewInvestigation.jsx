import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { base44 } from '@/api/apiClient';
import { ShieldCheck, Loader2, AlertCircle } from 'lucide-react';
import UploadZone from '@/components/UploadZone';

export default function NewInvestigation() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ title: '', description: '', case_reference: '', investigation_type: 'fraud', target_entities: '' });
  const [files, setFiles] = useState([]);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState(null);
  const [progress, setProgress] = useState('');

  const handleSubmit = async () => {
    if (!form.title.trim()) { setError('Investigation title is required'); return; }
    if (files.length === 0) { setError('At least one statement file is required'); return; }
    setAnalyzing(true);
    setError(null);
    try {
      setProgress('Creating investigation...');
      const investigation = await base44.entities.Investigation.create({ ...form, status: 'uploading' });
      const invId = investigation.id;

      // Upload and parse each file
      const allTransactions = [];
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        setProgress(`Uploading ${f.name} (${i + 1}/${files.length})...`);
        const { file_url } = await base44.integrations.Core.UploadFile({ file: f.file });

        const statement = await base44.entities.Statement.create({
          investigation_id: invId,
          file_name: f.name,
          file_url,
          file_type: f.type,
          file_size: f.size,
          upload_status: 'uploaded',
          parse_status: 'parsing',
        });

        f.status = 'uploaded';
        setFiles([...files]);

        setProgress(`Extracting data from ${f.name}...`);
        try {
          const extractResult = await base44.integrations.Core.ExtractDataFromUploadedFile({
            file_url,
            json_schema: {
              type: 'object',
              properties: {
                bank_name: { type: 'string' },
                account_number: { type: 'string' },
                statement_period_start: { type: 'string' },
                statement_period_end: { type: 'string' },
                transactions: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      date: { type: 'string' },
                      description: { type: 'string' },
                      debit: { type: 'number' },
                      credit: { type: 'number' },
                      balance: { type: 'number' },
                      reference: { type: 'string' },
                    },
                  },
                },
              },
            },
          });

          const extracted = extractResult.output || extractResult;
          const rawTxns = extracted?.transactions || [];
          const accountNumber = extracted?.account_number || 'unknown';
          const bankName = extracted?.bank_name || '';

          await base44.entities.Statement.update(statement.id, {
            parse_status: 'parsed',
            account_number: accountNumber,
            bank_name: bankName,
            statement_period_start: extracted?.statement_period_start,
            statement_period_end: extracted?.statement_period_end,
            transaction_count: rawTxns.length,
            parse_confidence: rawTxns.length > 0 ? 85 : 0,
          });

          // Normalize transactions
          const { normalizeTransactions } = await import('@/lib/analysisUtils');
          const normalized = normalizeTransactions(rawTxns, {
            investigation_id: invId,
            statement_id: statement.id,
            account_number: accountNumber,
            bank_name: bankName,
          });
          normalized.forEach(t => { t.investigation_id = invId; t.statement_id = statement.id; });
          allTransactions.push(...normalized);
        } catch (parseErr) {
          console.error('Parse error for', f.name, parseErr);
          await base44.entities.Statement.update(statement.id, { parse_status: 'failed', error_message: String(parseErr.message || parseErr) });
        }
      }

      if (allTransactions.length === 0) {
        await base44.entities.Investigation.update(invId, { status: 'failed' });
        setError('No transactions could be extracted from the uploaded files. Please check the file format.');
        setAnalyzing(false);
        return;
      }

      // Run rule engine analysis
      setProgress(`Running rule-based analysis on ${allTransactions.length} transactions...`);
      const { runFullAnalysis } = await import('@/lib/analysisUtils');
      const { analyzedTxns, alerts, entities, investigationRisk } = runFullAnalysis(allTransactions);

      // Store transactions in batches
      setProgress('Storing analyzed transactions...');
      const batchSize = 200;
      for (let i = 0; i < analyzedTxns.length; i += batchSize) {
        const batch = analyzedTxns.slice(i, i + batchSize).map(({ id, ...t }) => t);
        await base44.entities.Transaction.bulkCreate(batch);
      }

      // Store alerts
      setProgress(`Storing ${alerts.length} alerts...`);
      if (alerts.length > 0) {
        const alertBatch = alerts.map(a => ({ ...a, investigation_id: invId }));
        for (let i = 0; i < alertBatch.length; i += 200) {
          await base44.entities.Alert.bulkCreate(alertBatch.slice(i, i + 200));
        }
      }

      // Store entities
      setProgress(`Storing ${entities.length} resolved entities...`);
      if (entities.length > 0) {
        const entityBatch = entities.map(({ id, ...e }) => ({ ...e, investigation_id: invId }));
        for (let i = 0; i < entityBatch.length; i += 200) {
          await base44.entities.InvestigationEntity.bulkCreate(entityBatch.slice(i, i + 200));
        }
      }

      // Update investigation with results
      setProgress('Finalizing investigation...');
      const accounts = new Set(analyzedTxns.map(t => t.account_id));
      const dates = analyzedTxns.map(t => t.date).filter(Boolean).sort();
      await base44.entities.Investigation.update(invId, {
        status: 'completed',
        risk_score: investigationRisk.score,
        risk_level: investigationRisk.level,
        total_transactions: analyzedTxns.length,
        total_amount: analyzedTxns.reduce((s, t) => s + t.amount, 0),
        suspicious_count: analyzedTxns.filter(t => t.is_suspicious).length,
        account_count: accounts.size,
        entity_count: entities.length,
        date_range_start: dates[0],
        date_range_end: dates[dates.length - 1],
      });

      setProgress('Investigation complete!');
      navigate(`/investigation/${invId}`);
    } catch (e) {
      console.error(e);
      setError(e.message || 'Analysis failed. Please try again.');
      setAnalyzing(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-fade-in">
      <div className="bg-card border border-border rounded-sm p-6">
        <div className="flex items-center gap-2 mb-5">
          <ShieldCheck className="w-5 h-5 text-primary" />
          <h2 className="text-base font-semibold text-foreground">Investigation Details</h2>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="col-span-2">
            <label className="text-xs uppercase tracking-wider text-muted-foreground mb-1.5 block">Investigation Title *</label>
            <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g., Suspected Money Laundering — Account XYZ" className="w-full bg-deep border border-border rounded-sm px-3 py-2 text-sm focus:outline-none focus:border-primary" />
          </div>
          <div>
            <label className="text-xs uppercase tracking-wider text-muted-foreground mb-1.5 block">Case Reference</label>
            <input value={form.case_reference} onChange={(e) => setForm({ ...form, case_reference: e.target.value })} placeholder="e.g., CASE-2026-001" className="w-full bg-deep border border-border rounded-sm px-3 py-2 text-sm focus:outline-none focus:border-primary" />
          </div>
          <div>
            <label className="text-xs uppercase tracking-wider text-muted-foreground mb-1.5 block">Investigation Type</label>
            <select value={form.investigation_type} onChange={(e) => setForm({ ...form, investigation_type: e.target.value })} className="w-full bg-deep border border-border rounded-sm px-3 py-2 text-sm focus:outline-none focus:border-primary">
              <option value="fraud">Fraud</option>
              <option value="money_laundering">Money Laundering</option>
              <option value="cybercrime">Cybercrime</option>
              <option value="audit">Audit</option>
              <option value="compliance">Compliance</option>
              <option value="terrorist_funding">Terrorist Funding</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div className="col-span-2">
            <label className="text-xs uppercase tracking-wider text-muted-foreground mb-1.5 block">Description</label>
            <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Describe the investigation scope and objectives..." rows={3} className="w-full bg-deep border border-border rounded-sm px-3 py-2 text-sm focus:outline-none focus:border-primary resize-none" />
          </div>
          <div className="col-span-2">
            <label className="text-xs uppercase tracking-wider text-muted-foreground mb-1.5 block">Target Entities / Accounts (optional)</label>
            <input value={form.target_entities} onChange={(e) => setForm({ ...form, target_entities: e.target.value })} placeholder="e.g., Account 1234567890, John Doe, UPI: john@oksbi" className="w-full bg-deep border border-border rounded-sm px-3 py-2 text-sm focus:outline-none focus:border-primary" />
          </div>
        </div>
      </div>

      <div className="bg-card border border-border rounded-sm p-6">
        <h2 className="text-base font-semibold text-foreground mb-1">Upload Bank Statements</h2>
        <p className="text-xs text-muted-foreground mb-4">Drag and drop multiple files in different formats. The system will auto-detect format, extract transactions, and normalize them.</p>
        <UploadZone onFilesChange={setFiles} />
      </div>

      {error && (
        <div className="flex items-center gap-2 bg-red-500/10 border border-red-500/20 rounded-sm px-4 py-3 text-sm text-red-400">
          <AlertCircle className="w-4 h-4" /> {error}
        </div>
      )}

      <div className="flex items-center justify-between">
        <p className="text-xs text-muted-foreground">
          {files.length} file(s) selected · Analysis runs locally with 100% rule-based logic
        </p>
        <button
          onClick={handleSubmit}
          disabled={analyzing}
          className="inline-flex items-center gap-2 bg-primary text-primary-foreground px-6 py-2.5 rounded-sm text-sm font-medium hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {analyzing ? <><Loader2 className="w-4 h-4 animate-spin" /> Analyzing...</> : <><ShieldCheck className="w-4 h-4" /> Run Analysis</>}
        </button>
      </div>

      {analyzing && progress && (
        <div className="bg-card border border-border rounded-sm px-4 py-3">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" /> {progress}
          </div>
        </div>
      )}
    </div>
  );
}