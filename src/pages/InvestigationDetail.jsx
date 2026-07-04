import React, { useEffect, useState, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import { base44 } from '@/api/apiClient';
import fintraceClient from '@/api/fintraceClient';
import {
  Loader2, AlertTriangle, ArrowLeft, Download, FileText, Network, Clock,
  TrendingUp, TrendingDown, Activity, Database, Users,
  BarChart3, ListOrdered, GitBranch, ShieldAlert, MessageSquare, Send, ThumbsUp, ThumbsDown
} from 'lucide-react';
import {
  BarChart, Bar, PieChart, Pie, Cell, AreaChart, Area,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, ScatterChart, Scatter, ZAxis
} from 'recharts';
import { RiskBadge, SeverityBadge, Panel, StatCard } from '@/components/ui/fintrace';
import { formatINR, formatINRShort, getSeverityColor } from '@/lib/analysisUtils';

const TABS = [
  { key: 'overview', label: 'Overview', icon: Activity },
  { key: 'transactions', label: 'Transactions', icon: ListOrdered },
  { key: 'alerts', label: 'Suspicious Alerts', icon: AlertTriangle },
  { key: 'risk', label: 'Risk Analysis', icon: BarChart3 },
  { key: 'flow', label: 'Fund Flow', icon: GitBranch },
  { key: 'entities', label: 'Entities', icon: Users },
  { key: 'timeline', label: 'Timeline', icon: Clock },
  { key: 'query', label: 'AI Query', icon: MessageSquare },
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

  const chartData = useMemo(() => {
    if (transactions.length === 0) return null;
    // Timeline
    const byDate = {};
    transactions.forEach(t => {
      if (!t.date) return;
      if (!byDate[t.date]) byDate[t.date] = { date: t.date, debit: 0, credit: 0, count: 0 };
      if (t.direction === 'DEBIT') byDate[t.date].debit += t.amount;
      else byDate[t.date].credit += t.amount;
      byDate[t.date].count++;
    });
    const timeline = Object.values(byDate).sort((a, b) => a.date.localeCompare(b.date));

    // Risk Distribution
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

    // Top Suspicious
    const topSuspicious = [...transactions].filter(t => t.is_suspicious).sort((a, b) => b.risk_score - a.risk_score).slice(0, 12);

    // Category
    const catMap = {};
    transactions.forEach(t => { catMap[t.category] = (catMap[t.category] || 0) + t.amount; });
    const categoryData = Object.entries(catMap).map(([name, value]) => ({ name, value }));

    // Hourly
    const hourly = Array.from({ length: 24 }, (_, h) => ({ hour: `${h}:00`, count: 0, amount: 0 }));
    transactions.forEach(t => {
      const hour = t.time ? parseInt(t.time.split(':')[0], 10) : new Date(t.date || Date.now()).getHours();
      if (hour >= 0 && hour < 24) { hourly[hour].count++; hourly[hour].amount += t.amount; }
    });

    // Alert Severity
    const sevMap = { LOW: 0, MEDIUM: 0, HIGH: 0, CRITICAL: 0 };
    alerts.forEach(a => { sevMap[a.severity]++; });
    const severityData = Object.entries(sevMap).map(([name, value]) => ({ name, value, fill: getSeverityColor(name) }));

    // Rule Frequency
    const ruleFreq = {};
    alerts.forEach(a => { ruleFreq[a.rule_name] = (ruleFreq[a.rule_name] || 0) + 1; });
    const ruleFreqData = Object.entries(ruleFreq).map(([rule, count]) => ({ rule: rule.substring(0, 30), count })).sort((a, b) => b.count - a.count).slice(0, 10);

    // Suspicious Scatter
    const scatterData = transactions.filter(t => t.is_suspicious).map(t => ({
      x: new Date(t.date).getTime(),
      y: t.risk_score,
      z: t.amount / 1000,
      amount: t.amount,
      desc: t.description,
    }));

    return { timeline, riskBuckets, topSuspicious, categoryData, hourly, severityData, ruleFreqData, scatterData };
  }, [transactions, alerts]);

  if (loading) return <div className="flex items-center justify-center h-96"><Loader2 className="w-8 h-8 text-primary animate-spin" /></div>;
  if (!investigation) return <div className="text-center text-muted-foreground py-20">Investigation not found</div>;

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link to="/investigations" className="text-muted-foreground hover:text-foreground"><ArrowLeft className="w-4 h-4" /></Link>
          <div>
            <h2 className="text-xl font-bold text-foreground">{investigation.title}</h2>
            <div className="flex items-center gap-3 mt-1">
              <span className="text-xs text-muted-foreground">{investigation.case_reference || 'No ref'}</span>
              <span className="text-xs text-muted-foreground">·</span>
              <span className="text-xs text-muted-foreground capitalize">{investigation.investigation_type?.replace('_', ' ')}</span>
              <span className="text-xs text-muted-foreground">·</span>
              <span className="text-xs text-muted-foreground">{new Date(investigation.created_date).toLocaleDateString()}</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-right">
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Investigation Risk</div>
            <RiskBadge score={investigation.risk_score || 0} level={investigation.risk_level} />
          </div>
          <span className={`text-[10px] px-3 py-1 rounded-sm uppercase tracking-wide ${investigation.status === 'completed' ? 'bg-green-500/10 text-green-400' : 'bg-amber-500/10 text-amber-400'}`}>{investigation.status}</span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-border overflow-x-auto scrollbar-thin">
        {TABS.map(tab => (
          <button key={tab.key} onClick={() => setActiveTab(tab.key)} className={`flex items-center gap-2 px-4 py-2.5 text-sm whitespace-nowrap border-b-2 transition-colors ${activeTab === tab.key ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}>
            <tab.icon className="w-3.5 h-3.5" /> {tab.label}
            {tab.key === 'alerts' && alerts.length > 0 && <span className="text-[10px] bg-red-500/20 text-red-400 px-1.5 rounded-sm">{alerts.length}</span>}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {activeTab === 'overview' && <OverviewTab investigation={investigation} transactions={transactions} alerts={alerts} entities={entities} statements={statements} chartData={chartData} />}
      {activeTab === 'transactions' && <TransactionsTab transactions={transactions} />}
      {activeTab === 'alerts' && <AlertsTab alerts={alerts} transactions={transactions} />}
      {activeTab === 'risk' && <RiskTab chartData={chartData} />}
      {activeTab === 'flow' && <FlowTab transactions={transactions} entities={entities} />}
      {activeTab === 'entities' && <EntitiesTab entities={entities} />}
      {activeTab === 'timeline' && <TimelineTab alerts={alerts} transactions={transactions} />}
      {activeTab === 'query' && <QueryTab investigationId={id} />}
      {activeTab === 'report' && <ReportTab investigation={investigation} transactions={transactions} alerts={alerts} entities={entities} statements={statements} />}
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

// ============ FUND FLOW TAB (Custom SVG Graph) ============
function FlowTab({ transactions, entities }) {
  const [graph, setGraph] = useState({ nodes: [], edges: [] });

  useEffect(() => {
    const nodeMap = new Map();
    const edges = [];
    transactions.forEach(t => {
      const from = t.account_id || 'unknown';
      if (!nodeMap.has(from)) nodeMap.set(from, { id: from, type: 'account', label: from?.substring(0, 12), txns: 0 });
      nodeMap.get(from).txns++;
      const ids = t.description?.match(/[a-zA-Z0-9.\-_]{2,}@[a-zA-Z]{2,}/g);
      if (ids) {
        ids.forEach(upi => {
          if (!nodeMap.has(upi)) nodeMap.set(upi, { id: upi, type: 'upi', label: upi, txns: 0 });
          nodeMap.get(upi).txns++;
          edges.push({ source: from, target: upi, amount: t.amount, direction: t.direction });
        });
      }
    });
    // Position nodes in a circle
    const nodes = Array.from(nodeMap.values());
    const radius = Math.max(120, nodes.length * 15);
    nodes.forEach((n, i) => {
      const angle = (i / nodes.length) * 2 * Math.PI;
      n.x = 250 + radius * Math.cos(angle);
      n.y = 200 + radius * Math.sin(angle);
    });
    setGraph({ nodes, edges });
  }, [transactions]);

  return (
    <div className="space-y-4">
      <Panel title="Fund Flow Network Graph" action={<div className="text-xs text-muted-foreground">{graph.nodes.length} nodes · {graph.edges.length} edges</div>}>
        <div className="p-4">
          <div className="bg-deep border border-border rounded-sm overflow-auto" style={{ minHeight: 420 }}>
            <svg width="100%" height="420" viewBox="0 0 500 400">
              {graph.edges.map((e, i) => {
                const s = graph.nodes.find(n => n.id === e.source);
                const t = graph.nodes.find(n => n.id === e.target);
                if (!s || !t) return null;
                return <line key={i} x1={s.x} y1={s.y} x2={t.x} y2={t.y} stroke="#00D4FF" strokeWidth={Math.max(0.5, Math.min(4, e.amount / 100000))} strokeOpacity={0.3} markerEnd="url(#arrow)" />;
              })}
              {graph.nodes.map(n => (
                <g key={n.id}>
                  <circle cx={n.x} cy={n.y} r={n.type === 'account' ? 12 : 8} fill={n.type === 'account' ? '#1E3A5F' : '#0D1B2A'} stroke="#00D4FF" strokeWidth={n.type === 'account' ? 2 : 1} />
                  <text x={n.x} y={n.y + n.type === 'account' ? 28 : 22} textAnchor="middle" fill="#94A3B8" fontSize="9" fontFamily="monospace">{n.label}</text>
                </g>
              ))}
              <defs>
                <marker id="arrow" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6 Z" fill="#00D4FF" opacity={0.5} /></marker>
              </defs>
            </svg>
          </div>
        </div>
      </Panel>

      <Panel title="Top Fund Flows">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-border bg-deep/50"><th className="text-left px-5 py-3 text-xs uppercase text-muted-foreground">From</th><th className="text-left px-5 py-3 text-xs uppercase text-muted-foreground">To</th><th className="text-right px-5 py-3 text-xs uppercase text-muted-foreground">Amount</th></tr></thead>
            <tbody>
              {graph.edges.sort((a, b) => b.amount - a.amount).slice(0, 20).map((e, i) => (
                <tr key={i} className="border-b border-border">
                  <td className="px-5 py-2.5 font-mono text-xs">{e.source?.substring(0, 20)}</td>
                  <td className="px-5 py-2.5 font-mono text-xs">{e.target?.substring(0, 20)}</td>
                  <td className="px-5 py-2.5 text-right font-mono text-xs text-primary">₹{formatINR(e.amount)}</td>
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
  const events = alerts.map(a => ({ date: a.created_date, type: 'alert', title: a.rule_name, desc: a.description, severity: a.severity })).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  return (
    <div className="bg-card border border-border rounded-sm p-5">
      <div className="relative">
        <div className="absolute left-4 top-0 bottom-0 w-px bg-border"></div>
        {events.map((e, i) => (
          <div key={i} className="relative flex gap-4 pb-6 pl-12">
            <div className="absolute left-3 top-1 w-3 h-3 rounded-full border-2 border-primary bg-deep"></div>
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-foreground">{e.title}</span>
                <SeverityBadge severity={e.severity} />
              </div>
              <div className="text-xs text-muted-foreground mt-0.5">{e.desc}</div>
              <div className="text-[10px] text-muted-foreground mt-1 font-mono">{e.date ? new Date(e.date).toLocaleString() : ''}</div>
            </div>
          </div>
        ))}
        {events.length === 0 && <div className="text-center text-sm text-muted-foreground py-12">No timeline events</div>}
      </div>
    </div>
  );
}

// ============ QUERY TAB ============
function QueryTab({ investigationId }) {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState([]);
  const [suggestions, setSuggestions] = useState([]);
  const [currentAnswer, setCurrentAnswer] = useState(null);

  useEffect(() => {
    loadSuggestions();
    loadHistory();
  }, [investigationId]);

  const loadSuggestions = async () => {
    try {
      const data = await fintraceClient.getQuerySuggestions(investigationId);
      setSuggestions(data.suggestions || []);
    } catch (e) {
      console.error('Failed to load suggestions:', e);
    }
  };

  const loadHistory = async () => {
    try {
      const data = await fintraceClient.getQueryHistory(investigationId);
      setHistory(data || []);
    } catch (e) {
      console.error('Failed to load history:', e);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!question.trim()) return;

    setLoading(true);
    try {
      const response = await fintraceClient.askQuestion(investigationId, question);
      setCurrentAnswer(response);
      setHistory([{ ...response, question }, ...history]);
      setQuestion('');
    } catch (error) {
      setCurrentAnswer({
        answer: `Error: ${error.message}`,
        citations: [],
        success: false
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSuggestionClick = (suggestion) => {
    setQuestion(suggestion.question);
  };

  const handleFeedback = async (queryId, helpful) => {
    try {
      await fintraceClient.submitFeedback(queryId, helpful);
      // Update local history
      setHistory(history.map(h => h.id === queryId ? { ...h, helpful } : h));
    } catch (e) {
      console.error('Failed to submit feedback:', e);
    }
  };

  return (
    <div className="space-y-4">
      <Panel title="AI Investigation Query" className="min-h-[600px]">
        <div className="flex gap-4">
          {/* Chat Area */}
          <div className="flex-1 space-y-4">
            {/* Suggestions */}
            {suggestions.length > 0 && history.length === 0 && (
              <div className="mb-4">
                <div className="text-xs text-muted-foreground mb-2">Suggested questions:</div>
                <div className="flex flex-wrap gap-2">
                  {suggestions.slice(0, 6).map((suggestion, idx) => (
                    <button
                      key={idx}
                      onClick={() => handleSuggestionClick(suggestion)}
                      className="text-xs px-3 py-1.5 bg-secondary hover:bg-secondary/80 rounded-sm text-secondary-foreground transition-colors"
                    >
                      {suggestion.question}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Current Answer */}
            {currentAnswer && (
              <div className="bg-deep/30 border border-border rounded-sm p-4 space-y-3">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center">
                    <MessageSquare className="w-4 h-4 text-primary" />
                  </div>
                  <div className="flex-1">
                    <div className="text-sm text-foreground whitespace-pre-wrap">{currentAnswer.answer}</div>
                    {currentAnswer.citations && currentAnswer.citations.length > 0 && (
                      <div className="mt-3 pt-3 border-t border-border">
                        <div className="text-xs text-muted-foreground mb-2">Evidence citations:</div>
                        <div className="flex flex-wrap gap-2">
                          {currentAnswer.citations.map((citation, idx) => (
                            <span key={idx} className="text-[10px] px-2 py-0.5 bg-primary/10 text-primary rounded-sm">
                              {citation.reference}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
                {currentAnswer.success && (
                  <div className="flex items-center gap-2 pt-2 border-t border-border">
                    <button
                      onClick={() => handleFeedback(currentAnswer.id, true)}
                      className="text-xs flex items-center gap-1 text-muted-foreground hover:text-green-400 transition-colors"
                    >
                      <ThumbsUp className="w-3 h-3" /> Helpful
                    </button>
                    <button
                      onClick={() => handleFeedback(currentAnswer.id, false)}
                      className="text-xs flex items-center gap-1 text-muted-foreground hover:text-red-400 transition-colors"
                    >
                      <ThumbsDown className="w-3 h-3" /> Not helpful
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Input Form */}
            <form onSubmit={handleSubmit} className="flex gap-2">
              <input
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask a question about this investigation..."
                className="flex-1 bg-card border border-border rounded-sm px-4 py-2 text-sm focus:outline-none focus:border-primary"
                disabled={loading}
              />
              <button
                type="submit"
                disabled={loading || !question.trim()}
                className="px-4 py-2 bg-primary hover:bg-primary/90 text-primary-foreground rounded-sm text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                {loading ? 'Thinking...' : 'Ask'}
              </button>
            </form>
          </div>

          {/* History Sidebar */}
          <div className="w-64 border-l border-border pl-4">
            <div className="text-xs text-muted-foreground mb-3">Query History</div>
            <div className="space-y-2 max-h-[500px] overflow-y-auto">
              {history.map((item, idx) => (
                <div
                  key={idx}
                  className="p-2 bg-deep/20 rounded-sm cursor-pointer hover:bg-deep/30 transition-colors"
                  onClick={() => {
                    setCurrentAnswer(item);
                    setQuestion(item.question);
                  }}
                >
                  <div className="text-xs text-foreground line-clamp-2">{item.question}</div>
                  <div className="text-[10px] text-muted-foreground mt-1">
                    {new Date(item.created_at).toLocaleString()}
                  </div>
                </div>
              ))}
              {history.length === 0 && (
                <div className="text-xs text-muted-foreground text-center py-4">
                  No queries yet
                </div>
              )}
            </div>
          </div>
        </div>
      </Panel>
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