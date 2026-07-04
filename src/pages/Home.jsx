import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { base44 } from '@/api/apiClient';
import { ShieldCheck, FolderSearch, AlertTriangle, TrendingUp, ArrowRight, Activity, Database, Cpu, Zap } from 'lucide-react';
import { Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { StatCard, Panel, RiskBadge } from '@/components/ui/fintrace';

const RISK_COLORS = { low: '#10B981', moderate: '#F59E0B', elevated: '#F97316', high: '#EF4444', critical: '#DC2626' };

export default function Home() {
  const [stats, setStats] = useState({ investigations: 0, active: 0, alerts: 0, transactions: 0 });
  const [recent, setRecent] = useState([]);
  const [riskDist, setRiskDist] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const investigations = await base44.entities.Investigation.list('-created_date', 100);
        setRecent(investigations);
        const active = investigations.filter(i => !['completed', 'archived'].includes(i.status)).length;
        const alerts = await base44.entities.Alert.list('-created_date', 1);
        const allAlerts = await base44.entities.Alert.list('-created_date', 500);
        setStats({
          investigations: investigations.length,
          active,
          alerts: allAlerts.length,
          transactions: investigations.reduce((s, i) => s + (i.total_transactions || 0), 0),
        });
        const dist = ['low', 'moderate', 'elevated', 'high', 'critical'].map(level => ({
          level: level.toUpperCase(),
          count: investigations.filter(i => i.risk_level === level).length,
          color: RISK_COLORS[level],
        }));
        setRiskDist(dist);
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) return <div className="flex items-center justify-center h-96"><div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin"></div></div>;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Hero */}
      <div className="relative overflow-hidden bg-card border border-border rounded-sm p-8">
        <div className="absolute top-0 right-0 w-64 h-64 bg-primary/5 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2"></div>
        <div className="relative">
          <div className="flex items-center gap-2 mb-3">
            <ShieldCheck className="w-5 h-5 text-primary" />
            <span className="text-xs uppercase tracking-widest text-primary font-medium">Financial Intelligence Platform</span>
          </div>
          <h2 className="text-3xl font-bold tracking-tight text-foreground mb-2">
            Turning Financial Evidence into<br/><span className="text-primary">Actionable Intelligence</span>
          </h2>
          <p className="text-sm text-muted-foreground max-w-xl mb-5">
            Automated analysis of multi-format bank statements with rule-based suspicious activity detection,
            fund flow tracing, entity resolution, and professional report generation.
          </p>
          <Link to="/new-investigation" className="inline-flex items-center gap-2 bg-primary text-primary-foreground px-5 py-2.5 rounded-sm text-sm font-medium hover:bg-primary/90 transition-colors">
            Start New Investigation <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard icon={FolderSearch} label="Total Investigations" value={stats.investigations} color="primary" />
        <StatCard icon={Activity} label="Active Investigations" value={stats.active} color="amber" />
        <StatCard icon={AlertTriangle} label="Suspicious Alerts" value={stats.alerts} color="red" />
        <StatCard icon={Database} label="Transactions Analyzed" value={stats.transactions.toLocaleString('en-IN')} color="green" />
      </div>

      {/* Charts + Recent */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Panel title="Investigation Risk Distribution" className="lg:col-span-1">
          <div className="p-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={riskDist} dataKey="count" nameKey="level" cx="50%" cy="50%" innerRadius={50} outerRadius={80} paddingAngle={2}>
                  {riskDist.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                </Pie>
                <Tooltip contentStyle={{ background: '#1E3A5F', border: '1px solid #2A4A6E', borderRadius: 4, fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Recent Investigations" className="lg:col-span-2" action={<Link to="/investigations" className="text-xs text-primary hover:underline">View All</Link>}>
          <div className="divide-y divide-border">
            {recent.slice(0, 5).map(inv => (
              <Link key={inv.id} to={`/investigation/${inv.id}`} className="flex items-center justify-between px-5 py-3 hover:bg-card/50 transition-colors">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-foreground truncate">{inv.title}</div>
                  <div className="text-xs text-muted-foreground mt-0.5">
                    {inv.investigation_type} · {inv.total_transactions || 0} transactions · {new Date(inv.created_date).toLocaleDateString()}
                  </div>
                </div>
                <div className="flex items-center gap-3 flex-shrink-0">
                  <span className={`text-[10px] px-2 py-0.5 rounded-sm uppercase tracking-wide ${
                    inv.status === 'completed' ? 'bg-green-500/10 text-green-400' :
                    inv.status === 'failed' ? 'bg-red-500/10 text-red-400' :
                    'bg-amber-500/10 text-amber-400'
                  }`}>{inv.status}</span>
                  <RiskBadge score={inv.risk_score || 0} level={inv.risk_level} />
                </div>
              </Link>
            ))}
            {recent.length === 0 && <div className="px-5 py-8 text-center text-sm text-muted-foreground">No investigations yet. Start a new one.</div>}
          </div>
        </Panel>
      </div>

      {/* Capabilities */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          { icon: Cpu, title: 'Rule-Based Engine', desc: '16 deterministic rules detecting suspicious patterns with evidence-backed alerts' },
          { icon: Zap, title: 'Multi-Format Ingestion', desc: 'PDF, CSV, XLSX, images — auto-detected and normalized to a unified schema' },
          { icon: TrendingUp, title: 'Graph Intelligence', desc: 'Fund flow reconstruction, entity resolution, and relationship discovery' },
        ].map((c, i) => (
          <div key={i} className="bg-card border border-border rounded-sm p-5">
            <c.icon className="w-5 h-5 text-primary mb-3" />
            <h4 className="text-sm font-semibold text-foreground mb-1">{c.title}</h4>
            <p className="text-xs text-muted-foreground leading-relaxed">{c.desc}</p>
          </div>
        ))}
      </div>
    </div>
  );
}