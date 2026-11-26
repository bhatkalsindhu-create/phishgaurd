import React, { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  Bell,
  Blocks,
  BookOpen,
  BrainCircuit,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileText,
  History,
  Info,
  KeyRound,
  Layers,
  LayoutDashboard,
  LogOut,
  MailWarning,
  Menu,
  QrCode,
  RefreshCw,
  ScanSearch,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  User,
  UserCog,
  X,
} from 'lucide-react';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { NetworkBackground } from '@/components/ui/NetworkBackground';
import { HealthStatusBadge } from '@/components/ui/StatusBadge';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { useAuth } from '@/context/AuthContext';
import { useSystemStatus } from '@/context/SystemStatusContext';
import { useToast } from '@/context/ToastContext';
import { notificationsApi } from '@/services/phishguardApi';

interface NavEntry {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  requiresAuth?: boolean;
  adminOnly?: boolean;
}

const SIDEBAR_ITEMS: NavEntry[] = [
  { label: 'Overview', to: '/dashboard', icon: LayoutDashboard, requiresAuth: true },
  { label: 'URL Scanner', to: '/scanner', icon: ScanSearch, requiresAuth: true },
  { label: 'Bulk Scanner', to: '/bulk-scanner', icon: Layers, requiresAuth: true },
  { label: 'Email Analyzer', to: '/email-analyzer', icon: MailWarning, requiresAuth: true },
  { label: 'QR Scanner', to: '/qr-scanner', icon: QrCode, requiresAuth: true },
  { label: 'Scan History', to: '/history', icon: History, requiresAuth: true },
  { label: 'Threat Intelligence', to: '/threat-intelligence', icon: ShieldAlert, requiresAuth: true },
  { label: 'Blockchain Explorer', to: '/blockchain', icon: Blocks, requiresAuth: true },
  { label: 'Integrity Verification', to: '/verification', icon: ShieldCheck, requiresAuth: true },
  { label: 'ML Analytics', to: '/ml-analytics', icon: BrainCircuit },
  { label: 'Password Checker', to: '/password-checker', icon: KeyRound },
  { label: 'Security Awareness', to: '/awareness', icon: BookOpen },
  { label: 'Reports', to: '/reports', icon: FileText, requiresAuth: true },
  { label: 'Notifications', to: '/notifications', icon: Bell, requiresAuth: true },
  { label: 'Settings', to: '/settings', icon: Settings, requiresAuth: true },
  { label: 'About Project', to: '/about', icon: Info },
  { label: 'Admin Console', to: '/admin', icon: UserCog, adminOnly: true },
];

