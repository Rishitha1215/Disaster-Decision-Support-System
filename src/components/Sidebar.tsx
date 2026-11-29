import {
  Activity,
  BarChart3,
  Building2,
  Cpu,
  Database,
  Home,
  Info,
  LayoutDashboard,
  MapPin,
  Package,
  X,
} from 'lucide-react';
import { DssapLogo } from './dssap/DssapLogo';
import type { NavPageId } from '../types/aegis';

interface SidebarProps {
  activePage: NavPageId;
  onNavigate: (page: NavPageId) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_GROUPS: {
  heading: string;
  items: { id: NavPageId; label: string; icon: typeof LayoutDashboard }[];
}[] = [
  {
    heading: 'Operations',
    items: [
      { id: 'dashboard', label: 'Main Dashboard', icon: LayoutDashboard },
      { id: 'intelligence', label: 'Disaster Intelligence', icon: Activity },
      { id: 'quantum', label: 'Quantum Optimization', icon: Cpu },
      { id: 'evacuation', label: 'Evacuation Planning', icon: MapPin },
    ],
  },
  {
    heading: 'Preparedness & Logistics',
    items: [
      { id: 'shelters', label: 'Shelter Management', icon: Building2 },
      { id: 'resources', label: 'Relief Resources', icon: Package },
    ],
  },
  {
    heading: 'Data & Architecture',
    items: [
      { id: 'datasets', label: 'Dataset Explorer', icon: Database },
      { id: 'evaluation', label: 'Model Evaluation', icon: BarChart3 },
      { id: 'about', label: 'About DSSAP', icon: Info },
    ],
  },
];

export function Sidebar({ activePage, onNavigate, mobileOpen, onCloseMobile }: SidebarProps) {
  const navBody = (
    <div className="flex h-full flex-col bg-[#173D35] text-[#ECEEE9]">
      {/* DSSAP Brand Header */}
      <div className="flex items-center justify-between border-b border-[#255449] px-5 py-4">
        <button
          type="button"
          onClick={() => {
            onNavigate('landing');
            onCloseMobile();
          }}
          className="text-left focus:outline-none"
          title="Return to DSSAP Home"
        >
          <DssapLogo variant="light" showSubtitle compact />
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          className="rounded p-1.5 text-[#C6D4CF] hover:bg-[#215046] hover:text-white lg:hidden"
          aria-label="Close navigation menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation Sections */}
      <nav
        className="flex-1 space-y-5 overflow-y-auto px-3 py-4"
        aria-label="DSSAP Modules"
      >
        <div>
          <button
            type="button"
            onClick={() => {
              onNavigate('landing');
              onCloseMobile();
            }}
            className={`flex w-full items-center gap-2.5 rounded px-3 py-2 text-left text-xs font-medium transition-colors whitespace-nowrap ${
              activePage === 'landing'
                ? 'bg-[#215046] text-white'
                : 'text-[#C6D4CF] hover:bg-[#1E4A41] hover:text-white'
            }`}
          >
            <Home className="h-3.5 w-3.5 shrink-0 text-[#66B2A8]" aria-hidden="true" />
            <span>DSSAP Website Home</span>
          </button>
        </div>

        {NAV_GROUPS.map((group) => (
          <div key={group.heading}>
            <p className="px-3 pb-1.5 text-[11px] font-medium text-[#95B2A9]">
              {group.heading}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onNavigate(item.id);
                      onCloseMobile();
                    }}
                    className={`flex w-full items-center gap-3 rounded px-3 py-2 text-left text-sm font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-[#215046] text-white'
                        : 'text-[#D7E2DE] hover:bg-[#1E4A41] hover:text-white'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        isActive ? 'text-[#7CD1C7]' : 'text-[#95B2A9]'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Quiet Institutional Notice */}
      <div className="border-t border-[#255449] px-5 py-4 text-xs text-[#A8C1B9]">
        <p className="font-medium text-[#ECEEE9]">Andhra Pradesh Simulation</p>
        <p className="mt-1 leading-relaxed text-[#95B2A9]">
          Powered by Scikit-learn, NetworkX, and Qiskit local QAOA simulation on synthetic demonstration data.
        </p>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden w-64 shrink-0 border-r border-[#255449] lg:block">{navBody}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#202A28]/60"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[85vw]">{navBody}</aside>
        </div>
      )}
    </>
  );
}
