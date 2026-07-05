import React from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '@/lib/AuthContext';
import Sidebar from './Sidebar';
import Topbar from './Topbar';

const TITLES = {
  '/': { title: 'Dashboard', subtitle: 'Investigation overview and system status' },
  '/investigations': { title: 'Investigations', subtitle: 'All previous and active financial investigations' },
  '/new-investigation': { title: 'New Investigation', subtitle: 'Create a new investigation and upload statements' },
  '/entities': { title: 'Entity Registry', subtitle: 'Resolved entities across all investigations' },
  '/reports': { title: 'Reports', subtitle: 'Generated investigation reports' },
  '/settings': { title: 'Settings', subtitle: 'Profile, configuration, and system preferences' },
};

export default function Layout() {
  const { user } = useAuth();
  const location = useLocation();
  // Default: collapsed (false). User can expand.
  const [isSidebarOpen, setIsSidebarOpen] = React.useState(false);
  const meta = TITLES[location.pathname] || (
    location.pathname.startsWith('/investigation/')
      ? { title: 'Investigation Workspace', subtitle: 'Detailed analysis and findings' }
      : { title: 'FinTraceAI', subtitle: '' }
  );

  return (
    <div className="min-h-screen bg-background flex">
      <Sidebar user={user} isOpen={isSidebarOpen} toggle={() => setIsSidebarOpen(!isSidebarOpen)} />
      {/* Content shifts right based on sidebar width: w-14=3.5rem when collapsed, w-60=15rem when open */}
      <div className={`flex-1 flex flex-col min-h-screen transition-all duration-300 ${isSidebarOpen ? 'ml-60' : 'ml-14'} min-w-0`}>
        <Topbar title={meta.title} subtitle={meta.subtitle} />
        <main className="flex-1 p-6 overflow-y-auto scrollbar-thin min-w-0">
          <Outlet />
        </main>
      </div>
    </div>
  );
}