export function AppLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isAuthenticated, logout } = useAuth();
  const { health, isChecking, refreshHealth } = useSystemStatus();
  const { showToast } = useToast();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [quickSearch, setQuickSearch] = useState('');

  const { data: notifData } = useQuery({
    queryKey: ['notifications-unread'],
    queryFn: notificationsApi.list,
    enabled: isAuthenticated,
    refetchInterval: 30000,
    retry: false,
  });

  const visibleNav = SIDEBAR_ITEMS.filter((item) => {
    if (item.adminOnly) return user?.role === 'admin';
    if (item.requiresAuth) return isAuthenticated;
    return true;
  });

  const activeMeta =
    SIDEBAR_ITEMS.find((i) => i.to === location.pathname) ?? {
      label: location.pathname === '/profile' ? 'User Profile' : 'PhishGuard Workspace',
    };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickSearch.trim()) return;
    navigate(
      isAuthenticated
        ? `/history?search=${encodeURIComponent(quickSearch.trim())}`
        : '/awareness',
    );
  };

  const handleLogout = async () => {
    setProfileMenuOpen(false);
    await logout();
    showToast({ variant: 'info', title: 'Signed out', description: 'Your session has been cleared.' });
    navigate('/login');
  };

  const renderLinks = (isMobile = false) => (
    <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Primary Sidebar">
      {visibleNav.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={() => isMobile && setMobileOpen(false)}
            title={collapsed && !isMobile ? item.label : undefined}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-xl px-3 py-2 text-xs font-semibold transition-all sm:text-sm ${
                isActive
                  ? 'border border-accent-primary/35 bg-accent-primary/10 text-accent-primary shadow-glow'
                  : 'border border-transparent text-text-secondary hover:border-border-subtle hover:bg-bg-secondary/60 hover:text-text-primary'
              }`
            }
          >
            <Icon className="h-4 w-4 shrink-0" />
            {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
          </NavLink>
        );
      })}
    </nav>
  );

  return (
    <div className="relative flex min-h-screen bg-bg-main text-text-primary">
      <NetworkBackground />

      {/* Desktop Sidebar */}
      <aside
        className={`sticky top-0 hidden h-screen shrink-0 flex-col border-r border-border-subtle bg-bg-elevated/90 backdrop-blur-xl transition-all duration-200 lg:flex ${
          collapsed ? 'w-[74px]' : 'w-64'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-border-subtle px-4">
          <BrandLogo compact={collapsed} to="/" />
          <button
            type="button"
            onClick={() => setCollapsed((p) => !p)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-border-subtle bg-bg-secondary/70 text-text-muted hover:text-accent-primary"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        {renderLinks(false)}

        {!collapsed && (
          <div className="border-t border-border-subtle p-3">
            <div className="rounded-xl border border-border-subtle bg-bg-secondary/50 p-3 text-[11px] space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-text-muted">Backend API</span>
                <HealthStatusBadge state={health.backend.status} />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-text-muted">Ethereum RPC</span>
                <HealthStatusBadge state={health.blockchain.status} />
              </div>
            </div>
          </div>
        )}
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 300 }}
              className="relative z-10 flex h-full w-72 flex-col border-r border-border-subtle bg-bg-elevated"
            >
              <div className="flex h-16 items-center justify-between border-b border-border-subtle px-4">
                <BrandLogo to="/" />
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close navigation menu"
                  className="rounded-lg p-1.5 text-text-muted hover:text-text-primary"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              {renderLinks(true)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border-subtle bg-bg-main/85 px-4 backdrop-blur-xl sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border-subtle bg-bg-elevated text-text-primary lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] text-text-muted">
                <Link to="/" className="hover:text-accent-primary">
                  PhishGuard
                </Link>
                <span>/</span>
                <span className="truncate text-text-secondary">{activeMeta.label}</span>
              </div>
              <h1 className="truncate text-sm font-bold text-text-primary sm:text-base">
                {activeMeta.label}
              </h1>
            </div>
          </div>

          {/* Quick search */}
          <form onSubmit={handleSearchSubmit} className="hidden max-w-xs flex-1 md:block">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted" />
              <input
                type="search"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="Search scan history..."
                aria-label="Global scan search"
                className="w-full rounded-xl border border-border-subtle bg-bg-elevated py-1.5 pl-9 pr-3 text-xs text-text-primary placeholder:text-text-muted focus:border-accent-primary focus:outline-none"
              />
            </div>
          </form>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void refreshHealth()}
              disabled={isChecking}
              title="Refresh service telemetry"
              className="hidden items-center gap-1.5 rounded-xl border border-border-subtle bg-bg-elevated px-2.5 py-1.5 text-[11px] font-semibold text-text-secondary hover:border-accent-primary/40 sm:inline-flex"
            >
              <Activity className={`h-3.5 w-3.5 ${health.backend.status === 'online' ? 'text-status-success' : 'text-status-danger'}`} />
              <span>{health.backend.status === 'online' ? 'API Online' : 'API Offline'}</span>
              <RefreshCw className={`h-3 w-3 ${isChecking ? 'animate-spin' : ''}`} />
            </button>

            {isAuthenticated && (
              <Link
                to="/notifications"
                aria-label="Notifications"
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border-subtle bg-bg-elevated text-text-secondary hover:border-accent-primary/40 hover:text-accent-primary"
              >
                <Bell className="h-4 w-4" />
                {(notifData?.unreadCount ?? 0) > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-status-danger px-1 font-mono text-[10px] font-bold text-white">
                    {notifData?.unreadCount}
                  </span>
                )}
              </Link>
            )}

            <ThemeToggle />

            {isAuthenticated && user ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen((p) => !p)}
                  className="inline-flex items-center gap-2 rounded-xl border border-border-subtle bg-bg-elevated px-2.5 py-1.5 text-xs font-semibold text-text-primary hover:border-accent-primary/40"
                >
                  <User className="h-3.5 w-3.5 text-accent-primary" />
                  <span className="hidden max-w-[100px] truncate sm:inline">{user.fullName}</span>
                  <ChevronDown className="h-3.5 w-3.5 text-text-muted" />
                </button>

                {profileMenuOpen && (
                  <div className="glass-panel absolute right-0 mt-2 w-48 rounded-xl border border-border-subtle p-1.5 shadow-xl">
                    <div className="border-b border-border-subtle px-3 py-2 text-[11px]">
                      <p className="truncate font-semibold text-text-primary">{user.fullName}</p>
                      <p className="truncate text-text-muted">{user.email}</p>
                      <span className="mt-1 inline-block rounded bg-accent-primary/15 px-1.5 py-0.5 font-mono text-[10px] uppercase text-accent-primary">
                        {user.role}
                      </span>
                    </div>
                    <Link
                      to="/profile"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-text-secondary hover:bg-bg-secondary hover:text-text-primary"
                    >
                      <User className="h-3.5 w-3.5" />
                      <span>Profile</span>
                    </Link>
                    <Link
                      to="/settings"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-text-secondary hover:bg-bg-secondary hover:text-text-primary"
                    >
                      <Settings className="h-3.5 w-3.5" />
                      <span>Settings</span>
                    </Link>
                    {user.role === 'admin' && (
                      <Link
                        to="/admin"
                        onClick={() => setProfileMenuOpen(false)}
                        className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-accent-secondary hover:bg-bg-secondary"
                      >
                        <UserCog className="h-3.5 w-3.5" />
                        <span>Admin Console</span>
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleLogout()}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs text-status-danger hover:bg-status-danger/10"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  to="/login"
                  className="rounded-xl border border-border-subtle bg-bg-elevated px-3 py-1.5 text-xs font-semibold text-text-primary hover:border-accent-primary/40"
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  className="rounded-xl bg-accent-primary px-3 py-1.5 text-xs font-bold text-white dark:text-slate-950"
                >
                  Get Started
                </Link>
              </div>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15 }}
            >
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
