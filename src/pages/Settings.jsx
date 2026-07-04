import React, { useState } from 'react';
import { useAuth } from '@/lib/AuthContext';
import { Lock, Bell, Palette, FileCheck } from 'lucide-react';
import { base44 } from '@/api/apiClient';
import { Panel } from '@/components/ui/fintrace';

export default function Settings() {
  const { user } = useAuth();
  const [name, setName] = useState(user?.full_name || '');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      await base44.auth.updateMe({ full_name: name });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e) { console.error(e); }
    setSaving(false);
  };

  return (
    <div className="max-w-4xl space-y-5 animate-fade-in">
      <Panel title="Profile">
        <div className="p-5 space-y-4">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-sm bg-secondary border border-border flex items-center justify-center text-xl font-bold text-primary">
              {user?.full_name?.[0]?.toUpperCase() || 'U'}
            </div>
            <div>
              <div className="text-base font-semibold text-foreground">{user?.full_name || 'User'}</div>
              <div className="text-sm text-muted-foreground">{user?.email}</div>
              <div className="text-xs text-primary mt-1 uppercase tracking-wide">{user?.role || 'investigator'}</div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-xs uppercase tracking-wider text-muted-foreground mb-1.5 block">Full Name</label>
              <input value={name} onChange={(e) => setName(e.target.value)} className="w-full bg-deep border border-border rounded-sm px-3 py-2 text-sm focus:outline-none focus:border-primary" />
            </div>
            <div>
              <label className="text-xs uppercase tracking-wider text-muted-foreground mb-1.5 block">Email</label>
              <input value={user?.email || ''} disabled className="w-full bg-muted border border-border rounded-sm px-3 py-2 text-sm text-muted-foreground" />
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={handleSave} disabled={saving} className="bg-primary text-primary-foreground px-4 py-2 rounded-sm text-sm font-medium hover:bg-primary/90 disabled:opacity-50">
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
            {saved && <span className="text-xs text-green-400">Saved successfully</span>}
          </div>
        </div>
      </Panel>

      <Panel title="Appearance">
        <div className="p-5">
          <div className="flex items-center gap-4">
            <Palette className="w-5 h-5 text-primary" />
            <div className="flex-1">
              <div className="text-sm font-medium text-foreground">System Theme — Deep Navy Command Center</div>
              <p className="text-xs text-muted-foreground mt-0.5">Fixed professional theme for government-grade investigative work. No theme switching.</p>
            </div>
            <div className="flex gap-1.5">
              <div className="w-6 h-6 rounded-sm border border-border" style={{ background: '#0D1B2A' }}></div>
              <div className="w-6 h-6 rounded-sm border border-border" style={{ background: '#1E3A5F' }}></div>
              <div className="w-6 h-6 rounded-sm border border-border" style={{ background: '#00D4FF' }}></div>
            </div>
          </div>
        </div>
      </Panel>

      <Panel title="Analysis Configuration">
        <div className="p-5 space-y-3">
          {[
            { label: 'Large Amount Threshold', value: '₹5,00,000', desc: 'Transactions above this amount are flagged' },
            { label: 'Rapid Transfer Window', value: '24 hours', desc: 'Multiple transfers within this window trigger alerts' },
            { label: 'Dormant Account Period', value: '60 days', desc: 'Inactivity period before reactivation alert' },
            { label: 'Smurfing Threshold', value: '₹49,000', desc: 'Deposits just below this trigger structured deposit alerts' },
            { label: 'Active Rules', value: '16 rules', desc: 'Transaction, Account, Pattern, and Relationship rules' },
          ].map((cfg, i) => (
            <div key={i} className="flex items-center justify-between py-2 border-b border-border last:border-0">
              <div>
                <div className="text-sm text-foreground">{cfg.label}</div>
                <div className="text-xs text-muted-foreground mt-0.5">{cfg.desc}</div>
              </div>
              <div className="font-mono text-sm text-primary">{cfg.value}</div>
            </div>
          ))}
        </div>
      </Panel>

      <Panel title="Security">
        <div className="p-5 space-y-3">
          {[
            { icon: Lock, label: 'JWT Authentication', status: 'Active' },
            { icon: FileCheck, label: 'Audit Logging', status: 'Enabled' },
            { icon: Bell, label: 'Session Management', status: 'Active' },
          ].map((item, i) => (
            <div key={i} className="flex items-center gap-3 py-2 border-b border-border last:border-0">
              <item.icon className="w-4 h-4 text-muted-foreground" />
              <span className="text-sm text-foreground flex-1">{item.label}</span>
              <span className="text-xs text-green-400">{item.status}</span>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}