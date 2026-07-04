import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { base44 } from '@/api/apiClient';
import { FileText, Download } from 'lucide-react';

export default function Reports() {
  const [reports, setReports] = useState([]);
  const [investigations, setInvestigations] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const [r, i] = await Promise.all([
          base44.entities.Report.list('-generated_date', 200),
          base44.entities.Investigation.list('-created_date', 200),
        ]);
        setReports(r);
        setInvestigations(i);
      } catch (e) { console.error(e); } finally { setLoading(false); }
    })();
  }, []);

  if (loading) return <div className="flex items-center justify-center h-96"><div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin"></div></div>;

  const invMap = Object.fromEntries(investigations.map(i => [i.id, i]));

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="bg-card border border-border rounded-sm overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-deep/50">
              <th className="text-left px-5 py-3 text-xs uppercase tracking-wider text-muted-foreground">Investigation</th>
              <th className="text-left px-5 py-3 text-xs uppercase tracking-wider text-muted-foreground">Type</th>
              <th className="text-left px-5 py-3 text-xs uppercase tracking-wider text-muted-foreground">Status</th>
              <th className="text-left px-5 py-3 text-xs uppercase tracking-wider text-muted-foreground">Generated</th>
              <th className="text-left px-5 py-3 text-xs uppercase tracking-wider text-muted-foreground">Action</th>
            </tr>
          </thead>
          <tbody>
            {reports.map(r => (
              <tr key={r.id} className="border-b border-border hover:bg-panel/50">
                <td className="px-5 py-3">
                  <Link to={`/investigation/${r.investigation_id}`} className="text-foreground hover:text-primary">
                    {invMap[r.investigation_id]?.title || r.investigation_id}
                  </Link>
                </td>
                <td className="px-5 py-3 text-xs text-muted-foreground capitalize">{r.report_type?.replace('_', ' ')}</td>
                <td className="px-5 py-3">
                  <span className={`text-[10px] px-2 py-0.5 rounded-sm uppercase ${r.status === 'completed' ? 'bg-green-500/10 text-green-400' : 'bg-amber-500/10 text-amber-400'}`}>{r.status}</span>
                </td>
                <td className="px-5 py-3 text-xs text-muted-foreground">{r.generated_date ? new Date(r.generated_date).toLocaleDateString() : '—'}</td>
                <td className="px-5 py-3">
                  {r.file_url && (
                    <a href={r.file_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
                      <Download className="w-3 h-3" /> Download
                    </a>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {reports.length === 0 && (
          <div className="px-5 py-12 text-center">
            <FileText className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
            <p className="text-sm text-muted-foreground">No reports generated yet</p>
            <p className="text-xs text-muted-foreground mt-1">Generate reports from investigation workspaces</p>
          </div>
        )}
      </div>
    </div>
  );
}