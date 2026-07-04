import React from 'react';
import { getRiskColor } from '@/lib/ruleEngine';

export function RiskBadge({ score, level }) {
  const color = getRiskColor(level || (score <= 20 ? 'low' : score <= 40 ? 'moderate' : score <= 60 ? 'elevated' : score <= 80 ? 'high' : 'critical'));
  return (
    <div className="flex items-center gap-2">
      <div className="w-16 h-1.5 rounded-full bg-muted overflow-hidden">
        <div className="h-full rounded-full transition-all" style={{ width: `${Math.min(100, score)}%`, backgroundColor: color }} />
      </div>
      <span className="text-xs font-mono font-medium" style={{ color }}>{score}</span>
    </div>
  );
}

export function SeverityBadge({ severity }) {
  const colors = {
    LOW: 'bg-green-500/10 text-green-400 border-green-500/20',
    MEDIUM: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
    HIGH: 'bg-orange-500/10 text-orange-400 border-orange-500/20',
    CRITICAL: 'bg-red-500/10 text-red-400 border-red-500/20',
  };
  return (
    <span className={`text-[10px] px-2 py-0.5 rounded-sm border font-medium tracking-wide ${colors[severity] || ''}`}>
      {severity}
    </span>
  );
}

export function StatCard({ icon: Icon, label, value, sublabel, color = 'primary' }) {
  const colorMap = {
    primary: 'text-primary bg-primary/10 border-primary/20',
    green: 'text-green-400 bg-green-500/10 border-green-500/20',
    amber: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
    red: 'text-red-400 bg-red-500/10 border-red-500/20',
  };
  return (
    <div className="bg-card border border-border rounded-sm p-5">
      <div className="flex items-start justify-between mb-3">
        <div className={`w-9 h-9 rounded-sm border flex items-center justify-center ${colorMap[color]}`}>
          <Icon className="w-4 h-4" />
        </div>
      </div>
      <div className="text-2xl font-bold font-mono text-foreground">{value}</div>
      <div className="text-xs text-muted-foreground mt-1">{label}</div>
      {sublabel && <div className="text-[10px] text-muted-foreground mt-0.5">{sublabel}</div>}
    </div>
  );
}

export function Panel({ title, children, action, className = '' }) {
  return (
    <div className={`bg-card border border-border rounded-sm ${className}`}>
      {title && (
        <div className="flex items-center justify-between px-5 py-3 border-b border-border">
          <h3 className="text-sm font-semibold tracking-wide text-foreground">{title}</h3>
          {action}
        </div>
      )}
      {children}
    </div>
  );
}