import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { base44 } from '@/api/apiClient';
import { PlusCircle, Search, FileText } from 'lucide-react';
import { RiskBadge } from '@/components/ui/fintrace';

export default function Investigations() {
  const [investigations, setInvestigations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const data = await base44.entities.Investigation.list('-created_date', 200);
        setInvestigations(data);
      } catch (e) { console.error(e); } finally { setLoading(false); }
    })();
  }, []);

  const filtered = investigations.filter(i =>
    i.title.toLowerCase().includes(search.toLowerCase()) ||
    i.case_reference?.toLowerCase().includes(search.toLowerCase())
  );

  if (loading) return <div className="flex items-center justify-center h-96"><div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin"></div></div>;

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center justify-between">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by title or case reference..."
            className="w-80 bg-card border border-border rounded-sm pl-9 pr-3 py-2 text-sm focus:outline-none focus:border-primary"
          />
        </div>
        <Link to="/new-investigation" className="inline-flex items-center gap-2 bg-primary text-primary-foreground px-4 py-2 rounded-sm text-sm font-medium hover:bg-primary/90">
          <PlusCircle className="w-4 h-4" /> New Investigation
        </Link>
      </div>

      <div className="bg-card border border-border rounded-sm overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-deep/50">
              <th className="text-left px-5 py-3 text-xs uppercase tracking-wider text-muted-foreground font-medium">Investigation</th>
              <th className="text-left px-5 py-3 text-xs uppercase tracking-wider text-muted-foreground font-medium">Type</th>
              <th className="text-left px-5 py-3 text-xs uppercase tracking-wider text-muted-foreground font-medium">Status</th>
              <th className="text-left px-5 py-3 text-xs uppercase tracking-wider text-muted-foreground font-medium">Transactions</th>
              <th className="text-left px-5 py-3 text-xs uppercase tracking-wider text-muted-foreground font-medium">Alerts</th>
              <th className="text-left px-5 py-3 text-xs uppercase tracking-wider text-muted-foreground font-medium">Risk</th>
              <th className="text-left px-5 py-3 text-xs uppercase tracking-wider text-muted-foreground font-medium">Date</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(inv => (
              <tr key={inv.id} className="border-b border-border hover:bg-panel/50 transition-colors cursor-pointer" onClick={() => window.location.href = `/investigation/${inv.id}`}>
                <td className="px-5 py-3">
                  <div className="font-medium text-foreground">{inv.title}</div>
                  <div className="text-xs text-muted-foreground">{inv.case_reference || 'No ref'}</div>
                </td>
                <td className="px-5 py-3 text-xs text-muted-foreground capitalize">{inv.investigation_type?.replace('_', ' ')}</td>
                <td className="px-5 py-3">
                  <span className={`text-[10px] px-2 py-0.5 rounded-sm uppercase tracking-wide ${
                    inv.status === 'completed' ? 'bg-green-500/10 text-green-400' :
                    inv.status === 'failed' ? 'bg-red-500/10 text-red-400' :
                    'bg-amber-500/10 text-amber-400'
                  }`}>{inv.status}</span>
                </td>
                <td className="px-5 py-3 font-mono text-xs">{inv.total_transactions || 0}</td>
                <td className="px-5 py-3 font-mono text-xs text-amber-400">{inv.suspicious_count || 0}</td>
                <td className="px-5 py-3"><RiskBadge score={inv.risk_score || 0} level={inv.risk_level} /></td>
                <td className="px-5 py-3 text-xs text-muted-foreground">{new Date(inv.created_date).toLocaleDateString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <div className="px-5 py-12 text-center">
            <FileText className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
            <p className="text-sm text-muted-foreground">No investigations found</p>
          </div>
        )}
      </div>
    </div>
  );
}