import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ShieldCheck, LayoutDashboard, FolderSearch, PlusCircle, Network, FileText, Settings } from 'lucide-react';

const navItems = [
  { path: '/', label: 'Dashboard', icon: LayoutDashboard },
  { path: '/investigations', label: 'Investigations', icon: FolderSearch },
  { path: '/new-investigation', label: 'New Investigation', icon: PlusCircle },
  { path: '/entities', label: 'Entity Registry', icon: Network },
  { path: '/reports', label: 'Reports', icon: FileText },
];

export default function Sidebar({ user }) {
  const location = useLocation();

  return (
    <aside className="fixed left-0 top-0 h-screen w-60 bg-deep border-r border-panel flex flex-col z-50">
      <div className="px-5 py-5 border-b border-panel">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-sm bg-primary/10 border border-primary/30 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5 text-primary" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-wider text-foreground">FinTrace<span className="text-primary">AI</span></div>
            <div className="text-[10px] text-muted-foreground tracking-widest uppercase">Investigation Platform</div>
          </div>
        </div>
      </div>

      <nav className="flex-1 px-3 py-4 overflow-y-auto scrollbar-thin">
        <div className="text-[10px] uppercase tracking-widest text-muted-foreground px-3 mb-2">Navigation</div>
        {navItems.map(item => {
          const active = location.pathname === item.path || (item.path !== '/' && location.pathname.startsWith(item.path));
          return (
            <Link
              key={item.path}
              to={item.path}
              className={`flex items-center gap-3 px-3 py-2.5 mb-0.5 rounded-sm text-sm transition-all ${
                active
                  ? 'bg-primary/10 text-primary border-l-2 border-primary'
                  : 'text-muted-foreground hover:text-foreground hover:bg-card'
              }`}
            >
              <item.icon className="w-4 h-4" />
              {item.label}
            </Link>
          );
        })}

        <div className="text-[10px] uppercase tracking-widest text-muted-foreground px-3 mb-2 mt-6">System</div>
        <Link
          to="/settings"
          className={`flex items-center gap-3 px-3 py-2.5 mb-0.5 rounded-sm text-sm transition-all ${
            location.pathname === '/settings' ? 'bg-primary/10 text-primary border-l-2 border-primary' : 'text-muted-foreground hover:text-foreground hover:bg-card'
          }`}
        >
          <Settings className="w-4 h-4" />
          Settings
        </Link>
      </nav>

      <div className="px-4 py-3 border-t border-panel">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-sm bg-secondary flex items-center justify-center text-xs font-bold text-primary">
            {user?.full_name?.[0]?.toUpperCase() || 'U'}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-xs font-medium text-foreground truncate">{user?.full_name || 'User'}</div>
            <div className="text-[10px] text-muted-foreground truncate">{user?.email || ''}</div>
          </div>
        </div>
      </div>
    </aside>
  );
}