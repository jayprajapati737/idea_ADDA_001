import { NavLink, Outlet } from 'react-router-dom';
import {
  Bookmark,
  Crown,
  CreditCard,
  LayoutDashboard,
  PackageCheck,
  Star,
} from 'lucide-react';

export function BuyerShell() {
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
              Buyer Area
            </p>
            <nav className="mt-3 flex flex-col gap-1">
              <NavLink to="/buyer" end className={linkCls}>
                <LayoutDashboard className="h-4 w-4" /> Buyer Dashboard
              </NavLink>
              <NavLink to="/buyer/purchases" className={linkCls}>
                <PackageCheck className="h-4 w-4" /> My Purchases
              </NavLink>
              <NavLink to="/buyer/premium-discovery" className={linkCls}>
                <Crown className="h-4 w-4" /> Premium Discovery (₹20)
              </NavLink>
              <NavLink to="/buyer/saved" className={linkCls}>
                <Bookmark className="h-4 w-4" /> Saved Ideas
              </NavLink>
              <NavLink to="/buyer/reviews" className={linkCls}>
                <Star className="h-4 w-4" /> My Reviews
              </NavLink>
              <NavLink to="/buyer/payments" className={linkCls}>
                <CreditCard className="h-4 w-4" /> Payment History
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
