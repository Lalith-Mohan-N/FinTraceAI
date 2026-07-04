import React, { useEffect, useState } from 'react';
import { base44 } from '@/api/apiClient';
import { Network } from 'lucide-react';
import { RiskBadge } from '@/components/ui/fintrace';

export default function Entities() {
  const [entities, setEntities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');

  useEffect(() => {
    (async () => {
      try {
        const data = await base44.entities.InvestigationEntity.list('-risk_score', 500);
        setEntities(data);
      } catch (e) { console.error(e); } finally { setLoading(false); }
    })();
  }, []);

  const types = ['all', 'person', 'organization', 'account', 'upi_id', 'phone', 'email', 'pan', 'merchant'];
  const filtered = filter === 'all' ? entities : entities.filter(e => e.entity_type === filter);

  if (loading) return <div className="flex items-center justify-center h-96"><div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin"></div></div>;

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center gap-2">
        {types.map(t => (
          <button key={t} onClick={() => setFilter(t)} className={`px-3 py-1.5 rounded-sm text-xs uppercase tracking-wide transition-colors ${filter === t ? 'bg-primary text-primary-foreground' : 'bg-card border border-border text-muted-foreground hover:text-foreground'}`}>
            {t}
          </button>
        ))}
      </div>

      <div className="bg-card border border-border rounded-sm overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-deep/50">
              <th className="text-left px-5 py-3 text-xs uppercase tracking-wider text-muted-foreground">Entity</th>
              <th className="text-left px-5 py-3 text-xs uppercase tracking-wider text-muted-foreground">Type</th>
              <th className="text-left px-5 py-3 text-xs uppercase tracking-wider text-muted-foreground">Linked Accounts</th>
              <th className="text-left px-5 py-3 text-xs uppercase tracking-wider text-muted-foreground">Transactions</th>
              <th className="text-left px-5 py-3 text-xs uppercase tracking-wider text-muted-foreground">Total Amount</th>
              <th className="text-left px-5 py-3 text-xs uppercase tracking-wider text-muted-foreground">Risk</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(e => (
              <tr key={e.id} className="border-b border-border hover:bg-panel/50">
                <td className="px-5 py-3 font-mono text-xs text-foreground">{e.canonical_name}</td>
                <td className="px-5 py-3"><span className="text-[10px] px-2 py-0.5 rounded-sm bg-secondary text-secondary-foreground uppercase">{e.entity_type}</span></td>
                <td className="px-5 py-3 font-mono text-xs">{e.linked_accounts?.length || 0}</td>
                <td className="px-5 py-3 font-mono text-xs">{e.transaction_count || 0}</td>
                <td className="px-5 py-3 font-mono text-xs">₹{new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(e.total_amount || 0)}</td>
                <td className="px-5 py-3"><RiskBadge score={e.risk_score || 0} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <div className="px-5 py-12 text-center">
            <Network className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
            <p className="text-sm text-muted-foreground">No entities found</p>
          </div>
        )}
      </div>
    </div>
  );
}