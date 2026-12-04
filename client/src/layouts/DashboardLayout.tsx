import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import {
  Bell,
  Bookmark,
  Briefcase,
  Building2,
  CalendarDays,
  ChevronDown,
  ClipboardList,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  PlusCircle,
  Search,
  Settings,
  Sparkles,
  UserRound,
  Wallet,
  X,
  CalendarCheck,
} from 'lucide-react';
import { Logo } from '../components/layout/Logo';
import { useAuth } from '../context/AuthContext';
import { notificationService } from '../services/miscService';
import { initials } from '../utils/format';

const STUDENT_NAV = [
  { to: '/student/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/student/recommendations', label: 'For you', icon: Sparkles },
  { to: '/student/jobs', label: 'Find jobs', icon: Search },
  { to: '/student/applications', label: 'Applications', icon: ClipboardList },
  { to: '/student/shifts', label: 'My shifts', icon: CalendarCheck },
  { to: '/student/schedule', label: 'Schedule', icon: CalendarDays },
  { to: '/student/saved', label: 'Saved jobs', icon: Bookmark },
  { to: '/student/earnings', label: 'Earnings', icon: Wallet },
  { to: '/student/profile', label: 'Profile', icon: UserRound },
  { to: '/student/resume', label: 'Resume', icon: FileText },
];

const EMPLOYER_NAV = [
  { to: '/employer/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/employer/jobs', label: 'My jobs', icon: Briefcase },
  { to: '/employer/jobs/new', label: 'Post a job', icon: PlusCircle },
  { to: '/employer/profile', label: 'Company profile', icon: Building2 },
];

export function DashboardLayout() {
  const { user, logout } = useAuth();
  const [drawer, setDrawer] = useState(false);
  const [menu, setMenu] = useState(false);
  const [unread, setUnread] = useState(0);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const menuRef = useRef<HTMLDivElement>(null);
  const nav = user?.role === 'employer' ? EMPLOYER_NAV : STUDENT_NAV;

  useEffect(() => {
    setDrawer(false);
    setMenu(false);
  }, [pathname]);

  // Poll the unread notification count (cheap endpoint) every 45 seconds.
  useEffect(() => {
    let stopped = false;
    const load = () =>
      notificationService
        .unreadCount()
        .then(({ unread: n }) => !stopped && setUnread(n))
        .catch(() => undefined); // the bell is non-critical; pages show their own errors
    load();
    const t = setInterval(load, 45000);
    window.addEventListener('gigsync:notifications', load);
    return () => {
      stopped = true;
      clearInterval(t);
      window.removeEventListener('gigsync:notifications', load);
    };
  }, [pathname]);

  useEffect(() => {
    const close = (e: MouseEvent) => menuRef.current && !menuRef.current.contains(e.target as Node) && setMenu(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const doLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const sidebar = (
    <nav className="flex flex-1 flex-col gap-1 px-3" aria-label="Dashboard">
      {nav.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          end={to === '/employer/jobs'}
          className={({ isActive }) =>
            `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${isActive ? 'bg-white/10 text-white' : 'text-brand-200 hover:bg-white/5 hover:text-white'}`
          }
        >
          {({ isActive }) => (
            <>
              <Icon className={`size-[18px] ${isActive ? 'text-accent-400' : ''}`} aria-hidden />
              {label}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen lg:pl-64">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2">
        Skip to content
      </a>
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col bg-brand-900 py-5 lg:flex">
        <div className="px-6 pb-6">
          <Logo light to="/" />
        </div>
        {sidebar}
        <p className="px-6 pt-4 text-xs text-brand-400">Signed in as {user?.role === 'employer' ? 'an employer' : 'a student'}</p>
      </aside>

      {/* Mobile drawer */}
      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-brand-950/60" onClick={() => setDrawer(false)} aria-hidden />
          <aside className="relative flex h-full w-72 max-w-[85%] flex-col bg-brand-900 py-5">
            <div className="flex items-center justify-between px-5 pb-6">
              <Logo light to="/" />
              <button type="button" onClick={() => setDrawer(false)} className="rounded-lg p-1.5 text-brand-200 hover:text-white" aria-label="Close menu">
                <X className="size-5" />
              </button>
            </div>
            {sidebar}
          </aside>
        </div>
      )}

      <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-100 bg-white/90 px-4 backdrop-blur sm:px-6 lg:px-8">
        <button type="button" className="rounded-lg p-2 text-slate-600 lg:hidden" onClick={() => setDrawer(true)} aria-label="Open menu">
          <Menu className="size-6" />
        </button>
        <div className="hidden text-sm text-slate-500 lg:block">
          Hello, <span className="font-semibold text-slate-800">{user?.name?.split(' ')[0]}</span>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/notifications" className="relative rounded-xl p-2 text-slate-600 hover:bg-slate-100" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}>
            <Bell className="size-5" />
            {unread > 0 && (
              <span className="absolute right-1 top-1 grid min-w-4 place-items-center rounded-full bg-accent-500 px-1 text-[10px] font-bold leading-4 text-brand-950">{unread > 9 ? '9+' : unread}</span>
            )}
          </Link>
          <div className="relative" ref={menuRef}>
            <button type="button" onClick={() => setMenu((m) => !m)} className="flex items-center gap-2 rounded-xl py-1 pl-1 pr-2 hover:bg-slate-100" aria-expanded={menu} aria-haspopup="menu">
              <span className="grid size-8 place-items-center rounded-lg bg-brand-700 text-xs font-bold text-white">{initials(user?.name)}</span>
              <span className="hidden max-w-[10rem] truncate text-sm font-medium text-slate-700 sm:block">{user?.name}</span>
              <ChevronDown className="size-4 text-slate-400" />
            </button>
            {menu && (
              <div className="absolute right-0 mt-2 w-56 rounded-xl border border-slate-100 bg-white p-1.5 shadow-pop" role="menu">
                <p className="truncate px-3 py-2 text-xs text-slate-500">{user?.email}</p>
                <Link to="/settings" role="menuitem" className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">
                  <Settings className="size-4" /> Account settings
                </Link>
                <button type="button" role="menuitem" onClick={doLogout} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-rose-600 hover:bg-rose-50">
                  <LogOut className="size-4" /> Log out
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main id="main" className="px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <div className="mx-auto max-w-6xl">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
