import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ShieldCheck, LayoutDashboard, FolderSearch, PlusCircle, Network, FileText, Settings, ChevronRight } from 'lucide-react';

const navItems = [
  { path: '/', label: 'Dashboard', icon: LayoutDashboard },
  { path: '/investigations', label: 'Investigations', icon: FolderSearch },
  { path: '/new-investigation', label: 'New Investigation', icon: PlusCircle },
  { path: '/entities', label: 'Entity Registry', icon: Network },
  { path: '/reports', label: 'Reports', icon: FileText },
];

export default function Sidebar({ user, isOpen, toggle }) {
  const location = useLocation();

  return (
    <aside className={`fixed left-0 top-0 h-screen transition-all duration-300 ${isOpen ? 'w-60' : 'w-14'} bg-deep border-r border-panel flex flex-col z-50 overflow-hidden`}>
      {/* Logo Row */}
      <div className="h-14 border-b border-panel flex items-center justify-between flex-shrink-0 px-3">
        {/* Icon always visible */}
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 flex-shrink-0 rounded-sm bg-primary/10 border border-primary/30 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5 text-primary" />
          </div>
          {isOpen && (
            <div className="overflow-hidden">
              <div className="text-sm font-bold tracking-wider text-foreground whitespace-nowrap">FinTrace<span className="text-primary">AI</span></div>
              <div className="text-[9px] text-muted-foreground tracking-widest whitespace-nowrap">INVESTIGATION PLATFORM</div>
            </div>
          )}
        </div>
        {/* Toggle always right-aligned */}
        <button
          onClick={toggle}
          className="w-6 h-6 flex-shrink-0 flex items-center justify-center rounded-sm text-muted-foreground hover:text-foreground hover:bg-card transition-all ml-1"
          title={isOpen ? 'Collapse sidebar' : 'Expand sidebar'}
        >
          <ChevronRight className={`w-4 h-4 transition-transform duration-300 ${isOpen ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-2 py-4 overflow-y-auto scrollbar-thin">
        {isOpen && <div className="text-[9px] uppercase tracking-widest text-muted-foreground px-2 mb-3 font-semibold">Navigation</div>}
        {navItems.map(item => {
          const active = location.pathname === item.path || (item.path !== '/' && location.pathname.startsWith(item.path));
          return (
            <Link
              key={item.path}
              to={item.path}
              title={!isOpen ? item.label : undefined}
              className={`flex items-center gap-3 px-2 py-2.5 mb-0.5 rounded-sm text-sm transition-all ${
                active
                  ? 'bg-primary/10 text-primary border-l-2 border-primary font-medium'
                  : 'text-muted-foreground hover:text-foreground hover:bg-card'
              } ${!isOpen ? 'justify-center' : ''}`}
            >
              <item.icon className="w-4 h-4 flex-shrink-0" />
              {isOpen && <span className="whitespace-nowrap text-sm truncate">{item.label}</span>}
            </Link>
          );
        })}

        {isOpen && <div className="text-[9px] uppercase tracking-widest text-muted-foreground px-2 mb-3 mt-6 font-semibold">System</div>}
        {!isOpen && <div className="my-2 mx-2 border-t border-panel" />}
        <Link
          to="/settings"
          title={!isOpen ? 'Settings' : undefined}
          className={`flex items-center gap-3 px-2 py-2.5 mb-0.5 rounded-sm text-sm transition-all ${
            location.pathname === '/settings' ? 'bg-primary/10 text-primary border-l-2 border-primary font-medium' : 'text-muted-foreground hover:text-foreground hover:bg-card'
          } ${!isOpen ? 'justify-center' : ''}`}
        >
          <Settings className="w-4 h-4 flex-shrink-0" />
          {isOpen && <span className="whitespace-nowrap text-sm">Settings</span>}
        </Link>
      </nav>

      {/* User info */}
      <div className="flex-shrink-0 border-t border-panel px-2 py-3">
        <div className={`flex items-center gap-2.5 ${!isOpen ? 'justify-center' : ''}`}>
          <div className="w-8 h-8 flex-shrink-0 rounded-sm bg-primary/10 border border-primary/20 flex items-center justify-center text-xs font-bold text-primary">
            {user?.full_name?.[0]?.toUpperCase() || 'U'}
          </div>
          {isOpen && (
            <div className="flex-1 min-w-0">
              <div className="text-xs font-medium text-foreground truncate">{user?.full_name || 'User'}</div>
              <div className="text-[10px] text-muted-foreground truncate">{user?.email || 'Investigator'}</div>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}