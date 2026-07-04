import React from 'react';
import { Search } from 'lucide-react';

export default function Topbar({ title, subtitle, actions }) {
  return (
    <header className="sticky top-0 z-40 bg-deep/95 backdrop-blur border-b border-panel">
      <div className="flex items-center justify-between px-8 py-3.5">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-foreground">{title}</h1>
          {subtitle && <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-4">
          <div className="relative hidden md:block">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search investigations..."
              className="w-64 bg-card border border-border rounded-sm pl-9 pr-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
            />
          </div>
          {actions}
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-card border border-border">
            <div className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse-glow"></div>
            <span className="text-[10px] text-muted-foreground tracking-wide">SYSTEM ONLINE</span>
          </div>
        </div>
      </div>
    </header>
  );
}