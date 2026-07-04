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
  const meta = TITLES[location.pathname] || (location.pathname.startsWith('/investigation/') ? { title: 'Investigation Workspace', subtitle: 'Detailed analysis and findings' } : { title: 'FinTraceAI', subtitle: '' });

  return (
    <div className="min-h-screen bg-background flex">
      <Sidebar user={user} />
      <div className="flex-1 ml-60 flex flex-col min-h-screen">
        <Topbar title={meta.title} subtitle={meta.subtitle} />
        <main className="flex-1 p-8 overflow-y-auto scrollbar-thin">
          <Outlet />
        </main>
      </div>
    </div>
  );
}