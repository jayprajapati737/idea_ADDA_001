import { Link } from 'react-router-dom';
import { Lightbulb } from 'lucide-react';

export function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-[#F8FAFC] dark:border-slate-800 dark:bg-[#080f1c]">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-8 md:grid-cols-4">
          <div className="md:col-span-1">
            <Link to="/" className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#16A34A] text-white">
                <Lightbulb className="h-4 w-4" />
              </span>
              <span className="text-base font-extrabold text-[#142B49] dark:text-white">
                Sell Your Idea
              </span>
            </Link>
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
              A dedicated digital marketplace where original ideas are packaged, protected, licensed, and delivered automatically.
            </p>
          </div>

          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Marketplace
            </h4>
            <ul className="mt-3 space-y-2 text-sm">
              <li><Link to="/explore" className="hover:text-[#16A34A]">Explore Ideas</Link></li>
              <li><Link to="/categories" className="hover:text-[#16A34A]">Categories</Link></li>
              <li><Link to="/buyer/premium-discovery" className="hover:text-[#16A34A]">Premium Discovery (₹20)</Link></li>
              <li><Link to="/seller/create" className="hover:text-[#16A34A]">Sell an Idea</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Company
            </h4>
            <ul className="mt-3 space-y-2 text-sm">
              <li><Link to="/about" className="hover:text-[#16A34A]">About Us</Link></li>
              <li><Link to="/contact" className="hover:text-[#16A34A]">Contact</Link></li>
              <li><Link to="/admin/login" className="hover:text-[#16A34A]">Admin Console</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Policies
            </h4>
            <ul className="mt-3 space-y-2 text-sm">
              <li><Link to="/terms" className="hover:text-[#16A34A]">Terms & Conditions</Link></li>
              <li><Link to="/privacy-policy" className="hover:text-[#16A34A]">Privacy Policy</Link></li>
              <li><Link to="/refund-policy" className="hover:text-[#16A34A]">Refund Policy</Link></li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-slate-200 pt-6 text-xs text-slate-500 sm:flex-row dark:border-slate-800 dark:text-slate-400">
          <p>© {new Date().getFullYear()} Sell Your Idea. Original Ideas Digital Marketplace.</p>
          <p>5% Platform Commission on Idea Sales • Instant Automatic Delivery</p>
        </div>
      </div>
    </footer>
  );
}
