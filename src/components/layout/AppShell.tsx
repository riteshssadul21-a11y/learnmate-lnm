import { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  Activity,
  BookOpen,
  CalendarClock,
  ChevronDown,
  FileScan,
  Home,
  LogIn,
  LogOut,
  Menu,
  MessageSquare,
  RefreshCw,
  Settings,
  Swords,
  TerminalSquare,
  X,
} from 'lucide-react';
import { useAppState } from '../../context/AppStateContext';
import { useStrings } from '../../i18n/translations';
import type { PreferredLanguage } from '../../types';
import { AuthModal } from '../auth/AuthModal';
import { Button, cn } from '../ui/Primitives';

const LANG_OPTIONS: { code: PreferredLanguage; label: string }[] = [
  { code: 'en', label: 'EN' },
  { code: 'hi', label: 'हिं' },
  { code: 'mr', label: 'मर' },
];

export function AppShell() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [labsOpen, setLabsOpen] = useState(false);
  const location = useLocation();
  const {
    preferredLanguage,
    setPreferredLanguage,
    isAuthenticated,
    authUser,
    setAuthModalOpen,
    logout,
    backendHealth,
    backendReachable,
    syncError,
    refreshBackendHealth,
    refreshLearningData,
    toastMessage,
  } = useAppState();
  const t = useStrings(preferredLanguage);

  const primaryNav = [
    { to: '/', match: ['/'], label: t.nav.home, icon: Home },
    { to: '/learn', match: ['/learn', '/tutor'], label: t.nav.learn, icon: MessageSquare },
    { to: '/subjects', match: ['/subjects', '/knowledge'], label: t.nav.subjects, icon: BookOpen },
    { to: '/practice', match: ['/practice', '/arena'], label: t.nav.practice, icon: Swords },
    { to: '/progress', match: ['/progress', '/analytics'], label: t.nav.progress, icon: Activity },
  ];

  const labLinks = [
    { to: '/tools/code-autopsy', label: 'Code Autopsy', icon: TerminalSquare },
    { to: '/tools/slip-mode', label: 'Question Slip Analyzer', icon: FileScan },
    { to: '/tools/revision', label: 'Revision Rescue', icon: CalendarClock },
    { to: '/settings', label: t.nav.settings, icon: Settings },
  ];

  const isNavActive = (matches: string[]) => matches.includes(location.pathname);

  return (
    <div className="min-h-screen bg-[#F7F5EF] text-[#242522] flex flex-col">
      {/* Top Academic Header */}
      <header className="sticky top-0 z-30 border-b border-[#DED9CD] bg-[#FDFCF9]/95">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          {/* Left: Mobile toggle + Brand */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              className="cursor-pointer rounded-md border border-[#DED9CD] bg-[#F7F5EF] p-1.5 text-[#242522] lg:hidden"
              aria-label="Toggle navigation menu"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>

            <NavLink to="/" className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-md bg-[#D65A3A] text-xs font-extrabold tracking-tight text-white">
                LNM
              </span>
              <span className="leading-tight">
                <span className="block font-serif-editorial text-lg text-[#242522]">LearnMate</span>
                <span className="hidden text-[10px] font-semibold uppercase tracking-widest text-[#77766F] sm:block">
                  Academic Mentor
                </span>
              </span>
            </NavLink>
          </div>

          {/* Center: 5 Clear Destinations */}
          <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary destinations">
            {primaryNav.map((item) => {
              const Icon = item.icon;
              const active = isNavActive(item.match);
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={cn(
                    'flex items-center gap-2 rounded-md px-3.5 py-2 text-sm font-medium transition-colors',
                    active
                      ? 'bg-[#EFEBE1] text-[#242522] font-semibold border border-[#DED9CD]'
                      : 'text-[#77766F] hover:text-[#242522] hover:bg-[#F7F5EF]'
                  )}
                >
                  <Icon className={cn('h-4 w-4', active ? 'text-[#D65A3A]' : 'text-[#77766F]')} />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>

          {/* Right: Language Switcher + Secondary Labs + Account */}
          <div className="flex items-center gap-2">
            {/* Compact Multilingual Switcher */}
            <div
              className="flex items-center rounded-md border border-[#DED9CD] bg-[#EFEBE1] p-0.5"
              role="group"
              aria-label="Interface language"
            >
              {LANG_OPTIONS.map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => setPreferredLanguage(opt.code)}
                  className={cn(
                    'cursor-pointer rounded px-2 py-1 text-[11px] font-semibold transition-colors',
                    preferredLanguage === opt.code
                      ? 'bg-[#FDFCF9] text-[#242522]'
                      : 'text-[#77766F] hover:text-[#242522]'
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Secondary Tools Dropdown */}
            <div className="relative hidden sm:block">
              <button
                type="button"
                onClick={() => setLabsOpen((v) => !v)}
                className="flex cursor-pointer items-center gap-1 rounded-md border border-[#DED9CD] bg-[#FDFCF9] px-2.5 py-1.5 text-xs font-medium text-[#242522] hover:bg-[#EFEBE1]"
              >
                <span>{t.nav.tools}</span>
                <ChevronDown className="h-3.5 w-3.5 text-[#77766F]" />
              </button>
              {labsOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setLabsOpen(false)} />
                  <div className="absolute right-0 z-40 mt-1.5 w-56 rounded-lg border border-[#DED9CD] bg-[#FDFCF9] py-1.5 shadow-sm">
                    {labLinks.map((sub) => {
                      const Icon = sub.icon;
                      return (
                        <NavLink
                          key={sub.to}
                          to={sub.to}
                          onClick={() => setLabsOpen(false)}
                          className="flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-[#242522] hover:bg-[#EFEBE1]"
                        >
                          <Icon className="h-3.5 w-3.5 text-[#77766F]" />
                          <span>{sub.label}</span>
                        </NavLink>
                      );
                    })}
                  </div>
                </>
              )}
            </div>

            {/* Account Button */}
            {isAuthenticated ? (
              <div className="flex items-center gap-1.5">
                <NavLink
                  to="/settings"
                  className="hidden items-center gap-2 rounded-md border border-[#DED9CD] bg-[#F7F5EF] px-2.5 py-1.5 text-xs font-medium text-[#242522] hover:bg-[#EFEBE1] md:flex"
                >
                  <span className="h-2 w-2 rounded-full bg-[#71866A]" />
                  <span className="max-w-[110px] truncate">
                    {authUser?.full_name || authUser?.email || 'Student'}
                  </span>
                </NavLink>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void logout()}
                  title={t.nav.signOut}
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{t.nav.signOut}</span>
                </Button>
              </div>
            ) : (
              <Button size="sm" onClick={() => setAuthModalOpen(true)}>
                <LogIn className="h-3.5 w-3.5" />
                <span>{t.nav.signIn}</span>
              </Button>
            )}
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="border-t border-[#DED9CD] bg-[#FDFCF9] px-4 py-3 lg:hidden">
            <nav className="grid grid-cols-1 gap-1" aria-label="Mobile navigation">
              {primaryNav.map((item) => {
                const Icon = item.icon;
                const active = isNavActive(item.match);
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      'flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium',
                      active
                        ? 'bg-[#EFEBE1] text-[#242522] font-semibold'
                        : 'text-[#77766F] hover:bg-[#F7F5EF]'
                    )}
                  >
                    <Icon className="h-4 w-4 text-[#D65A3A]" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
              <div className="my-1 border-t border-[#DED9CD]" />
              {labLinks.map((sub) => {
                const Icon = sub.icon;
                return (
                  <NavLink
                    key={sub.to}
                    to={sub.to}
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center gap-2.5 rounded-md px-3 py-2 text-xs font-medium text-[#77766F] hover:bg-[#F7F5EF]"
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{sub.label}</span>
                  </NavLink>
                );
              })}
            </nav>
          </div>
        )}
      </header>

      {/* Transparent System Connectivity Strip (only shown when action/info needed) */}
      {(!backendReachable || (backendHealth && !backendHealth.supabase_configured) || syncError) && (
        <div className="border-b border-[#DED9CD] bg-[#EFEBE1] px-4 py-2 text-xs text-[#242522]">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-[#E6B653]" />
              <span>
                {!backendReachable
                  ? 'FastAPI backend is unreachable in this browser environment. Start Uvicorn or set VITE_API_BASE_URL.'
                  : syncError
                  ? syncError
                  : 'FastAPI connected, but Supabase persistence (SUPABASE_URL / SUPABASE_ANON_KEY) is not configured on the backend yet.'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                void refreshBackendHealth();
                void refreshLearningData();
              }}
              className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#DED9CD] bg-[#FDFCF9] px-2 py-0.5 font-medium text-[#242522] hover:bg-[#F7F5EF]"
            >
              <RefreshCw className="h-3 w-3" />
              {t.common.retry}
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:py-8">
        <Outlet />
      </main>

      {/* Subtle Footer */}
      <footer className="border-t border-[#DED9CD] bg-[#EFEBE1]/60 px-4 py-4 text-xs text-[#77766F]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
          <span>LearnMate (LNM) — Socratic &amp; Evidence-Verified Academic Mentor</span>
          <span className="flex items-center gap-3">
            <span>
              Backend:{' '}
              {backendHealth
                ? `${backendHealth.service} (${backendHealth.persistence_mode})`
                : 'Offline'}
            </span>
          </span>
        </div>
      </footer>

      {toastMessage && (
        <div className="fixed right-4 bottom-4 z-50 rounded-md border border-[#DED9CD] bg-[#242522] px-4 py-2.5 text-xs font-medium text-[#F7F5EF]">
          {toastMessage}
        </div>
      )}

      <AuthModal />
    </div>
  );
}
