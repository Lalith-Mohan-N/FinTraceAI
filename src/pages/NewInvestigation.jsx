import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { base44 } from '@/api/apiClient';
import {
  ShieldCheck, Loader2, AlertCircle, CheckCircle2, XCircle,
  FileSearch, ScanLine, AlignLeft, Zap, BarChart3, Network,
  GitBranch, Clock, BrainCircuit, FileText, ChevronDown, ChevronUp,
} from 'lucide-react';
import UploadZone from '@/components/UploadZone';

// Pipeline stage definitions
const STAGES = [
  { id: 'ocr',       icon: ScanLine,     label: 'OCR Engine',               detail: 'Reading document content' },
  { id: 'parse',     icon: FileSearch,   label: 'Statement Parser',          detail: 'Detecting format & extracting columns' },
  { id: 'normalize', icon: AlignLeft,    label: 'Transaction Normalization', detail: 'Unifying dates, amounts & directions' },
  { id: 'rules',     icon: Zap,          label: 'Rule Engine',               detail: 'Running 16 financial crime detection rules' },
  { id: 'risk',      icon: BarChart3,    label: 'Risk Scoring',              detail: 'Computing per-transaction risk scores' },
  { id: 'entities',  icon: Network,      label: 'Entity Resolution',         detail: 'Extracting UPI IDs, accounts & phones' },
  { id: 'graph',     icon: GitBranch,    label: 'Fund Flow Graph',           detail: 'Building transfer network & detecting cycles' },
  { id: 'timeline',  icon: Clock,        label: 'Timeline Analysis',         detail: 'Ordering events chronologically' },
  { id: 'ai',        icon: BrainCircuit, label: 'AI Explanation',            detail: 'Generating investigation narrative' },
  { id: 'report',    icon: FileText,     label: 'Report Generation',         detail: 'Storing results & finalizing investigation' },
];

const STATUS = { pending: 'pending', running: 'running', done: 'done', error: 'error' };

