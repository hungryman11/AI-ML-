import { useState } from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Users, CreditCard, Bell, Shield,
  FileText, Settings, LogOut, ChevronLeft, ChevronRight,
  UserCog, BarChart2, Menu, X, AlertTriangle, Link as LinkIcon
} from 'lucide-react';
import { useAuthStore } from '../../lib/authStore';
import clsx from 'clsx';

const navigation = [
  { label: 'Dashboard',        href: '/dashboard',    icon: LayoutDashboard },
  { label: 'Customers / KYC',  href: '/customers',    icon: Users },
  { label: 'Transactions',     href: '/transactions', icon: CreditCard },
  { label: 'Alerts',           href: '/alerts',       icon: AlertTriangle },
  { label: 'PEP & Sanctions',  href: '/screening',    icon: Shield },
  { label: 'SAR / CTR / FTR',  href: '/reports',      icon: FileText },
  { label: 'Regulatory',       href: '/regulatory',   icon: BarChart2 },
  { label: 'BankOne',          href: '/bankone',      icon: LinkIcon },
];

const adminNav = [
  { label: 'Users',    href: '/users',    icon: UserCog, roles: ['admin'] },
  { label: 'Settings', href: '/settings', icon: Settings },
];

const roleColors: Record<string, string> = {
  admin:               'text-[#ff6b35] bg-[#ff6b35]/10 border-[#ff6b35]/25',
  compliance_officer:  'text-[#00d4aa] bg-[#00d4aa]/10 border-[#00d4aa]/25',
  analyst:             'text-blue-400 bg-blue-400/10 border-blue-400/25',
  auditor:             'text-[#f5c842] bg-[#f5c842]/10 border-[#f5c842]/25',
};

