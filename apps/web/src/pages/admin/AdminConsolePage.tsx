import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Shield } from 'lucide-react';
import { formatINR, PERMISSIONS, ROLES } from '@syi/shared';
import { ErrorState, LoadingState } from '../../components/States';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';

type AdminTab =
  | 'overview'
  | 'ideas'
  | 'autoList'
  | 'users'
  | 'categories'
  | 'finance'
  | 'commission'
  | 'employees'
  | 'settings'
  | 'audit';

export function AdminConsolePage() {
  const { user } = useAuth();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  const [dashboard, setDashboard] = useState<Record<string, number> | null>(null);
  const [ideas, setIdeas] = useState<Array<{
    id: string;
    title: string;
    shortIntro?: string;
    status: string;
    pricePaise: number;
    category?: { name: string };
    files?: Array<{ id: string; originalName: string }>;
    seller: { email: string };
  }>>([]);
  const [users, setUsers] = useState<Array<{ id: string; email: string; status: string; canSell: boolean; profile?: { fullName: string; username: string } | null }>>([]);
  const [categories, setCategories] = useState<Array<{ id: string; name: string; slug: string; description: string }>>([]);
  const [payoutsData, setPayoutsData] = useState<{
    payouts: Array<{
      id: string;
      amountPaise: number;
      status: string;
      seller: { email: string };
      bankAccount?: {
        payoutMethod?: string;
        accountHolderName?: string;
        bankName?: string | null;
        accountNumberLast4?: string | null;
        ifscCode?: string | null;
        upiId?: string | null;
      };
    }>;
    pendingBanks: Array<{
      id: string;
      bankName?: string | null;
      accountNumberLast4?: string | null;
      ifscCode?: string | null;
      upiId?: string | null;
      seller: { email: string };
    }>;
  } | null>(null);
  const [auditLogs, setAuditLogs] = useState<Array<{ id: string; action: string; resourceType: string; createdAt: string; actor: { email: string } }>>([]);
  const [employees, setEmployees] = useState<Array<{ id: string; title: string; revokedAt?: string | null; user: { email: string } }>>([]);
  const [autoListSellers, setAutoListSellers] = useState<Array<{
    id: string;
    email: string;
    isVerifiedSeller: boolean;
    verifiedSellerAt?: string | null;
    autoListStatus: 'NONE' | 'ELIGIBLE' | 'APPROVED' | 'REVOKED';
    autoListApprovedAt?: string | null;
    completedSales: number;
    ideasCount: number;
    profile?: { fullName: string; username: string; sellerAvgRating: number } | null;
  }>>([]);

  const [defaultBps, setDefaultBps] = useState('500');
  const [banner, setBanner] = useState('');
  const [autoPublishIdeas, setAutoPublishIdeas] = useState(false);
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [newCat, setNewCat] = useState({ name: '', slug: '', description: '' });
  const [newEmp, setNewEmp] = useState({ email: '', title: '', roleCode: ROLES.MODERATOR });

  const isOwner = user?.roles?.includes(ROLES.OWNER);

  const loadTabData = async (currentTab = tab) => {
    setLoading(true);
    setError('');
    try {
      if (currentTab === 'overview') {
        setDashboard(await apiRequest('/admin/dashboard'));
      } else if (currentTab === 'ideas') {
        setIdeas(await apiRequest('/admin/ideas'));
      } else if (currentTab === 'users') {
        setUsers(await apiRequest('/admin/users'));
      } else if (currentTab === 'categories') {
        setCategories(await apiRequest('/marketplace/categories'));
      } else if (currentTab === 'finance') {
        setPayoutsData(await apiRequest('/admin/payouts'));
      } else if (currentTab === 'settings') {
        const s = await apiRequest<{
          announcementBanner?: string | null;
          defaultCommissionBps: number;
          autoPublishIdeas?: boolean;
          maintenanceMode?: boolean;
        }>('/admin/settings');
        setBanner(s.announcementBanner || '');
        setDefaultBps(String(s.defaultCommissionBps));
        setAutoPublishIdeas(Boolean(s.autoPublishIdeas));
        setMaintenanceMode(Boolean(s.maintenanceMode));
      } else if (currentTab === 'employees' && isOwner) {
        setEmployees(await apiRequest('/admin/employees'));
      } else if (currentTab === 'autoList' && isOwner) {
        setAutoListSellers(await apiRequest('/admin/auto-list-sellers'));
      } else if (currentTab === 'audit') {
        setAuditLogs(await apiRequest('/admin/audit-logs'));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin data request failed.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.isAdminSession) {
      void loadTabData(tab);
    } else {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, user?.isAdminSession]);

  if (!user?.isAdminSession) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <Shield className="mx-auto h-12 w-12 text-amber-500" />
        <h1 className="mt-4 text-2xl font-extrabold text-[#142B49] dark:text-white">
          Restricted Administrator Session Required
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          For security, administrator routes require signing in through the dedicated Admin Console login.
        </p>
        <Link
          to="/admin/login"
          className="mt-6 inline-block rounded-xl bg-[#142B49] px-6 py-3 text-sm font-bold text-white"
        >
          Go to Admin Login
        </Link>
      </div>
    );
  }

  const moderateIdea = async (id: string, action: 'APPROVE' | 'REJECT' | 'SUSPEND') => {
    setError('');
    try {
      await apiRequest(`/admin/ideas/${id}/moderate`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      const labelMap = {
        APPROVE: 'Idea approved and published to the marketplace.',
        REJECT: 'Idea rejected and creator notified.',
        SUSPEND: 'Idea suspended and removed from public discovery.',
      };
      setMsg(labelMap[action]);
      await loadTabData('ideas');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Moderation action failed.');
    }
  };

  const toggleUserStatus = async (id: string, status: 'ACTIVE' | 'SUSPENDED') => {
    setError('');
    try {
      await apiRequest(`/admin/users/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setMsg(status === 'SUSPENDED' ? 'User account suspended.' : 'User account reactivated.');
      await loadTabData('users');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update user status.');
    }
  };

  const toggleSellerPermission = async (id: string, canSell: boolean) => {
    setError('');
    try {
      await apiRequest(`/admin/users/${id}/seller-permission`, {
        method: 'PATCH',
        body: JSON.stringify({ canSell }),
      });
      setMsg(canSell ? 'Seller permission enabled.' : 'Seller permission disabled.');
      await loadTabData('users');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update seller permission.');
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5 dark:border-slate-800">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-amber-600">
            Restricted Owner / Admin Console
          </span>
          <h1 className="text-2xl font-extrabold text-[#142B49] dark:text-white">
            Marketplace Governance & Operations
          </h1>
        </div>
        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold dark:bg-slate-800">
          Roles: {user.roles.join(', ')}
        </span>
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        {(
          [
            ['overview', 'Dashboard'],
            ['ideas', 'Moderation'],
            ...(isOwner ? [['autoList', 'Auto-List Sellers']] : []),
            ['users', 'Users'],
            ['categories', 'Categories'],
            ['finance', 'Payouts & KYC'],
            ...(isOwner ? [['commission', 'Commission'], ['employees', 'Employees']] : []),
            ['settings', 'Settings'],
            ['audit', 'Audit Logs'],
          ] as Array<[AdminTab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
              tab === key
                ? 'bg-[#142B49] text-white'
                : 'border border-slate-200 bg-white text-slate-700 dark:border-slate-800 dark:bg-[#152238] dark:text-slate-200'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {msg && (
        <div className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm font-medium text-[#16A34A] dark:bg-emerald-950/40">
          {msg}
        </div>
      )}
      {error && <div className="mt-4"><ErrorState message={error} onRetry={() => loadTabData(tab)} /></div>}

      <div className="mt-6">
        {loading ? (
          <LoadingState />
        ) : tab === 'overview' && dashboard ? (
          <div className="space-y-6">
            {dashboard.pendingIdeas > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                <span>
                  <strong>{dashboard.pendingIdeas}</strong> idea listing(s) waiting for moderation approval before going public.
                </span>
                <button
                  type="button"
                  onClick={() => setTab('ideas')}
                  className="rounded-xl bg-[#142B49] px-4 py-2 text-xs font-bold text-white"
                >
                  Review Pending Ideas →
                </button>
              </div>
            )}
            {dashboard.pendingPayoutsCount > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                <span>
                  <strong>{dashboard.pendingPayoutsCount}</strong> seller payout request(s) ({formatINR(dashboard.pendingPayoutsPaise, true)}) waiting for Owner approval.
                </span>
                <button
                  type="button"
                  onClick={() => setTab('finance')}
                  className="rounded-xl bg-[#142B49] px-4 py-2 text-xs font-bold text-white"
                >
                  Approve Seller Payouts →
                </button>
              </div>
            )}
            {isOwner && dashboard.eligibleAutoListCount > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-[#142B49] dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
                <span>
                  <strong>{dashboard.eligibleAutoListCount}</strong> verified seller(s) reached 25+ sales and are ready for Auto-Listing permission review.
                </span>
                <button
                  type="button"
                  onClick={() => setTab('autoList')}
                  className="rounded-xl bg-[#16A34A] px-4 py-2 text-xs font-bold text-white"
                >
                  Review Auto-List Sellers →
                </button>
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                ['Registered Users', dashboard.totalUsers],
                ['Total Sellers', dashboard.totalSellers],
                ['Total Buyers', dashboard.totalBuyers],
                ['Pending Review Ideas', dashboard.pendingIdeas],
                ['Published Ideas', dashboard.publishedIdeas],
                ['Completed Idea Sales', dashboard.totalSalesCount],
                ['5% Commission Revenue', formatINR(dashboard.commissionRevenuePaise, true)],
                ['₹20 Discovery Revenue', formatINR(dashboard.discoveryRevenuePaise, true)],
                ['Pending Payouts', formatINR(dashboard.pendingPayoutsPaise, true)],
                ['Completed Withdrawals', formatINR(dashboard.totalWithdrawalsPaise, true)],
                ['Refunds Count', dashboard.refundsCount],
                ['Open Disputes', dashboard.openDisputesCount],
              ].map(([label, val]) => (
                <div key={String(label)} className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#152238]">
                  <p className="text-xs text-slate-500">{label}</p>
                  <p className="mt-1 text-2xl font-extrabold text-[#142B49] dark:text-white">{val}</p>
                </div>
              ))}
            </div>
          </div>
        ) : tab === 'ideas' ? (
          <div className="space-y-3">
            {[...ideas]
              .sort((a, b) => (a.status === 'PENDING_REVIEW' ? -1 : b.status === 'PENDING_REVIEW' ? 1 : 0))
              .map((i) => (
              <div key={i.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#152238]">
                <div className="max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      i.status === 'PENDING_REVIEW'
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                        : i.status === 'PUBLISHED'
                          ? 'bg-emerald-100 text-[#16A34A] dark:bg-emerald-950'
                          : i.status === 'REJECTED'
                            ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                            : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}>
                      {i.status === 'PUBLISHED' ? 'APPROVED & PUBLISHED' : i.status}
                    </span>
                    {i.category && <span className="text-xs text-slate-500">{i.category.name}</span>}
                  </div>
                  <h2 className="mt-1 font-bold">{i.title}</h2>
                  {i.shortIntro && <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{i.shortIntro}</p>}
                  <p className="mt-1 text-xs text-slate-500">
                    {i.seller.email} • {formatINR(i.pricePaise)} • {i.files?.length || 0} file(s)
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {i.status === 'PUBLISHED' ? (
                    <span className="inline-flex items-center rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-[#16A34A] dark:border-emerald-800 dark:bg-emerald-950/60">
                      Approved ✓
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => moderateIdea(i.id, 'APPROVE')}
                      className="rounded-lg bg-[#16A34A] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#15803D]"
                    >
                      Approve
                    </button>
                  )}

                  {i.status === 'REJECTED' ? (
                    <span className="inline-flex items-center rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                      Rejected ✓
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => moderateIdea(i.id, 'REJECT')}
                      className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
                    >
                      Reject
                    </button>
                  )}

                  {i.status === 'SUSPENDED' ? (
                    <span className="inline-flex items-center rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                      Suspended ✓
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => moderateIdea(i.id, 'SUSPEND')}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      Suspend
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : tab === 'autoList' && isOwner ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
              Sellers automatically earn <strong>Verified Seller</strong> status and enter the <strong>Auto-List Eligible</strong> queue upon reaching <strong>25+ completed sales</strong>. As Owner, review their record and grant or revoke Auto-Listing permission below.
            </div>
            {autoListSellers.length === 0 ? (
              <p className="text-sm text-slate-500">No active sellers yet.</p>
            ) : (
              autoListSellers.map((s) => (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#152238]"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          s.autoListStatus === 'APPROVED'
                            ? 'bg-emerald-100 text-[#16A34A] dark:bg-emerald-950'
                            : s.autoListStatus === 'ELIGIBLE'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                              : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        Auto-List: {s.autoListStatus}
                      </span>
                      {s.isVerifiedSeller && (
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-[#16A34A] dark:bg-emerald-950/60">
                          Verified Seller (25+ Sales)
                        </span>
                      )}
                    </div>
                    <p className="mt-1 font-bold">{s.profile?.fullName || s.email}</p>
                    <p className="text-xs text-slate-500">
                      {s.email} • {s.completedSales} / 25 sales • {s.ideasCount} listings
                      {s.profile && s.profile.sellerAvgRating > 0 ? ` • ★ ${s.profile.sellerAvgRating.toFixed(1)}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {s.autoListStatus === 'APPROVED' ? (
                      <>
                        <span className="inline-flex items-center rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-[#16A34A] dark:border-emerald-800 dark:bg-emerald-950/60">
                          Approved ✓
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            await apiRequest(`/admin/auto-list-sellers/${s.id}/review`, {
                              method: 'POST',
                              body: JSON.stringify({ action: 'REVOKE' }),
                            });
                            setMsg(`Auto-Listing permission revoked for ${s.email}.`);
                            await loadTabData('autoList');
                          }}
                          className="rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
                        >
                          Revoke Auto-Listing
                        </button>
                      </>
                    ) : (
                      <>
                        {s.autoListStatus === 'REVOKED' && (
                          <span className="inline-flex items-center rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                            Revoked
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            await apiRequest(`/admin/auto-list-sellers/${s.id}/review`, {
                              method: 'POST',
                              body: JSON.stringify({ action: 'APPROVE' }),
                            });
                            setMsg(`Auto-Listing permission approved for ${s.email}.`);
                            await loadTabData('autoList');
                          }}
                          className="rounded-lg bg-[#16A34A] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#15803D]"
                        >
                          {s.autoListStatus === 'REVOKED' ? 'Re-Approve Auto-Listing' : 'Approve Auto-Listing'}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        ) : tab === 'users' ? (
          <div className="space-y-3">
            {users.map((u) => (
              <div key={u.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-sm dark:border-slate-800 dark:bg-[#152238]">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        u.status === 'ACTIVE'
                          ? 'bg-emerald-100 text-[#16A34A] dark:bg-emerald-950'
                          : 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                      }`}
                    >
                      {u.status}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        u.canSell
                          ? 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                      }`}
                    >
                      {u.canSell ? 'Seller Enabled' : 'Seller Restricted'}
                    </span>
                  </div>
                  <p className="mt-1 font-bold">{u.profile?.fullName || u.email}</p>
                  <p className="text-xs text-slate-500">{u.email}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => toggleSellerPermission(u.id, !u.canSell)}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                  >
                    {u.canSell ? 'Restrict Selling' : 'Allow Selling'}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleUserStatus(u.id, u.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold text-white ${
                      u.status === 'ACTIVE'
                        ? 'bg-rose-600 hover:bg-rose-700'
                        : 'bg-[#16A34A] hover:bg-[#15803D]'
                    }`}
                  >
                    {u.status === 'ACTIVE' ? 'Suspend User' : 'Reactivate User'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : tab === 'categories' ? (
          <div className="space-y-6">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await apiRequest('/admin/categories', { method: 'POST', body: JSON.stringify(newCat) });
                setNewCat({ name: '', slug: '', description: '' });
                await loadTabData('categories');
              }}
              className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-4 dark:border-slate-800 dark:bg-[#152238]"
            >
              <input
                type="text"
                required
                placeholder="Category name"
                value={newCat.name}
                onChange={(e) => setNewCat({ ...newCat, name: e.target.value })}
                className="h-10 rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
              <input
                type="text"
                required
                placeholder="slug-name"
                value={newCat.slug}
                onChange={(e) => setNewCat({ ...newCat, slug: e.target.value })}
                className="h-10 rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
              <input
                type="text"
                required
                placeholder="Description"
                value={newCat.description}
                onChange={(e) => setNewCat({ ...newCat, description: e.target.value })}
                className="h-10 rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
              <button type="submit" className="h-10 rounded-lg bg-[#16A34A] text-xs font-bold text-white">
                Add Category
              </button>
            </form>
            <div className="grid gap-3 sm:grid-cols-2">
              {categories.map((c) => (
                <div key={c.id} className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#152238]">
                  <p className="font-bold">{c.name} <span className="text-xs text-slate-400">/{c.slug}</span></p>
                  <p className="mt-1 text-xs text-slate-500">{c.description}</p>
                </div>
              ))}
            </div>
          </div>
        ) : tab === 'finance' && payoutsData ? (
          <div className="space-y-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#152238]">
              <h2 className="font-bold">Pending Seller Bank KYC</h2>
              {payoutsData.pendingBanks.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500">No pending bank verifications.</p>
              ) : (
                payoutsData.pendingBanks.map((b) => (
                  <div key={b.id} className="mt-3 flex items-center justify-between text-sm">
                    <span>{b.seller.email} — {b.bankName} (•••• {b.accountNumberLast4}, {b.ifscCode})</span>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/admin/bank-accounts/${b.id}/verify-kyc`, {
                          method: 'POST',
                          body: JSON.stringify({ status: 'VERIFIED' }),
                        });
                        await loadTabData('finance');
                      }}
                      className="rounded-lg bg-[#16A34A] px-3 py-1 text-xs font-bold text-white"
                    >
                      Verify KYC
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#152238]">
              <h2 className="font-bold">Seller Payout Requests (UPI & Bank)</h2>
              {payoutsData.payouts.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500">No payout requests yet.</p>
              ) : (
                payoutsData.payouts.map((p) => {
                  const upi = p.bankAccount?.upiId;
                  const payeeName = encodeURIComponent(p.bankAccount?.accountHolderName || 'Seller');
                  const amountInr = (p.amountPaise / 100).toFixed(2);
                  const upiLink = upi
                    ? `upi://pay?pa=${encodeURIComponent(upi)}&pn=${payeeName}&am=${amountInr}&cu=INR&tn=${encodeURIComponent(`SYI-Payout-${p.id.slice(-6)}`)}`
                    : null;

                  return (
                    <div
                      key={p.id}
                      className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 p-3 text-sm dark:border-slate-800"
                    >
                      <div>
                        <p className="font-bold">
                          {p.seller.email} — {formatINR(p.amountPaise, true)} ({p.status})
                        </p>
                        <p className="text-xs text-slate-500">
                          {upi
                            ? `UPI ID: ${upi} (${p.bankAccount?.accountHolderName || 'Seller'})`
                            : `${p.bankAccount?.bankName || 'Bank'} •••• ${p.bankAccount?.accountNumberLast4 || ''} (${p.bankAccount?.ifscCode || ''})`}
                        </p>
                      </div>
                      {p.status === 'PENDING' ? (
                        <div className="flex flex-wrap gap-2">
                          {upiLink && (
                            <a
                              href={upiLink}
                              className="rounded-lg bg-indigo-600 px-3 py-1 text-xs font-bold text-white hover:bg-indigo-700"
                            >
                              Pay in UPI App
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/admin/payouts/${p.id}/process`, {
                                method: 'POST',
                                body: JSON.stringify({ action: 'COMPLETE' }),
                              });
                              setMsg('Payout approved and marked completed.');
                              await loadTabData('finance');
                            }}
                            className="rounded-lg bg-[#16A34A] px-3 py-1 text-xs font-bold text-white hover:bg-[#15803D]"
                          >
                            Approve &amp; Mark Paid
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/admin/payouts/${p.id}/process`, {
                                method: 'POST',
                                body: JSON.stringify({ action: 'FAIL' }),
                              });
                              setMsg('Payout rejected and funds returned to seller available balance.');
                              await loadTabData('finance');
                            }}
                            className="rounded-lg bg-rose-600 px-3 py-1 text-xs font-bold text-white hover:bg-rose-700"
                          >
                            Reject &amp; Refund
                          </button>
                        </div>
                      ) : p.status === 'COMPLETED' ? (
                        <span className="inline-flex items-center rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1 text-xs font-bold text-[#16A34A] dark:border-emerald-800 dark:bg-emerald-950/60">
                          Approved &amp; Paid ✓
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-lg border border-rose-300 bg-rose-50 px-3 py-1 text-xs font-bold text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                          Rejected &amp; Refunded
                        </span>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        ) : tab === 'commission' && isOwner ? (
          <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#152238]">
            <h2 className="font-bold">Default Platform Commission (Owner Only)</h2>
            <p className="mt-1 text-xs text-slate-500">
              In basis points (500 = 5.00%). Applies only to new orders; existing completed orders remain frozen.
            </p>
            <div className="mt-4 flex gap-2">
              <input
                type="number"
                value={defaultBps}
                onChange={(e) => setDefaultBps(e.target.value)}
                className="h-10 flex-1 rounded-xl border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
              <button
                type="button"
                onClick={async () => {
                  await apiRequest('/admin/commission/default', {
                    method: 'PATCH',
                    body: JSON.stringify({ defaultCommissionBps: Number(defaultBps) }),
                  });
                  setMsg('Default commission updated and audit logged.');
                }}
                className="rounded-xl bg-[#16A34A] px-4 text-xs font-bold text-white"
              >
                Save Rate
              </button>
            </div>
          </div>
        ) : tab === 'employees' && isOwner ? (
          <div className="space-y-6">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await apiRequest('/admin/employees', {
                  method: 'POST',
                  body: JSON.stringify({
                    ...newEmp,
                    permissions: [
                      PERMISSIONS.USERS_READ,
                      PERMISSIONS.IDEAS_MODERATE,
                      PERMISSIONS.CATEGORIES_MANAGE,
                      PERMISSIONS.REPORTS_READ,
                    ],
                  }),
                });
                setNewEmp({ email: '', title: '', roleCode: ROLES.MODERATOR });
                await loadTabData('employees');
              }}
              className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-4 dark:border-slate-800 dark:bg-[#152238]"
            >
              <input
                type="email"
                required
                placeholder="Employee user email"
                value={newEmp.email}
                onChange={(e) => setNewEmp({ ...newEmp, email: e.target.value })}
                className="h-10 rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
              <input
                type="text"
                required
                placeholder="Role title"
                value={newEmp.title}
                onChange={(e) => setNewEmp({ ...newEmp, title: e.target.value })}
                className="h-10 rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
              <select
                value={newEmp.roleCode}
                onChange={(e) => setNewEmp({ ...newEmp, roleCode: e.target.value as never })}
                className="h-10 rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
              >
                <option value={ROLES.MODERATOR}>Moderator</option>
                <option value={ROLES.FINANCE_ADMIN}>Finance Admin</option>
                <option value={ROLES.SUPER_ADMIN}>Super Admin</option>
              </select>
              <button type="submit" className="h-10 rounded-lg bg-[#16A34A] text-xs font-bold text-white">
                Assign Employee
              </button>
            </form>
            {employees.map((emp) => (
              <div key={emp.id} className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 text-sm dark:border-slate-800 dark:bg-[#152238]">
                <span>{emp.user.email} — {emp.title} {emp.revokedAt ? '(Revoked)' : ''}</span>
                {!emp.revokedAt && (
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/admin/employees/${emp.id}/revoke`, { method: 'POST' });
                      await loadTabData('employees');
                    }}
                    className="rounded-lg bg-rose-600 px-3 py-1 text-xs font-bold text-white"
                  >
                    Revoke
                  </button>
                )}
              </div>
            ))}
          </div>
        ) : tab === 'settings' ? (
          <div className="max-w-xl rounded-2xl border border-slate-200 bg-white p-6 space-y-5 dark:border-slate-800 dark:bg-[#152238]">
            <div>
              <h2 className="font-bold">Website Announcement Banner</h2>
              <input
                type="text"
                value={banner}
                onChange={(e) => setBanner(e.target.value)}
                className="mt-2 h-10 w-full rounded-xl border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>

            <label className="flex items-start gap-3 rounded-xl border border-slate-200 p-4 text-sm dark:border-slate-800">
              <input
                type="checkbox"
                checked={autoPublishIdeas}
                onChange={(e) => setAutoPublishIdeas(e.target.checked)}
                className="mt-1"
              />
              <span>
                <strong className="block text-[#142B49] dark:text-white">
                  Auto-Publish Verified Creator Submissions
                </strong>
                <span className="text-xs text-slate-500">
                  When enabled, new idea submissions go directly to PUBLISHED (skipping the PENDING_REVIEW moderation queue). Admins can still suspend or reject any listing later.
                </span>
              </span>
            </label>

            <label className="flex items-start gap-3 rounded-xl border border-slate-200 p-4 text-sm dark:border-slate-800">
              <input
                type="checkbox"
                checked={maintenanceMode}
                onChange={(e) => setMaintenanceMode(e.target.checked)}
                className="mt-1"
              />
              <span>
                <strong className="block text-[#142B49] dark:text-white">Maintenance Mode</strong>
                <span className="text-xs text-slate-500">Flag platform settings as maintenance mode.</span>
              </span>
            </label>

            <button
              type="button"
              onClick={async () => {
                await apiRequest('/admin/settings', {
                  method: 'PATCH',
                  body: JSON.stringify({
                    announcementBanner: banner || null,
                    autoPublishIdeas,
                    maintenanceMode,
                  }),
                });
                window.dispatchEvent(new Event('syi:platform-settings-updated'));
                setMsg('Platform settings saved and audit logged.');
              }}
              className="rounded-xl bg-[#16A34A] px-5 py-2.5 text-xs font-bold text-white"
            >
              Update Settings
            </button>
          </div>
        ) : tab === 'audit' ? (
          <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-6 text-xs dark:border-slate-800 dark:bg-[#152238]">
            {auditLogs.map((l) => (
              <div key={l.id} className="flex justify-between border-b border-slate-100 py-2 last:border-0 dark:border-slate-800">
                <span>
                  <strong>{l.actor.email}</strong> — {l.action} ({l.resourceType})
                </span>
                <span className="text-slate-500">{new Date(l.createdAt).toLocaleString('en-IN')}</span>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
