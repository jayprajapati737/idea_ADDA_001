import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Bell,
  ChevronDown,
  Lightbulb,
  LogOut,
  Menu,
  Moon,
  PlusCircle,
  Shield,
  ShoppingBag,
  Sun,
  User as UserIcon,
  X,
} from 'lucide-react';
import { ADMIN_ROLES } from '@syi/shared';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

export function Navbar() {
  const { user, logout } = useAuth();
  const { resolvedTheme, toggleQuick } = useTheme();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const isAdminUser = user?.roles?.some((r) => (ADMIN_ROLES as string[]).includes(r));

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `text-sm font-medium transition ${
      isActive
        ? 'text-[#16A34A]'
        : 'text-[#142B49] hover:text-[#16A34A] dark:text-slate-200 dark:hover:text-[#22c55e]'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-[#0b1322]/95">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-8">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#16A34A] text-white shadow-sm">
              <Lightbulb className="h-5 w-5" />
            </span>
            <span className="text-lg font-extrabold tracking-tight text-[#142B49] dark:text-white">
              Sell Your Idea
            </span>
          </Link>

          <nav className="hidden items-center gap-6 md:flex">
            <NavLink to="/" end className={navLinkClass}>
              Home
            </NavLink>
            <NavLink to="/explore" className={navLinkClass}>
              Explore Ideas
            </NavLink>
            <NavLink to="/categories" className={navLinkClass}>
              Categories
            </NavLink>
            <NavLink to="/seller/create" className={navLinkClass}>
              Sell an Idea
            </NavLink>
          </nav>
        </div>

        <div className="hidden items-center gap-3 md:flex">
          <button
            type="button"
            onClick={toggleQuick}
            aria-label={resolvedTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {resolvedTheme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {user ? (
            <>
              <Link
                to="/account/notifications"
                aria-label="Notifications"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Bell className="h-4 w-4" />
              </Link>

              <Link
                to="/seller/create"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A34A] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[#15803D]"
              >
                <PlusCircle className="h-4 w-4" />
                List Idea
              </Link>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setProfileOpen((v) => !v)}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-[#142B49] hover:bg-slate-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800"
                >
                  <UserIcon className="h-4 w-4 text-[#16A34A]" />
                  <span className="max-w-[120px] truncate">
                    {user.profile?.fullName || user.email}
                  </span>
                  <ChevronDown className="h-4 w-4 opacity-60" />
                </button>

                {profileOpen && (
                  <div
                    onMouseLeave={() => setProfileOpen(false)}
                    className="absolute right-0 mt-2 w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-[#152238]"
                  >
                    <Link
                      to="/buyer"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <ShoppingBag className="h-4 w-4 text-[#16A34A]" />
                      Buyer Dashboard
                    </Link>
                    <Link
                      to="/seller"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Lightbulb className="h-4 w-4 text-[#16A34A]" />
                      Seller Studio
                    </Link>
                    <Link
                      to="/account"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <UserIcon className="h-4 w-4 text-slate-500" />
                      Profile & Security
                    </Link>
                    {isAdminUser && (
                      <Link
                        to="/admin"
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-amber-600 hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-amber-950/30"
                      >
                        <Shield className="h-4 w-4" />
                        Owner / Admin Panel
                      </Link>
                    )}
                    <hr className="my-1.5 border-slate-200 dark:border-slate-700" />
                    <button
                      type="button"
                      onClick={async () => {
                        setProfileOpen(false);
                        await logout();
                        navigate('/');
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                    >
                      <LogOut className="h-4 w-4" />
                      Logout
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="flex items-center gap-2.5">
              <Link
                to="/login"
                className="rounded-lg px-3.5 py-2 text-sm font-semibold text-[#142B49] hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Login
              </Link>
              <Link
                to="/register"
                className="rounded-lg bg-[#16A34A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#15803D]"
              >
                Register
              </Link>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 md:hidden">
          <button
            type="button"
            onClick={toggleQuick}
            aria-label="Toggle theme"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700"
          >
            {resolvedTheme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Menu"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-4 md:hidden dark:border-slate-800 dark:bg-[#0b1322]">
          <nav className="flex flex-col gap-3">
            <Link to="/" onClick={() => setMobileOpen(false)} className="py-1 font-medium">
              Home
            </Link>
            <Link to="/explore" onClick={() => setMobileOpen(false)} className="py-1 font-medium">
              Explore Ideas
            </Link>
            <Link to="/categories" onClick={() => setMobileOpen(false)} className="py-1 font-medium">
              Categories
            </Link>
            <Link to="/seller/create" onClick={() => setMobileOpen(false)} className="py-1 font-medium text-[#16A34A]">
              Sell an Idea
            </Link>
            {user ? (
              <>
                <Link to="/buyer" onClick={() => setMobileOpen(false)} className="py-1 font-medium">
                  Buyer Dashboard
                </Link>
                <Link to="/seller" onClick={() => setMobileOpen(false)} className="py-1 font-medium">
                  Seller Studio
                </Link>
                <Link to="/account" onClick={() => setMobileOpen(false)} className="py-1 font-medium">
                  Profile & Settings
                </Link>
                {isAdminUser && (
                  <Link to="/admin" onClick={() => setMobileOpen(false)} className="py-1 font-semibold text-amber-500">
                    Owner / Admin Panel
                  </Link>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    setMobileOpen(false);
                    await logout();
                    navigate('/');
                  }}
                  className="py-1 text-left font-medium text-rose-600"
                >
                  Logout
                </button>
              </>
            ) : (
              <div className="mt-2 flex gap-2">
                <Link
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 rounded-lg border border-slate-300 py-2 text-center text-sm font-semibold dark:border-slate-700"
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 rounded-lg bg-[#16A34A] py-2 text-center text-sm font-semibold text-white"
                >
                  Register
                </Link>
              </div>
            )}
          </nav>
        </div>
      )}
    </header>
  );
}
