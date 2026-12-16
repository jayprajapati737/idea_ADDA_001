import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Wrench } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { Navbar } from './Navbar';
import { Footer } from './Footer';

export function Layout({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const location = useLocation();
  const [maintenanceMode, setMaintenanceMode] = useState(false);

  const checkStatus = useCallback(async () => {
    try {
      const status = await apiRequest<{ maintenanceMode: boolean }>('/platform-status', {
        skipAuthRefresh: true,
      });
      setMaintenanceMode(Boolean(status.maintenanceMode));
    } catch {
      // ignore if status check fails transiently
    }
  }, []);

  useEffect(() => {
    void checkStatus();
  }, [checkStatus, location.pathname]);

  useEffect(() => {
    const onUpdated = () => {
      void checkStatus();
    };
    window.addEventListener('syi:platform-settings-updated', onUpdated);
    return () => window.removeEventListener('syi:platform-settings-updated', onUpdated);
  }, [checkStatus]);

  const isAdminRoute = location.pathname.startsWith('/admin');
  const isAdminBypass = Boolean(user?.isAdminSession);
  const blockForMaintenance = maintenanceMode && !isAdminRoute && !isAdminBypass;

  return (
    <div className="flex min-h-screen flex-col">
      {maintenanceMode && (isAdminRoute || isAdminBypass) && (
        <div className="bg-amber-600 px-4 py-2 text-center text-xs font-bold text-white">
          Maintenance Mode is ACTIVE — Public visitors are seeing the maintenance screen (Admin bypass active).
        </div>
      )}
      <Navbar />
      <main className="flex-1">
        {blockForMaintenance ? (
          <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-24 text-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-100 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
              <Wrench className="h-8 w-8" />
            </span>
            <h1 className="mt-6 text-3xl font-extrabold text-[#142B49] dark:text-white">
              Scheduled Maintenance in Progress
            </h1>
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
              Sell Your Idea is temporarily offline while the platform owner performs updates. Existing purchases and files remain safely stored and will be accessible again shortly.
            </p>
            <div className="mt-8 flex gap-3">
              <button
                type="button"
                onClick={() => void checkStatus()}
                className="rounded-xl bg-[#16A34A] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#15803D]"
              >
                Check Again
              </button>
              <Link
                to="/admin/login"
                className="rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-semibold text-[#142B49] dark:border-slate-700 dark:text-slate-200"
              >
                Owner / Admin Login
              </Link>
            </div>
          </div>
        ) : (
          children
        )}
      </main>
      <Footer />
    </div>
  );
}