export default function AppShell() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();

  const handleLogout = async () => { await logout(); navigate('/login'); };

  const NavItem = ({ item }: { item: (typeof navigation)[0] }) => (
    <NavLink
      to={item.href}
      onClick={() => setMobileOpen(false)}
      className={({ isActive }) => clsx(
        'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all duration-150',
        isActive
          ? 'bg-[#00d4aa]/10 text-[#00d4aa] border border-[#00d4aa]/20'
          : 'text-[#4a5568] hover:text-[#c8d5e8] hover:bg-white/5'
      )}
    >
      <item.icon size={16} className="flex-shrink-0" />
      {!collapsed && <span className="font-display font-semibold tracking-wide text-xs">{item.label}</span>}
    </NavLink>
  );

  const Sidebar = () => (
    <aside className={clsx(
      'flex flex-col bg-[#141924] border-r border-[#1e2733] transition-all duration-300 h-full',
      collapsed ? 'w-16' : 'w-60'
    )}>
      {/* Logo */}
      <div className="flex items-center justify-between px-4 py-4 border-b border-[#1e2733] h-14">
        {!collapsed ? (
          <>
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 bg-gradient-to-br from-[#00d4aa] to-[#0066ff] rounded-md grid place-items-center font-display font-black text-[#0a0d12] text-xs">iT</div>
              <span className="font-display font-black text-white text-base tracking-tight">i<span className="text-[#00d4aa]">Track</span></span>
            </div>
            <button onClick={() => setCollapsed(true)} className="hidden lg:flex text-[#4a5568] hover:text-[#c8d5e8] transition-colors">
              <ChevronLeft size={14} />
            </button>
          </>
        ) : (
          <div className="flex items-center justify-between w-full">
            <div className="w-7 h-7 bg-gradient-to-br from-[#00d4aa] to-[#0066ff] rounded-md grid place-items-center font-display font-black text-[#0a0d12] text-xs mx-auto">iT</div>
            <button onClick={() => setCollapsed(false)} className="hidden lg:flex text-[#4a5568] hover:text-[#c8d5e8] transition-colors absolute right-2">
              <ChevronRight size={14} />
            </button>
          </div>
        )}
      </div>

      {/* CBN badge */}
      {!collapsed && (
        <div className="mx-3 mt-3 px-3 py-2 bg-[#00d4aa]/5 border border-[#00d4aa]/15 rounded-lg">
          <div className="flex items-center gap-2">
            <div className="w-1.5 h-1.5 rounded-full bg-[#00d4aa] animate-pulse" />
            <span className="text-[#00d4aa] text-[9px] font-display font-bold tracking-widest uppercase">CBN Approved</span>
          </div>
          <div className="text-[9px] text-[#4a5568] mt-0.5">AML/CFT · NFIU · FATF · BankOne</div>
        </div>
      )}

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-0.5">
        {navigation.map(item => <NavItem key={item.href} item={item} />)}
        {!collapsed && (
          <div className="pt-3 pb-1 px-1">
            <div className="text-[9px] text-[#4a5568] tracking-widest uppercase font-display">Admin</div>
          </div>
        )}
        {adminNav
          .filter(item => !item.roles || item.roles.includes(user?.role || ''))
          .map(item => <NavItem key={item.href} item={item} />)}
      </nav>

      {/* User */}
      <div className={clsx('border-t border-[#1e2733] p-3', collapsed && 'flex flex-col items-center gap-2')}>
        {!collapsed ? (
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#00d4aa]/20 to-[#0066ff]/20 border border-[#1e2733] flex items-center justify-center text-white font-display font-bold text-xs flex-shrink-0">
              {user?.full_name?.charAt(0) || 'U'}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-white text-xs font-display font-semibold truncate">{user?.full_name}</div>
              <div className={clsx('text-[9px] px-1.5 py-0.5 rounded border inline-block mt-0.5 font-display font-bold tracking-wide uppercase', roleColors[user?.role || 'analyst'])}>
                {user?.role?.replace('_', ' ')}
              </div>
            </div>
            <button onClick={handleLogout} className="text-[#4a5568] hover:text-[#ff6b35] transition-colors flex-shrink-0">
              <LogOut size={14} />
            </button>
          </div>
        ) : (
          <>
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#00d4aa]/20 to-[#0066ff]/20 border border-[#1e2733] flex items-center justify-center text-white font-display font-bold text-xs">
              {user?.full_name?.charAt(0) || 'U'}
            </div>
            <button onClick={handleLogout} className="text-[#4a5568] hover:text-[#ff6b35] transition-colors"><LogOut size={14} /></button>
          </>
        )}
      </div>
    </aside>
  );

  return (
    <div className="flex h-screen bg-[#0a0d12] overflow-hidden">
      <div className="hidden lg:flex"><Sidebar /></div>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/60" onClick={() => setMobileOpen(false)} />
          <div className="absolute left-0 top-0 bottom-0"><Sidebar /></div>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="h-14 border-b border-[#1e2733] bg-[#141924]/80 backdrop-blur-sm flex items-center justify-between px-4 flex-shrink-0">
          <div className="flex items-center gap-3">
            <button onClick={() => setMobileOpen(!mobileOpen)} className="lg:hidden text-[#4a5568] hover:text-[#c8d5e8]">
              {mobileOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
            <div className="flex items-center gap-2 text-[10px]">
              <div className="w-1.5 h-1.5 rounded-full bg-[#00d4aa] animate-pulse" />
              <span className="text-[#00d4aa] font-display font-semibold">SYSTEM LIVE</span>
              <span className="text-[#4a5568] hidden sm:inline">· AML/KYC v3.4 · BankOne Integrated</span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button className="relative text-[#4a5568] hover:text-[#c8d5e8] transition-colors">
              <Bell size={16} />
              <span className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-[#ff6b35] text-[#0a0d12] rounded-full text-[8px] font-bold flex items-center justify-center">4</span>
            </button>
            <div className="text-[10px] text-[#4a5568] hidden sm:block">
              {new Date().toLocaleDateString('en-NG', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto">
          <div className="p-4 lg:p-6"><Outlet /></div>
        </main>
      </div>
    </div>
  );
}
