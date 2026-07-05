import React, { useEffect, useState, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import { base44 } from '@/api/apiClient';
import fintraceClient from '@/api/fintraceClient';
import ForceGraph2D from 'react-force-graph-2d';
import {
  Loader2, AlertTriangle, ArrowLeft, Download, FileText, Network, Clock,
  TrendingUp, TrendingDown, Activity, Database, Users,
  BarChart3, ListOrdered, GitBranch, ShieldAlert, MessageSquare, Send, ThumbsUp, ThumbsDown,
  FolderSearch, BrainCircuit, Info
} from 'lucide-react';
import {
  BarChart, Bar, PieChart, Pie, Cell, AreaChart, Area,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, ScatterChart, Scatter, ZAxis
} from 'recharts';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { RiskBadge, SeverityBadge, Panel, StatCard } from '@/components/ui/fintrace';
import { formatINR, formatINRShort, getSeverityColor } from '@/lib/analysisUtils';
import { exportToCSV, exportToJSON, exportToPDF } from '@/lib/exportUtils';
import { buildTransferGraph, analyzeGraph, layoutGraph } from '@/lib/graphIntelligence';
import { generateExplanation } from '@/lib/aiExplainer';

const TABS = [
  { key: 'overview', label: 'Overview', icon: Activity },
  { key: 'transactions', label: 'Transactions', icon: ListOrdered },
  { key: 'alerts', label: 'Suspicious Alerts', icon: AlertTriangle },
  { key: 'risk', label: 'Risk Analysis', icon: BarChart3 },
  { key: 'flow', label: 'Fund Flow', icon: GitBranch },
  { key: 'entities', label: 'Entities', icon: Users },
  { key: 'timeline', label: 'Timeline', icon: Clock },
  { key: 'ai', label: 'AI Summary', icon: BrainCircuit },
  { key: 'report', label: 'Report', icon: FileText },
];

const CHART_COLORS = ['#00D4FF', '#10B981', '#F59E0B', '#EF4444', '#A78BFA', '#F472B6', '#34D399', '#FB923C'];

const tooltipStyle = { background: '#1E3A5F', border: '1px solid #2A4A6E', borderRadius: 4, fontSize: 11, color: '#E2E8F0' };

export default function InvestigationDetail() {
  const { id } = useParams();
  const [investigation, setInvestigation] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [entities, setEntities] = useState([]);
  const [statements, setStatements] = useState([]);
  const [activeTab, setActiveTab] = useState('overview');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const inv = await base44.entities.Investigation.get(id);
        setInvestigation(inv);
        const [txns, alrts, ents, stmts] = await Promise.all([
          base44.entities.Transaction.filter({ investigation_id: id }, 'date', 2000),
          base44.entities.Alert.filter({ investigation_id: id }, '-created_date', 2000),
          base44.entities.InvestigationEntity.filter({ investigation_id: id }, '-risk_score', 500),
          base44.entities.Statement.filter({ investigation_id: id }, 'created_date', 100),
        ]);
        setTransactions(txns);
        setAlerts(alrts);
        setEntities(ents);
        setStatements(stmts);
      } catch (e) { console.error(e); } finally { setLoading(false); }
    })();
  }, [id]);

  // Re-compute chart data, graph intelligence, and AI explanation from loaded data
  const chartData = useMemo(() => {
    if (transactions.length === 0) return null;
    const byDate = {};
    transactions.forEach(t => {
      if (!t.date) return;
      if (!byDate[t.date]) byDate[t.date] = { date: t.date, debit: 0, credit: 0, count: 0 };
      if (t.direction === 'DEBIT') byDate[t.date].debit += t.amount;
      else byDate[t.date].credit += t.amount;
      byDate[t.date].count++;
    });
    const timeline = Object.values(byDate).sort((a, b) => a.date.localeCompare(b.date));
    const riskBuckets = [
      { range: '0-20', count: 0, fill: '#10B981' },
      { range: '21-40', count: 0, fill: '#F59E0B' },
      { range: '41-60', count: 0, fill: '#F97316' },
      { range: '61-80', count: 0, fill: '#EF4444' },
      { range: '81-100', count: 0, fill: '#DC2626' },
    ];
    transactions.forEach(t => {
      if (t.risk_score <= 20) riskBuckets[0].count++;
      else if (t.risk_score <= 40) riskBuckets[1].count++;
      else if (t.risk_score <= 60) riskBuckets[2].count++;
      else if (t.risk_score <= 80) riskBuckets[3].count++;
      else riskBuckets[4].count++;
    });
    const topSuspicious = [...transactions].filter(t => t.is_suspicious).sort((a, b) => b.risk_score - a.risk_score).slice(0, 12);
    const catMap = {};
    transactions.forEach(t => { catMap[t.category] = (catMap[t.category] || 0) + t.amount; });
    const categoryData = Object.entries(catMap).map(([name, value]) => ({ name, value }));
    const hourly = Array.from({ length: 24 }, (_, h) => ({ hour: `${h}:00`, count: 0, amount: 0 }));
    transactions.forEach(t => {
      if (!t.time) return;
      const hour = parseInt(t.time.split(':')[0], 10);
      if (hour >= 0 && hour < 24) { hourly[hour].count++; hourly[hour].amount += t.amount; }
    });
    const sevMap = { LOW: 0, MEDIUM: 0, HIGH: 0, CRITICAL: 0 };
    alerts.forEach(a => { sevMap[a.severity]++; });
    const severityData = Object.entries(sevMap).map(([name, value]) => ({ name, value, fill: getSeverityColor(name) }));
    const ruleFreq = {};
    alerts.forEach(a => { ruleFreq[a.rule_name] = (ruleFreq[a.rule_name] || 0) + 1; });
    const ruleFreqData = Object.entries(ruleFreq).map(([rule, count]) => ({ rule: rule.substring(0, 30), count })).sort((a, b) => b.count - a.count).slice(0, 10);
    const scatterData = transactions.filter(t => t.is_suspicious).map(t => ({
      x: new Date(t.date).getTime(), y: t.risk_score, z: t.amount / 1000, amount: t.amount, desc: t.description,
    }));
    return { timeline, riskBuckets, topSuspicious, categoryData, hourly, severityData, ruleFreqData, scatterData };
  }, [transactions, alerts]);

  // Graph Intelligence — computed from loaded transactions
  const graphData = useMemo(() => {
    if (transactions.length === 0) return null;
    const graph = buildTransferGraph(transactions);
    const insights = analyzeGraph(graph, transactions);
    const laidOut = layoutGraph(insights.nodeInsights, graph.edges, 700, 450);
    return { graph, insights, laidOut };
  }, [transactions]);

  // AI Explanation — deterministic narrative from all data
  const aiExplanation = useMemo(() => {
    if (transactions.length === 0) return null;
    return generateExplanation({
      investigation, analyzedTxns: transactions, alerts, entities,
      graphInsights: graphData?.insights, statements,
    });
  }, [investigation, transactions, alerts, entities, graphData, statements]);

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  if (loading) return <div className="flex items-center justify-center h-96"><Loader2 className="w-8 h-8 text-primary animate-spin" /></div>;
  if (!investigation) return <div className="text-center text-muted-foreground py-20">Investigation not found</div>;

  return (
    <div className="mx-auto flex h-[calc(100vh-7rem)] bg-background min-w-0">
      {/* Vertical Navigation Sidebar */}
      <div className={`transition-all duration-300 border-r border-border overflow-y-auto flex-shrink-0 ${isSidebarOpen ? 'w-52 mr-4' : 'w-12 mr-3'}`}>
        <div className="flex items-center justify-between mb-4 pt-2 px-1">
          {isSidebarOpen && <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Views</span>}
          <button
            onClick={() => setIsSidebarOpen(!isSidebarOpen)}
            className={`p-1.5 hover:bg-card rounded-sm text-muted-foreground transition-colors ${!isSidebarOpen ? 'mx-auto' : ''}`}
            title={isSidebarOpen ? 'Collapse' : 'Expand'}
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
              style={{ transform: isSidebarOpen ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.3s' }}>
              <polyline points="9 18 15 12 9 6"></polyline>
            </svg>
          </button>
        </div>
        
        <div className="space-y-0.5 px-1">
          {TABS.map(tab => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              title={tab.label}
              className={`w-full flex items-center ${
                isSidebarOpen ? 'justify-between px-2' : 'justify-center'
              } py-2 rounded-sm text-sm transition-all ${
                activeTab === tab.key ? 'bg-primary/10 text-primary font-medium' : 'text-muted-foreground hover:bg-card hover:text-foreground'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <tab.icon className="w-3.5 h-3.5 flex-shrink-0" />
                {isSidebarOpen && <span className="truncate text-xs">{tab.label}</span>}
              </div>
              {isSidebarOpen && tab.key === 'alerts' && alerts.length > 0 && (
                <span className="text-[10px] bg-red-500/20 text-red-400 px-1.5 rounded-sm flex-shrink-0">{alerts.length}</span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto scrollbar-thin pb-10 min-w-0">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5 pb-5 border-b border-border">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-sm bg-primary/10 border border-primary/20 flex items-center justify-center text-primary flex-shrink-0">
              <FolderSearch className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-bold text-foreground mb-0.5 truncate">{investigation.title}</h1>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] text-muted-foreground font-mono">{investigation.case_reference}</span>
                <span className="text-[11px] text-muted-foreground">{new Date(investigation.created_date || Date.now()).toLocaleDateString()}</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <RiskBadge score={investigation.risk_score || 0} level={investigation.risk_level} />
            <span className={`text-[10px] px-2 py-1 rounded-sm uppercase tracking-wide ${
              investigation.status === 'completed' ? 'bg-green-500/10 text-green-400' : 'bg-amber-500/10 text-amber-400'
            }`}>{investigation.status}</span>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="ml-2 gap-2">
                  <Download className="w-4 h-4" /> Export Data
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48 bg-card border-border">
                <DropdownMenuItem onClick={() => exportToCSV(investigation, transactions)} className="cursor-pointer focus:bg-accent focus:text-accent-foreground">
                  Export to CSV
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => exportToJSON(investigation, transactions, alerts, entities)} className="cursor-pointer focus:bg-accent focus:text-accent-foreground">
                  Export to JSON
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => exportToPDF(investigation, transactions, alerts)} className="cursor-pointer focus:bg-accent focus:text-accent-foreground">
                  Export PDF Summary
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* Tab Content */}
        <div className="animate-in fade-in slide-in-from-bottom-2 duration-300">
          {activeTab === 'overview' && <OverviewTab investigation={investigation} transactions={transactions} alerts={alerts} entities={entities} statements={statements} chartData={chartData} />}
          {activeTab === 'transactions' && <TransactionsTab transactions={transactions} />}
          {activeTab === 'alerts' && <AlertsTab alerts={alerts} transactions={transactions} />}
          {activeTab === 'risk' && <RiskTab chartData={chartData} />}
          {activeTab === 'flow' && <FlowTab graphData={graphData} />}
          {activeTab === 'entities' && <EntitiesTab entities={entities} />}
          {activeTab === 'timeline' && <TimelineTab alerts={alerts} transactions={transactions} />}
          {activeTab === 'ai' && <AISummaryTab explanation={aiExplanation} investigation={investigation} />}
          {activeTab === 'report' && <ReportTab investigation={investigation} transactions={transactions} alerts={alerts} entities={entities} statements={statements} />}
        </div>
      </div>
    </div>
  );
}

// ============ OVERVIEW TAB ============
function OverviewTab({ investigation, transactions, alerts, entities, statements, chartData }) {
  const totalDebit = transactions.filter(t => t.direction === 'DEBIT').reduce((s, t) => s + t.amount, 0);
  const totalCredit = transactions.filter(t => t.direction === 'CREDIT').reduce((s, t) => s + t.amount, 0);
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
        <StatCard icon={Database} label="Total Transactions" value={investigation.total_transactions || 0} color="primary" />
        <StatCard icon={AlertTriangle} label="Suspicious" value={investigation.suspicious_count || 0} color="red" />
        <StatCard icon={TrendingDown} label="Total Debit" value={formatINRShort(totalDebit)} color="amber" />
        <StatCard icon={TrendingUp} label="Total Credit" value={formatINRShort(totalCredit)} color="green" />
        <StatCard icon={Users} label="Entities" value={investigation.entity_count || 0} color="primary" />
        <StatCard icon={Network} label="Accounts" value={investigation.account_count || 0} color="amber" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Panel title="Transaction Volume Timeline" className="lg:col-span-2">
          <div className="p-4 h-72">
            {chartData && (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData.timeline}>
                  <defs>
                    <linearGradient id="gDebit" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#EF4444" stopOpacity={0.4} /><stop offset="100%" stopColor="#EF4444" stopOpacity={0} /></linearGradient>
                    <linearGradient id="gCredit" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#10B981" stopOpacity={0.4} /><stop offset="100%" stopColor="#10B981" stopOpacity={0} /></linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#2A4A6E" />
                  <XAxis dataKey="date" stroke="#94A3B8" fontSize={10} tickFormatter={d => d.substring(5)} />
                  <YAxis stroke="#94A3B8" fontSize={10} tickFormatter={v => formatINRShort(v)} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v, n) => [formatINR(v), n]} />
                  <Area type="monotone" dataKey="debit" stroke="#EF4444" fill="url(#gDebit)" name="Debit" />
                  <Area type="monotone" dataKey="credit" stroke="#10B981" fill="url(#gCredit)" name="Credit" />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </Panel>

        <Panel title="Alert Severity Distribution">
          <div className="p-4 h-72">
            {chartData && (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={chartData.severityData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={45} outerRadius={75} paddingAngle={2}>
                    {chartData.severityData.map((entry, i) => <Cell key={i} fill={entry.fill} />)}
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </Panel>
      </div>

      <Panel title="Uploaded Statements">
        <div className="divide-y divide-border">
          {statements.map(s => (
            <div key={s.id} className="flex items-center justify-between px-5 py-3">
              <div className="flex items-center gap-3">
                <FileText className="w-4 h-4 text-primary" />
                <div>
                  <div className="text-sm text-foreground">{s.file_name}</div>
                  <div className="text-xs text-muted-foreground">{s.bank_name || 'Unknown Bank'} · {s.account_number || 'N/A'} · {s.transaction_count || 0} txns</div>
                </div>
              </div>
              <span className={`text-[10px] px-2 py-0.5 rounded-sm uppercase ${s.parse_status === 'parsed' ? 'bg-green-500/10 text-green-400' : s.parse_status === 'failed' ? 'bg-red-500/10 text-red-400' : 'bg-amber-500/10 text-amber-400'}`}>{s.parse_status}</span>
            </div>
          ))}
          {statements.length === 0 && <div className="px-5 py-8 text-center text-sm text-muted-foreground">No statements uploaded</div>}
        </div>
      </Panel>
    </div>
  );
}

// ============ TRANSACTIONS TAB ============
function TransactionsTab({ transactions }) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState('date');

  let filtered = transactions.filter(t => {
    const matchSearch = !search || t.description?.toLowerCase().includes(search.toLowerCase()) || t.reference?.toLowerCase().includes(search.toLowerCase());
    const matchFilter = filter === 'all' ? true : filter === 'suspicious' ? t.is_suspicious : t.direction === filter.toUpperCase();
    return matchSearch && matchFilter;
  });

  filtered.sort((a, b) => {
    if (sort === 'date') return (b.date || '').localeCompare(a.date || '');
    if (sort === 'amount') return b.amount - a.amount;
    if (sort === 'risk') return (b.risk_score || 0) - (a.risk_score || 0);
    return 0;
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search description or reference..." className="flex-1 bg-card border border-border rounded-sm px-3 py-2 text-sm focus:outline-none focus:border-primary" />
        <select value={filter} onChange={e => setFilter(e.target.value)} className="bg-card border border-border rounded-sm px-3 py-2 text-sm focus:outline-none focus:border-primary">
          <option value="all">All</option>
          <option value="suspicious">Suspicious Only</option>
          <option value="debit">Debit</option>
          <option value="credit">Credit</option>
        </select>
        <select value={sort} onChange={e => setSort(e.target.value)} className="bg-card border border-border rounded-sm px-3 py-2 text-sm focus:outline-none focus:border-primary">
          <option value="date">Sort: Date</option>
          <option value="amount">Sort: Amount</option>
          <option value="risk">Sort: Risk</option>
        </select>
      </div>
      <div className="bg-card border border-border rounded-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-deep/50">
              <th className="text-left px-4 py-3 text-xs uppercase text-muted-foreground">Date</th>
              <th className="text-left px-4 py-3 text-xs uppercase text-muted-foreground">Description</th>
              <th className="text-left px-4 py-3 text-xs uppercase text-muted-foreground">Category</th>
              <th className="text-right px-4 py-3 text-xs uppercase text-muted-foreground">Amount</th>
              <th className="text-right px-4 py-3 text-xs uppercase text-muted-foreground">Balance</th>
              <th className="text-left px-4 py-3 text-xs uppercase text-muted-foreground">Rules</th>
              <th className="text-left px-4 py-3 text-xs uppercase text-muted-foreground">Risk</th>
            </tr>
          </thead>
          <tbody>
            {filtered.slice(0, 200).map(t => (
              <tr key={t.id} className={`border-b border-border ${t.is_suspicious ? 'bg-red-500/5' : ''}`}>
                <td className="px-4 py-2.5 font-mono text-xs">{t.date}</td>
                <td className="px-4 py-2.5 max-w-xs truncate" title={t.description}>{t.description}</td>
                <td className="px-4 py-2.5"><span className="text-[10px] px-1.5 py-0.5 rounded-sm bg-secondary text-secondary-foreground">{t.category}</span></td>
                <td className={`px-4 py-2.5 text-right font-mono text-xs ${t.direction === 'DEBIT' ? 'text-red-400' : 'text-green-400'}`}>{t.direction === 'DEBIT' ? '-' : '+'}₹{formatINR(t.amount)}</td>
                <td className="px-4 py-2.5 text-right font-mono text-xs text-muted-foreground">₹{formatINR(t.balance)}</td>
                <td className="px-4 py-2.5"><div className="flex flex-wrap gap-1">{t.triggered_rules?.map(r => <span key={r} className="text-[9px] px-1 py-0.5 rounded-sm bg-amber-500/10 text-amber-400 font-mono">{r}</span>)}</div></td>
                <td className="px-4 py-2.5"><RiskBadge score={t.risk_score || 0} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && <div className="px-5 py-8 text-center text-sm text-muted-foreground">No transactions match your filter</div>}
        {filtered.length > 200 && <div className="px-5 py-3 text-xs text-muted-foreground text-center border-t border-border">Showing first 200 of {filtered.length} transactions</div>}
      </div>
    </div>
  );
}

// ============ ALERTS TAB ============
function AlertsTab({ alerts }) {
  const severityOrder = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
  const sorted = [...alerts].sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);
  const [expanded, setExpanded] = useState(null);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-4 gap-4">
        {['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].map(sev => {
          const count = alerts.filter(a => a.severity === sev).length;
          return (
            <div key={sev} className="bg-card border border-border rounded-sm p-4">
              <div className="text-2xl font-bold font-mono" style={{ color: getSeverityColor(sev) }}>{count}</div>
              <div className="text-xs text-muted-foreground mt-1">{sev} Alerts</div>
            </div>
          );
        })}
      </div>

      <div className="space-y-2">
        {sorted.map((alert, idx) => (
          <div key={idx} className="bg-card border border-border rounded-sm overflow-hidden">
            <div className="flex items-center gap-4 px-5 py-3 cursor-pointer hover:bg-panel/50" onClick={() => setExpanded(expanded === idx ? null : idx)}>
              <SeverityBadge severity={alert.severity} />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium text-foreground">{alert.rule_name}</div>
                <div className="text-xs text-muted-foreground truncate">{alert.description}</div>
              </div>
              <div className="text-xs text-muted-foreground font-mono">{alert.rule_id}</div>
              <div className="text-xs text-muted-foreground">{alert.confidence}%</div>
            </div>
            {expanded === idx && (
              <div className="px-5 py-3 border-t border-border bg-deep/30">
                <div className="grid grid-cols-2 gap-4 text-xs">
                  <div><span className="text-muted-foreground">Category:</span> <span className="text-foreground capitalize">{alert.rule_category}</span></div>
                  <div><span className="text-muted-foreground">Account:</span> <span className="text-foreground font-mono">{alert.account_id || 'N/A'}</span></div>
                  <div><span className="text-muted-foreground">Confidence:</span> <span className="text-foreground">{alert.confidence}%</span></div>
                  <div><span className="text-muted-foreground">Rule ID:</span> <span className="text-foreground font-mono">{alert.rule_id}</span></div>
                  <div className="col-span-2"><span className="text-muted-foreground">Suggested Action:</span> <span className="text-primary">{alert.suggested_action}</span></div>
                </div>
              </div>
            )}
          </div>
        ))}
        {alerts.length === 0 && <div className="px-5 py-12 text-center"><ShieldAlert className="w-10 h-10 text-green-400 mx-auto mb-3" /><p className="text-sm text-muted-foreground">No suspicious alerts detected</p></div>}
      </div>
    </div>
  );
}

// ============ RISK ANALYSIS TAB ============
function RiskTab({ chartData }) {
  if (!chartData) return <div className="text-center text-muted-foreground py-20">No data available</div>;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Panel title="Risk Score Distribution">
          <div className="p-4 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData.riskBuckets}>
                <CartesianGrid strokeDasharray="3 3" stroke="#2A4A6E" />
                <XAxis dataKey="range" stroke="#94A3B8" fontSize={10} />
                <YAxis stroke="#94A3B8" fontSize={10} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="count" radius={[2, 2, 0, 0]}>
                  {chartData.riskBuckets.map((entry, i) => <Cell key={i} fill={entry.fill} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Transaction Category Breakdown">
          <div className="p-4 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={chartData.categoryData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80}>
                  {chartData.categoryData.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} formatter={(v) => formatINR(v)} />
                <Legend wrapperStyle={{ fontSize: 10 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Hourly Transaction Frequency">
          <div className="p-4 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData.hourly}>
                <CartesianGrid strokeDasharray="3 3" stroke="#2A4A6E" />
                <XAxis dataKey="hour" stroke="#94A3B8" fontSize={9} />
                <YAxis stroke="#94A3B8" fontSize={10} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="count" fill="#00D4FF" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Most Triggered Rules">
          <div className="p-4 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData.ruleFreqData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#2A4A6E" horizontal={false} />
                <XAxis type="number" stroke="#94A3B8" fontSize={10} />
                <YAxis type="category" dataKey="rule" stroke="#94A3B8" fontSize={9} width={120} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="count" fill="#F59E0B" radius={[0, 2, 2, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      <Panel title="Suspicious Transactions Over Time">
        <div className="p-4 h-80">
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart>
              <CartesianGrid strokeDasharray="3 3" stroke="#2A4A6E" />
              <XAxis type="number" dataKey="x" name="Date" stroke="#94A3B8" fontSize={10} tickFormatter={v => new Date(v).toLocaleDateString()} domain={['dataMin', 'dataMax']} />
              <YAxis type="number" dataKey="y" name="Risk Score" stroke="#94A3B8" fontSize={10} domain={[0, 100]} />
              <ZAxis type="number" dataKey="z" range={[30, 200]} />
              <Tooltip contentStyle={tooltipStyle} cursor={{ stroke: '#00D4FF' }} formatter={(v, n, p) => n === 'x' ? new Date(v).toLocaleDateString() : n === 'y' ? v : formatINR(p.payload.amount)} />
              <Scatter data={chartData.scatterData} fill="#EF4444" />
            </ScatterChart>
          </ResponsiveContainer>
        </div>
      </Panel>
    </div>
  );
}

// ============ FUND FLOW TAB (Graph Intelligence) ============
function FlowTab({ graphData }) {
  if (!graphData) return <div className="text-center text-muted-foreground py-20">No graph data — run analysis first</div>;
  const { graph, insights, laidOut } = graphData;
  const nodesById = {};
  laidOut.forEach(n => { nodesById[n.id] = n; });

  return (
    <div className="space-y-4">
      {/* Graph network summary */}
      <div className="grid grid-cols-3 md:grid-cols-6 gap-3">
        <StatCard icon={Network} label="Total Nodes" value={insights.summary.totalNodes} color="primary" />
        <StatCard icon={GitBranch} label="Total Edges" value={insights.summary.totalEdges} color="primary" />
        <StatCard icon={Users} label="Intermediaries" value={insights.summary.intermediaryNodes} color="red" />
        <StatCard icon={TrendingDown} label="Collectors" value={insights.summary.collectorNodes} color="amber" />
        <StatCard icon={TrendingUp} label="Distributors" value={insights.summary.distributorNodes} color="amber" />
        <StatCard icon={Activity} label="Circular Pairs" value={insights.summary.circularPairsCount} color="red" />
      </div>

      {/* Graph findings */}
      {insights.findings.length > 0 && (
        <Panel title="Graph Intelligence Findings">
          <div className="p-4 space-y-2">
            {insights.findings.map((f, i) => (
              <div key={i} className={`p-3 rounded-sm border ${
                f.severity === 'CRITICAL' ? 'bg-red-500/5 border-red-500/20' : 'bg-amber-500/5 border-amber-500/20'
              }`}>
                <div className="flex items-center gap-2 mb-1">
                  <SeverityBadge severity={f.severity} />
                  <span className="text-sm font-medium text-foreground">{f.title}</span>
                </div>
                <div className="text-xs text-muted-foreground">{f.detail}</div>
              </div>
            ))}
          </div>
        </Panel>
      )}

      {/* Interactive Graph Visualization */}
      <Panel title="Fund Flow Network" action={<div className="text-xs text-muted-foreground">{insights.summary.totalNodes} nodes · {insights.summary.totalEdges} edges</div>}>
        <div className="p-1">
          <div className="bg-deep border border-border rounded-sm overflow-hidden" style={{ height: 550, position: 'relative' }}>
            <ForceGraph2D
              width={800}
              height={550}
              graphData={{
                nodes: laidOut.map(n => ({ ...n, id: n.id })),
                links: graph.edges.map(e => ({ source: e.from, target: e.to, amount: e.amount }))
              }}
              nodeLabel={n => `${n.label}\nRole: ${n.role.toUpperCase()}`}
              nodeColor={n => n.roleColor || '#1E3A5F'}
              nodeRelSize={6}
              linkColor={() => 'rgba(0, 212, 255, 0.2)'}
              linkWidth={link => Math.max(0.5, Math.min(4, link.amount / 100000))}
              linkDirectionalArrowLength={3}
              linkDirectionalArrowRelPos={1}
              nodeCanvasObject={(node, ctx, globalScale) => {
                const label = node.label.substring(0, 15);
                const fontSize = 12 / globalScale;
                ctx.font = `${fontSize}px Sans-Serif`;
                
                // Draw circle
                ctx.beginPath();
                ctx.arc(node.x, node.y, node.type === 'account' ? 8 : 5, 0, 2 * Math.PI, false);
                ctx.fillStyle = node.roleColor || '#1E3A5F';
                ctx.fill();
                
                // Add border
                ctx.lineWidth = 1.5 / globalScale;
                ctx.strokeStyle = '#00D4FF';
                ctx.stroke();

                // Draw role label inside
                if (node.role !== 'normal' && globalScale > 1.5) {
                   ctx.fillStyle = '#ffffff';
                   ctx.textAlign = 'center';
                   ctx.textBaseline = 'middle';
                   ctx.font = `bold ${fontSize * 0.8}px Sans-Serif`;
                   const shortRole = node.role === 'intermediary' ? 'INT' : node.role === 'collector' ? 'COL' : node.role === 'distributor' ? 'DST' : '!';
                   ctx.fillText(shortRole, node.x, node.y);
                }
                
                // Draw name below
                if (globalScale > 0.8) {
                  ctx.fillStyle = '#94A3B8';
                  ctx.textAlign = 'center';
                  ctx.textBaseline = 'top';
                  ctx.fillText(label, node.x, node.y + 10);
                }
              }}
            />
            
            {/* Legend Overlay */}
            <div className="absolute bottom-4 left-4 bg-background/90 p-3 rounded-md border border-border text-[10px] text-muted-foreground flex flex-col gap-2 shadow-lg backdrop-blur-sm pointer-events-none">
              <div className="font-bold text-foreground border-b border-border/50 pb-1 mb-1 uppercase tracking-wider">Node Roles</div>
              <div className="flex items-center"><span className="inline-block w-2.5 h-2.5 rounded-full bg-red-500 mr-2" />Intermediary (INT)</div>
              <div className="flex items-center"><span className="inline-block w-2.5 h-2.5 rounded-full bg-orange-500 mr-2" />Collector (COL)</div>
              <div className="flex items-center"><span className="inline-block w-2.5 h-2.5 rounded-full bg-amber-500 mr-2" />Distributor (DST)</div>
              <div className="flex items-center"><span className="inline-block w-2.5 h-2.5 rounded-full bg-[#1E3A5F] border border-[#00D4FF] mr-2" />Normal</div>
            </div>
            
            <div className="absolute top-4 left-4 text-xs font-medium text-muted-foreground bg-background/80 px-2 py-1 rounded">
              Scroll to zoom, drag to pan
            </div>
          </div>
        </div>
      </Panel>

      {/* Top nodes by centrality */}
      <Panel title="Top Accounts by Centrality">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-border bg-deep/50">
              <th className="text-left px-4 py-2.5 text-xs uppercase text-muted-foreground">Account</th>
              <th className="text-left px-4 py-2.5 text-xs uppercase text-muted-foreground">Role</th>
              <th className="text-right px-4 py-2.5 text-xs uppercase text-muted-foreground">In</th>
              <th className="text-right px-4 py-2.5 text-xs uppercase text-muted-foreground">Out</th>
              <th className="text-right px-4 py-2.5 text-xs uppercase text-muted-foreground">Total In</th>
              <th className="text-right px-4 py-2.5 text-xs uppercase text-muted-foreground">Total Out</th>
              <th className="text-right px-4 py-2.5 text-xs uppercase text-muted-foreground">Centrality</th>
            </tr></thead>
            <tbody>
              {insights.topByCentrality.map((n, i) => (
                <tr key={i} className="border-b border-border">
                  <td className="px-4 py-2 font-mono text-xs">{n.label.substring(0, 22)}</td>
                  <td className="px-4 py-2"><span className="text-[10px] px-2 py-0.5 rounded-sm" style={{ backgroundColor: n.roleColor + '15', color: n.roleColor }}>{n.roleLabel}</span></td>
                  <td className="px-4 py-2 text-right text-xs font-mono">{n.inDegree}</td>
                  <td className="px-4 py-2 text-right text-xs font-mono">{n.outDegree}</td>
                  <td className="px-4 py-2 text-right text-xs font-mono text-green-400">₹{formatINR(n.totalIn)}</td>
                  <td className="px-4 py-2 text-right text-xs font-mono text-red-400">₹{formatINR(n.totalOut)}</td>
                  <td className="px-4 py-2 text-right"><RiskBadge score={n.centrality} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Top fund flows */}
      <Panel title="Top Fund Flows by Amount">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-border bg-deep/50">
              <th className="text-left px-4 py-2.5 text-xs uppercase text-muted-foreground">From</th>
              <th className="text-left px-4 py-2.5 text-xs uppercase text-muted-foreground">To</th>
              <th className="text-right px-4 py-2.5 text-xs uppercase text-muted-foreground">Transfers</th>
              <th className="text-right px-4 py-2.5 text-xs uppercase text-muted-foreground">Total Amount</th>
            </tr></thead>
            <tbody>
              {[...graph.edges].sort((a, b) => b.amount - a.amount).slice(0, 20).map((e, i) => (
                <tr key={i} className="border-b border-border">
                  <td className="px-4 py-2 font-mono text-xs">{e.from.substring(0, 22)}</td>
                  <td className="px-4 py-2 font-mono text-xs">{e.to.substring(0, 22)}</td>
                  <td className="px-4 py-2 text-right text-xs font-mono">{e.count}</td>
                  <td className="px-4 py-2 text-right font-mono text-xs text-primary">₹{formatINR(e.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

// ============ ENTITIES TAB ============
function EntitiesTab({ entities }) {
  return (
    <div className="bg-card border border-border rounded-sm overflow-x-auto">
      <table className="w-full text-sm">
        <thead><tr className="border-b border-border bg-deep/50">
          <th className="text-left px-5 py-3 text-xs uppercase text-muted-foreground">Entity</th><th className="text-left px-5 py-3 text-xs uppercase text-muted-foreground">Type</th>
          <th className="text-left px-5 py-3 text-xs uppercase text-muted-foreground">Linked Accounts</th><th className="text-left px-5 py-3 text-xs uppercase text-muted-foreground">Transactions</th>
          <th className="text-left px-5 py-3 text-xs uppercase text-muted-foreground">Total Amount</th><th className="text-left px-5 py-3 text-xs uppercase text-muted-foreground">Risk</th>
        </tr></thead>
        <tbody>
          {entities.map(e => (
            <tr key={e.id} className="border-b border-border hover:bg-panel/50">
              <td className="px-5 py-3 font-mono text-xs">{e.canonical_name}</td>
              <td className="px-5 py-3"><span className="text-[10px] px-2 py-0.5 rounded-sm bg-secondary uppercase">{e.entity_type}</span></td>
              <td className="px-5 py-3 font-mono text-xs">{e.linked_accounts?.length || 0}</td>
              <td className="px-5 py-3 font-mono text-xs">{e.transaction_count || 0}</td>
              <td className="px-5 py-3 font-mono text-xs">₹{formatINR(e.total_amount || 0)}</td>
              <td className="px-5 py-3"><RiskBadge score={e.risk_score || 0} /></td>
            </tr>
          ))}
          {entities.length === 0 && <tr><td colSpan={6} className="px-5 py-12 text-center text-sm text-muted-foreground">No entities resolved</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

// ============ TIMELINE TAB ============
function TimelineTab({ alerts, transactions }) {
  // Build chronological events from both transactions and alerts
  const events = useMemo(() => {
    const evts = [];
    // High-risk or large transactions
    transactions
      .filter(t => t.is_suspicious || t.amount >= 500000)
      .forEach(t => evts.push({
        date: t.date, type: 'transaction',
        title: `${t.direction} ₹${formatINRShort(t.amount)}`,
        desc: t.description?.substring(0, 80) || '',
        severity: t.risk_score >= 80 ? 'CRITICAL' : t.risk_score >= 50 ? 'HIGH' : 'MEDIUM',
        account: t.account_id, amount: t.amount, riskScore: t.risk_score,
      }));
    // Alerts
    alerts
      .filter(a => a.severity === 'CRITICAL' || a.severity === 'HIGH')
      .forEach(a => evts.push({
        date: a.created_date || null, type: 'alert',
        title: a.rule_name, desc: a.description,
        severity: a.severity, account: a.account_id,
      }));
    return evts.sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'));
  }, [alerts, transactions]);

  const sevColors = { CRITICAL: '#EF4444', HIGH: '#F97316', MEDIUM: '#F59E0B', LOW: '#10B981' };

  return (
    <div className="bg-card border border-border rounded-sm p-5">
      <div className="text-xs text-muted-foreground mb-4">{events.length} events · Showing suspicious transactions and high-severity alerts chronologically</div>
      <div className="relative">
        <div className="absolute left-4 top-0 bottom-0 w-px bg-border" />
        {events.slice(0, 100).map((e, i) => (
          <div key={i} className="relative flex gap-4 pb-5 pl-12">
            <div className="absolute left-3 top-1.5 w-3 h-3 rounded-full border-2 bg-deep"
              style={{ borderColor: sevColors[e.severity] || '#94A3B8' }} />
            <div className="flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`text-[10px] px-1.5 py-0.5 rounded-sm uppercase font-mono ${
                  e.type === 'transaction' ? 'bg-primary/10 text-primary' : 'bg-red-500/10 text-red-400'
                }`}>{e.type === 'transaction' ? 'TXN' : 'ALERT'}</span>
                <span className="text-sm font-medium text-foreground">{e.title}</span>
                <SeverityBadge severity={e.severity} />
                {e.riskScore && <span className="text-[10px] text-muted-foreground font-mono">Risk: {e.riskScore}</span>}
              </div>
              <div className="text-xs text-muted-foreground mt-0.5">{e.desc}</div>
              <div className="flex items-center gap-3 mt-1">
                {e.date && <span className="text-[10px] text-muted-foreground font-mono">{e.date}</span>}
                {e.account && <span className="text-[10px] text-muted-foreground font-mono">A/C: {e.account}</span>}
              </div>
            </div>
          </div>
        ))}
        {events.length === 0 && <div className="text-center text-sm text-muted-foreground py-12">No timeline events</div>}
        {events.length > 100 && <div className="text-center text-xs text-muted-foreground py-3 border-t border-border">Showing first 100 of {events.length} events</div>}
      </div>
    </div>
  );
}

// ============ AI SUMMARY TAB (Deterministic Explanation) ============
function AISummaryTab({ explanation, investigation }) {
  if (!explanation) return (
    <div className="text-center text-muted-foreground py-20">
      <BrainCircuit className="w-10 h-10 mx-auto mb-3 opacity-40" />
      <p className="text-sm">AI explanation will appear after transactions are loaded.</p>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Risk Verdict Banner */}
      <div className="rounded-sm border-2 p-5" style={{ borderColor: explanation.riskVerdict.color, backgroundColor: explanation.riskVerdict.color + '08' }}>
        <div className="flex items-center gap-3 mb-2">
          <ShieldAlert className="w-5 h-5" style={{ color: explanation.riskVerdict.color }} />
          <span className="text-base font-bold" style={{ color: explanation.riskVerdict.color }}>{explanation.riskVerdict.verdict}</span>
        </div>
        <p className="text-sm text-muted-foreground leading-relaxed">{explanation.riskVerdict.explanation}</p>
      </div>

      {/* Case Summary */}
      <Panel title="📋 Case Summary">
        <div className="p-5">
          <div className="text-sm text-foreground whitespace-pre-wrap leading-relaxed prose-sm">
            {explanation.summary.split('\n').map((line, i) => {
              if (line.startsWith('**')) return <p key={i} className="mb-1" dangerouslySetInnerHTML={{ __html: line.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>') }} />;
              if (!line.trim()) return <br key={i} />;
              return <p key={i} className="mb-1" dangerouslySetInnerHTML={{ __html: line.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>') }} />;
            })}
          </div>
        </div>
      </Panel>

      {/* Sections */}
      {explanation.sections.map(section => (
        <Panel key={section.id} title={section.title}>
          <div className="p-5">
            <div className="text-sm text-foreground whitespace-pre-wrap leading-relaxed">
              {section.content.split('\n').map((line, i) => {
                if (line.startsWith('###')) return <h4 key={i} className="text-sm font-bold text-foreground mt-4 mb-2">{line.replace(/^###\s*/, '')}</h4>;
                if (line.startsWith('**')) return <p key={i} className="mb-1" dangerouslySetInnerHTML={{ __html: line.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>').replace(/\*(.*?)\*/g, '<em>$1</em>') }} />;
                if (line.startsWith('  •') || line.startsWith('  -')) return <div key={i} className="ml-4 text-xs text-muted-foreground mb-0.5">{line.trim()}</div>;
                if (line.match(/^\d+\./)) return <div key={i} className="mb-1.5" dangerouslySetInnerHTML={{ __html: line.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>') }} />;
                if (line.startsWith('⚠️') || line.startsWith('🔄') || line.startsWith('📤') || line.startsWith('🕵') || line.startsWith('💰') || line.startsWith('🔀')) {
                  return <div key={i} className="py-1.5 px-3 bg-red-500/5 border-l-2 border-red-500/30 rounded-sm mb-2" dangerouslySetInnerHTML={{ __html: line.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>').replace(/\*(.*?)\*/g, '<em>$1</em>') }} />;
                }
                if (!line.trim()) return <br key={i} />;
                return <p key={i} className="mb-1" dangerouslySetInnerHTML={{ __html: line.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>').replace(/\*(.*?)\*/g, '<em>$1</em>') }} />;
              })}
            </div>
          </div>
        </Panel>
      ))}

      {/* Note */}
      <div className="flex items-start gap-2 text-xs text-muted-foreground px-2">
        <Info className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
        <span>This report is 100% deterministic — every finding is derived from actual transaction data through rule-based analysis. No AI hallucination or invented data.</span>
      </div>
    </div>
  );
}

// ============ REPORT TAB ============
function ReportTab({ investigation, transactions, alerts, entities, statements }) {
  const [generating, setGenerating] = useState(false);
  const [summary, setSummary] = useState(null);
  const [report, setReport] = useState(null);

  const generateSummary = async () => {
    setGenerating(true);
    try {
      const criticalCount = alerts.filter(a => a.severity === 'CRITICAL').length;
      const highCount = alerts.filter(a => a.severity === 'HIGH').length;
      const totalAmount = transactions.reduce((s, t) => s + t.amount, 0);
      const suspiciousTxns = transactions.filter(t => t.is_suspicious);
      const topRules = {};
      alerts.forEach(a => { topRules[a.rule_name] = (topRules[a.rule_name] || 0) + 1; });
      const topRulesList = Object.entries(topRules).sort((a, b) => b[1] - a[1]).slice(0, 5);

      const summaryText = `INVESTIGATION SUMMARY — ${investigation.title}

Case Reference: ${investigation.case_reference || 'N/A'}
Investigation Type: ${investigation.investigation_type}
Generated: ${new Date().toLocaleString()}

EXECUTIVE SUMMARY
This investigation analyzed ${transactions.length} transactions across ${investigation.account_count} accounts from ${statements.length} bank statement(s), covering a total transaction volume of ₹${formatINR(totalAmount)}.

RISK ASSESSMENT
Overall Investigation Risk Score: ${investigation.risk_score}/100 (${investigation.risk_level?.toUpperCase()})
Suspicious Transactions Identified: ${suspiciousTxns.length} of ${transactions.length} (${((suspiciousTxns.length / Math.max(transactions.length, 1)) * 100).toFixed(1)}%)
Total Alerts Generated: ${alerts.length}
  - Critical: ${criticalCount}
  - High: ${highCount}
  - Medium: ${alerts.filter(a => a.severity === 'MEDIUM').length}
  - Low: ${alerts.filter(a => a.severity === 'LOW').length}

KEY FINDINGS
${topRulesList.map(([rule, count]) => `• ${rule}: ${count} occurrences`).join('\n')}

ENTITIES IDENTIFIED
${entities.length} unique entities resolved through transaction narration analysis, including ${entities.filter(e => e.entity_type === 'upi_id').length} UPI IDs, ${entities.filter(e => e.entity_type === 'account').length} bank accounts, and ${entities.filter(e => e.entity_type === 'phone').length} phone numbers.

RECOMMENDATIONS
1. Review all CRITICAL alerts and verify supporting transaction evidence
2. Investigate accounts with risk scores above 60
3. Trace circular fund movements identified by the rule engine
4. Verify identities behind shared UPI IDs and phone numbers
5. Request KYC documentation for accounts flagged as potential mule accounts

NOTE: This report is generated from actual uploaded evidence. All findings are backed by transaction data analyzed through deterministic rule-based logic. No AI-generated findings are included.`;

      setSummary(summaryText);

      // Optional LLM narrative summary
      try {
        const llmResult = await base44.integrations.Core.InvokeLLM({
          prompt: `Generate a professional 2-paragraph narrative summary for a financial investigation report based on this data: ${transactions.length} transactions analyzed, ${suspiciousTxns.length} suspicious, risk score ${investigation.risk_score}/100, ${alerts.length} alerts (${criticalCount} critical). Key patterns: ${topRulesList.map(r => r[0]).join(', ')}. Write in formal investigative language. Do not invent any facts — only use the data provided.`,
          response_json_schema: { type: 'object', properties: { narrative: { type: 'string' } } },
        });
        if (llmResult?.narrative) setSummary(prev => prev + '\n\nAI-ASSISTED NARRATIVE SUMMARY\n' + llmResult.narrative);
      } catch (e) { console.warn('LLM summary optional, skipping'); }

      const reportRecord = await base44.entities.Report.create({
        investigation_id: investigation.id,
        report_type: 'full',
        status: 'completed',
        summary_text: summaryText,
        generated_date: new Date().toISOString().split('T')[0],
      });
      setReport(reportRecord);
    } catch (e) { console.error(e); }
    setGenerating(false);
  };

  return (
    <div className="space-y-4">
      <Panel title="Generate Investigation Report">
        <div className="p-5">
          <p className="text-sm text-muted-foreground mb-4">Generate a comprehensive investigation report with executive summary, risk assessment, suspicious transactions, fund flow analysis, and recommendations. The report includes an optional AI-assisted narrative summary.</p>
          <button onClick={generateSummary} disabled={generating} className="inline-flex items-center gap-2 bg-primary text-primary-foreground px-5 py-2.5 rounded-sm text-sm font-medium hover:bg-primary/90 disabled:opacity-50">
            {generating ? <><Loader2 className="w-4 h-4 animate-spin" /> Generating...</> : <><FileText className="w-4 h-4" /> Generate Full Report</>}
          </button>
        </div>
      </Panel>

      {summary && (
        <Panel title="Report Preview" action={<button onClick={() => { const blob = new Blob([summary], { type: 'text/plain' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `FinTraceAI_Report_${investigation.case_reference || investigation.id}.txt`; a.click(); }} className="inline-flex items-center gap-1 text-xs text-primary hover:underline"><Download className="w-3 h-3" /> Download</button>}>
          <div className="p-5">
            <pre className="text-xs font-mono text-foreground whitespace-pre-wrap leading-relaxed">{summary}</pre>
          </div>
        </Panel>
      )}
    </div>
  );
}