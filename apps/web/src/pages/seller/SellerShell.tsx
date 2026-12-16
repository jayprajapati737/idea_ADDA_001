import { NavLink, Outlet } from 'react-router-dom';
import {
  Banknote,
  FilePlus2,
  LayoutDashboard,
  ListChecks,
  TrendingUp,
} from 'lucide-react';

export function SellerShell() {
  const linkCls = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
      isActive
        ? 'bg-[#16A34A] text-white'
        : 'text-[#142B49] hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
    }`;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="grid gap-8 lg:grid-cols-12">
        <aside className="lg:col-span-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#152238]">
            <p className="px-3 text-xs font-bold uppercase tracking-wider text-slate-400">
              Seller Studio
            </p>
            <nav className="mt-3 flex flex-col gap-1">
              <NavLink to="/seller" end className={linkCls}>
                <LayoutDashboard className="h-4 w-4" /> My Dashboard
              </NavLink>
              <NavLink to="/seller/create" className={linkCls}>
                <FilePlus2 className="h-4 w-4" /> Create New Idea
              </NavLink>
              <NavLink to="/seller/ideas" className={linkCls}>
                <ListChecks className="h-4 w-4" /> My Listed Ideas
              </NavLink>
              <NavLink to="/seller/sales" className={linkCls}>
                <TrendingUp className="h-4 w-4" /> My Sales
              </NavLink>
              <NavLink to="/seller/earnings" className={linkCls}>
                <Banknote className="h-4 w-4" /> Earnings & Withdrawals
              </NavLink>
            </nav>
          </div>
        </aside>

        <div className="lg:col-span-9">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