export default function NewInvestigation() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    title: '', description: '', case_reference: '',
    investigation_type: 'fraud', target_entities: '',
  });
  const [files, setFiles] = useState([]);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState(null);
  const [stageState, setStageState] = useState({});  // stageId → { status, detail, count }
  const [fileResults, setFileResults] = useState([]); // per-file extraction results
  const [formOpen, setFormOpen] = useState(true);

  function setStage(id, status, detail = '', count = null) {
    setStageState(prev => ({ ...prev, [id]: { status, detail, count } }));
  }

  const handleSubmit = async () => {
    if (!form.title.trim()) { setError('Investigation title is required'); return; }
    if (files.length === 0) { setError('At least one statement file is required'); return; }
    setAnalyzing(true);
    setError(null);
    setStageState({});
    setFileResults([]);
    setFormOpen(false);

    try {
      // ── Upload investigation record ──────────────────────────────────────────
      const { target_entities, ...investigationData } = form;
      const investigation = await base44.entities.Investigation.create({
        ...investigationData, status: 'uploading',
      });
      const invId = investigation.id;

      const allTransactions = [];
      const perFileResults  = [];

      // ── Per-file: OCR → Parse → Normalize ──────────────────────────────────
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        const fileLabel = `${f.name} (${i+1}/${files.length})`;

        // OCR stage
        setStage('ocr', STATUS.running, `Processing ${fileLabel}...`);
        const { file_url } = await base44.integrations.Core.UploadFile({ file: f.file });

        const statement = await base44.entities.Statement.create({
          investigation_id: invId, file_name: f.name,
          file_url, file_type: f.type, file_size: f.size,
          upload_status: 'uploaded', parse_status: 'parsing',
        });
        setStage('ocr', STATUS.done, `${f.name} uploaded`);

        // Parse stage
        setStage('parse', STATUS.running, `Extracting transactions from ${fileLabel}...`);
        let rawTxns = [], accountNumber = 'unknown', bankName = '';
        try {
          const extractResult = await base44.integrations.Core.ExtractDataFromUploadedFile({
            file_url,
            json_schema: {
              type: 'object',
              properties: {
                bank_name:              { type: 'string' },
                account_number:         { type: 'string' },
                statement_period_start: { type: 'string' },
                statement_period_end:   { type: 'string' },
                transactions: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      date:        { type: 'string' },
                      description: { type: 'string' },
                      debit:       { type: 'number' },
                      credit:      { type: 'number' },
                      balance:     { type: 'number' },
                      reference:   { type: 'string' },
                    },
                  },
                },
              },
            },
          });

          const extracted = extractResult.output || extractResult;
          rawTxns       = extracted?.transactions || [];
          accountNumber = extracted?.account_number || 'unknown';
          bankName      = extracted?.bank_name || '';

          await base44.entities.Statement.update(statement.id, {
            parse_status: 'parsed', account_number: accountNumber,
            bank_name: bankName,
            statement_period_start: extracted?.statement_period_start,
            statement_period_end:   extracted?.statement_period_end,
            transaction_count: rawTxns.length,
            parse_confidence: rawTxns.length > 0 ? 90 : 0,
          });
          setStage('parse', STATUS.done, `${f.name}: ${rawTxns.length} rows extracted`, rawTxns.length);
          perFileResults.push({ name: f.name, raw: rawTxns.length, account: accountNumber, bank: bankName, status: 'ok' });

        } catch (parseErr) {
          console.error('Parse error for', f.name, parseErr);
          await base44.entities.Statement.update(statement.id, {
            parse_status: 'failed', error_message: String(parseErr.message || parseErr),
          });
          setStage('parse', STATUS.error, `${f.name}: extraction failed — ${parseErr.message}`);
          perFileResults.push({ name: f.name, raw: 0, status: 'error', error: parseErr.message });
          continue;
        }

        // Normalize stage
        setStage('normalize', STATUS.running, `Normalizing ${rawTxns.length} rows from ${f.name}...`);
        const { normalizeTransactions } = await import('@/lib/analysisUtils');
        const normalized = normalizeTransactions(rawTxns, {
          investigation_id: invId, statement_id: statement.id,
          account_number: accountNumber, bank_name: bankName,
        });
        normalized.forEach(t => { t.investigation_id = invId; t.statement_id = statement.id; });
        allTransactions.push(...normalized);
        setStage('normalize', STATUS.done,
          `${f.name}: ${normalized.length}/${rawTxns.length} valid transactions`, normalized.length);
        perFileResults[perFileResults.length - 1].normalized = normalized.length;
      }

      setFileResults(perFileResults);

      if (allTransactions.length === 0) {
        await base44.entities.Investigation.update(invId, { status: 'failed' });
        setError('No transactions could be extracted. Check that files have date + amount columns.');
        setAnalyzing(false);
        return;
      }

      // ── Stage 4: Rule Engine ─────────────────────────────────────────────────
      setStage('rules', STATUS.running, `Scanning ${allTransactions.length} transactions against 16 rules...`);
      const { runFullAnalysis } = await import('@/lib/analysisUtils');
      const result = runFullAnalysis(allTransactions, { investigation, statements: [] });
      const { analyzedTxns, alerts, entities, investigationRisk, graph, graphInsights, timeline, aiExplanation, chartData } = result;
      const suspCount = analyzedTxns.filter(t => t.is_suspicious).length;
      setStage('rules', STATUS.done,
        `${alerts.length} alerts triggered across ${[...new Set(alerts.map(a=>a.rule_id))].length} rule categories`,
        alerts.length);

      // ── Stage 5: Risk Scoring ────────────────────────────────────────────────
      setStage('risk', STATUS.done,
        `Risk: ${investigationRisk.level.toUpperCase()} (${investigationRisk.score}/100) — ${suspCount} suspicious transactions`);

      // ── Stage 6: Entity Resolution ───────────────────────────────────────────
      setStage('entities', STATUS.running, 'Resolving UPI IDs, accounts, phone numbers...');
      setStage('entities', STATUS.done, `${entities.length} entities resolved`, entities.length);

      // ── Stage 7: Fund Flow Graph ─────────────────────────────────────────────
      setStage('graph', STATUS.running, 'Building transfer graph & detecting circular flows...');
      const { summary: gSummary } = graphInsights;
      setStage('graph', STATUS.done,
        `${gSummary.totalNodes} nodes, ${gSummary.totalEdges} edges, ${gSummary.circularPairsCount} circular pair(s)`,
        gSummary.totalNodes);

      // ── Stage 8: Timeline ────────────────────────────────────────────────────
      setStage('timeline', STATUS.done,
        `${timeline.length} key events plotted`, timeline.length);

      // ── Stage 9: AI Explanation ──────────────────────────────────────────────
      setStage('ai', STATUS.done,
        `Narrative generated — ${aiExplanation?.sections?.length || 0} sections`);

      // ── Stage 10: Report — store everything ─────────────────────────────────
      setStage('report', STATUS.running, 'Saving analysis results to database...');

      const batchSize = 200;
      for (let i = 0; i < analyzedTxns.length; i += batchSize) {
        const batch = analyzedTxns.slice(i, i + batchSize).map(({ id, ...t }) => t);
        await base44.entities.Transaction.bulkCreate(batch);
      }

      if (alerts.length > 0) {
        const alertBatch = alerts.map(a => ({ ...a, investigation_id: invId }));
        for (let i = 0; i < alertBatch.length; i += 200)
          await base44.entities.Alert.bulkCreate(alertBatch.slice(i, i+200));
      }

      if (entities.length > 0) {
        const entityBatch = entities.map(({ id, ...e }) => ({ ...e, investigation_id: invId }));
        for (let i = 0; i < entityBatch.length; i += 200)
          await base44.entities.InvestigationEntity.bulkCreate(entityBatch.slice(i, i+200));
      }

      const accounts  = new Set(analyzedTxns.map(t => t.account_id));
      const dates     = analyzedTxns.map(t => t.date).filter(Boolean).sort();
      await base44.entities.Investigation.update(invId, {
        status:           'completed',
        risk_score:       investigationRisk.score,
        risk_level:       investigationRisk.level,
        total_transactions: analyzedTxns.length,
        total_amount:     analyzedTxns.reduce((s,t) => s+t.amount, 0),
        suspicious_count: suspCount,
        account_count:    accounts.size,
        entity_count:     entities.length,
        date_range_start: dates[0],
        date_range_end:   dates[dates.length - 1],
      });

      setStage('report', STATUS.done, 'All results saved. Redirecting...');
      setTimeout(() => navigate(`/investigation/${invId}`), 1000);

    } catch (e) {
      console.error(e);
      setError(e.message || 'Analysis failed. Please try again.');
      setAnalyzing(false);
    }
  };

  // ── Helpers ──────────────────────────────────────────────────────────────────
  function stageStatus(id) {
    return stageState[id]?.status || STATUS.pending;
  }

  const totalStagesDone = Object.values(stageState).filter(s => s.status === STATUS.done).length;
  const progressPct = analyzing ? Math.round((totalStagesDone / STAGES.length) * 100) : 0;

  return (
    <div className="max-w-4xl mx-auto space-y-5 animate-fade-in">

      {/* Investigation Details */}
      <div className="bg-card border border-border rounded-sm">
        <button
          className="w-full flex items-center justify-between px-5 py-4 text-left"
          onClick={() => setFormOpen(f => !f)}
        >
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-primary" />
            <span className="text-sm font-semibold text-foreground">Investigation Details</span>
          </div>
          {formOpen ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
        </button>
        {formOpen && (
          <div className="px-5 pb-5 border-t border-border grid grid-cols-2 gap-4 pt-4">
            <div className="col-span-2">
              <label className="text-xs uppercase tracking-wider text-muted-foreground mb-1.5 block">Investigation Title *</label>
              <input value={form.title} onChange={e => setForm({...form, title: e.target.value})}
                placeholder="e.g., Suspected Money Laundering — Account XYZ"
                className="w-full bg-deep border border-border rounded-sm px-3 py-2 text-sm focus:outline-none focus:border-primary" />
            </div>
            <div>
              <label className="text-xs uppercase tracking-wider text-muted-foreground mb-1.5 block">Case Reference</label>
              <input value={form.case_reference} onChange={e => setForm({...form, case_reference: e.target.value})}
                placeholder="e.g., CASE-2026-001"
                className="w-full bg-deep border border-border rounded-sm px-3 py-2 text-sm focus:outline-none focus:border-primary" />
            </div>
            <div>
              <label className="text-xs uppercase tracking-wider text-muted-foreground mb-1.5 block">Investigation Type</label>
              <select value={form.investigation_type} onChange={e => setForm({...form, investigation_type: e.target.value})}
                className="w-full bg-deep border border-border rounded-sm px-3 py-2 text-sm focus:outline-none focus:border-primary">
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
              <textarea value={form.description} onChange={e => setForm({...form, description: e.target.value})}
                placeholder="Describe the investigation scope and objectives..." rows={2}
                className="w-full bg-deep border border-border rounded-sm px-3 py-2 text-sm focus:outline-none focus:border-primary resize-none" />
            </div>
            <div className="col-span-2">
              <label className="text-xs uppercase tracking-wider text-muted-foreground mb-1.5 block">Target Entities / Accounts (optional)</label>
              <input value={form.target_entities} onChange={e => setForm({...form, target_entities: e.target.value})}
                placeholder="e.g., Account 1234567890, John Doe, UPI: john@oksbi"
                className="w-full bg-deep border border-border rounded-sm px-3 py-2 text-sm focus:outline-none focus:border-primary" />
            </div>
          </div>
        )}
      </div>

      {/* File Upload */}
      {!analyzing && (
        <div className="bg-card border border-border rounded-sm p-5">
          <div className="flex items-center gap-2 mb-1">
            <FileSearch className="w-4 h-4 text-primary" />
            <h2 className="text-sm font-semibold text-foreground">Upload Bank Statements</h2>
          </div>
          <p className="text-xs text-muted-foreground mb-4">
            Supports PDF, XLSX, XLS, CSV, TXT and scanned images. Multiple files accepted.
          </p>
          <UploadZone onFilesChange={setFiles} />
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="flex items-center gap-2 bg-red-500/10 border border-red-500/20 rounded-sm px-4 py-3 text-sm text-red-400">
          <AlertCircle className="w-4 h-4 flex-shrink-0" /> {error}
        </div>
      )}

      {/* Submit / Pipeline */}
      {!analyzing ? (
        <div className="flex items-center justify-between">
          <p className="text-xs text-muted-foreground">
            {files.length} file(s) selected · 16-rule analysis engine · 100% data-driven
          </p>
          <button
            onClick={handleSubmit}
            disabled={analyzing}
            className="inline-flex items-center gap-2 bg-primary text-primary-foreground px-6 py-2.5 rounded-sm text-sm font-medium hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <ShieldCheck className="w-4 h-4" /> Run Investigation
          </button>
        </div>
      ) : (
        /* ── Pipeline Progress Panel ───────────────────────────────────────── */
        <div className="bg-card border border-border rounded-sm overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between px-5 py-4 border-b border-border">
            <div className="flex items-center gap-3">
              <Loader2 className="w-4 h-4 text-primary animate-spin" />
              <span className="text-sm font-semibold text-foreground">Analysis Pipeline Running</span>
            </div>
            <div className="text-xs text-muted-foreground font-mono">{progressPct}% complete</div>
          </div>

          {/* Progress bar */}
          <div className="h-1 bg-muted">
            <div
              className="h-full bg-primary transition-all duration-500"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {/* Per-file extraction results */}
          {fileResults.length > 0 && (
            <div className="px-5 py-3 border-b border-border bg-deep/30">
              <div className="text-[10px] uppercase tracking-widest text-muted-foreground mb-2">File Extraction Results</div>
              <div className="space-y-1.5">
                {fileResults.map((r, i) => (
                  <div key={i} className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground truncate flex-1 mr-4">{r.name}</span>
                    {r.status === 'ok' ? (
                      <span className="text-green-400 flex-shrink-0">
                        {r.normalized ?? r.raw} txns{r.bank ? ` · ${r.bank}` : ''}{r.account && r.account !== 'unknown' ? ` · A/C ${r.account}` : ''}
                      </span>
                    ) : (
                      <span className="text-red-400 flex-shrink-0">Failed: {r.error?.substring(0, 40)}</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Stage list */}
          <div className="px-5 py-4 space-y-2">
            {STAGES.map(stage => {
              const st = stageStatus(stage.id);
              const info = stageState[stage.id];
              return (
                <div key={stage.id} className={`flex items-start gap-3 py-2 px-3 rounded-sm transition-colors ${
                  st === STATUS.running ? 'bg-primary/5 border border-primary/20' :
                  st === STATUS.done    ? 'bg-green-500/5' :
                  st === STATUS.error   ? 'bg-red-500/5' : ''
                }`}>
                  {/* Icon */}
                  <div className={`w-7 h-7 rounded-sm flex items-center justify-center flex-shrink-0 ${
                    st === STATUS.running ? 'bg-primary/10 text-primary' :
                    st === STATUS.done    ? 'bg-green-500/10 text-green-400' :
                    st === STATUS.error   ? 'bg-red-500/10 text-red-400' :
                    'bg-muted/30 text-muted-foreground'
                  }`}>
                    {st === STATUS.running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> :
                     st === STATUS.done    ? <CheckCircle2 className="w-3.5 h-3.5" /> :
                     st === STATUS.error   ? <XCircle className="w-3.5 h-3.5" /> :
                     <stage.icon className="w-3.5 h-3.5" />}
                  </div>

                  {/* Label + detail */}
                  <div className="flex-1 min-w-0">
                    <div className={`text-xs font-medium ${
                      st === STATUS.running ? 'text-primary' :
                      st === STATUS.done    ? 'text-green-400' :
                      st === STATUS.error   ? 'text-red-400' :
                      'text-muted-foreground'
                    }`}>{stage.label}</div>
                    <div className="text-[11px] text-muted-foreground truncate mt-0.5">
                      {info?.detail || stage.detail}
                    </div>
                  </div>

                  {/* Count badge */}
                  {info?.count != null && (
                    <span className="text-[10px] font-mono bg-primary/10 text-primary px-2 py-0.5 rounded-sm flex-shrink-0">
                      {info.count}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}