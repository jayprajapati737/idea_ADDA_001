import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, ShieldCheck, Star } from 'lucide-react';
import { formatINR } from '@syi/shared';
import { ErrorState, LoadingState } from '../../components/States';
import { apiRequest } from '../../lib/api';

interface DashboardData {
  commissionBps: number;
  totalIdeas: number;
  statusCounts: Record<string, number>;
  totalSalesCount: number;
  totalViews: number;
  sellerTrust?: {
    completedSales: number;
    threshold: number;
    isVerifiedSeller: boolean;
    autoListStatus: 'NONE' | 'ELIGIBLE' | 'APPROVED' | 'REVOKED';
  };
  wallet: {
    availablePaise: number;
    pendingPaise: number;
    totalEarnedPaise: number;
    totalWithdrawnPaise: number;
  };
  recentSales: Array<{
    id: string;
    ideaTitleSnapshot: string;
    unitPricePaise: number;
    commissionPaise: number;
    sellerProceedsPaise: number;
    order: { orderNumber: string; completedAt: string };
  }>;
  recentReviews: Array<{
    id: string;
    rating: number;
    comment: string;
    sellerResponse?: string | null;
    idea: { id: string; title: string; slug: string };
    buyer: { profile?: { fullName: string } | null };
  }>;
}

export function SellerDashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [replyText, setReplyText] = useState<Record<string, string>>({});

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<DashboardData>('/seller/dashboard');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load seller dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const submitReply = async (reviewId: string) => {
    const response = (replyText[reviewId] || '').trim();
    if (response.length < 5) return;
    await apiRequest(`/community/reviews/${reviewId}/respond`, {
      method: 'POST',
      body: JSON.stringify({ response }),
    });
    await load();
  };

  if (loading) return <LoadingState label="Loading seller studio..." />;
  if (error || !data) return <ErrorState message={error || 'Unable to load dashboard'} onRetry={load} />;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#142B49] dark:text-white">
            Seller Dashboard
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Your active commission rate: {(data.commissionBps / 100).toFixed(2)}% (You keep{' '}
            {(100 - data.commissionBps / 100).toFixed(2)}%)
          </p>
        </div>
        <Link
          to="/seller/create"
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#16A34A] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#15803D]"
        >
          List New Idea <ArrowUpRight className="h-4 w-4" />
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#152238]">
          <p className="text-xs font-semibold text-slate-500">Available Balance</p>
          <p className="mt-2 text-2xl font-extrabold text-[#16A34A]">
            {formatINR(data.wallet.availablePaise, true)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#152238]">
          <p className="text-xs font-semibold text-slate-500">Total Earned</p>
          <p className="mt-2 text-2xl font-extrabold text-[#142B49] dark:text-white">
            {formatINR(data.wallet.totalEarnedPaise, true)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#152238]">
          <p className="text-xs font-semibold text-slate-500">Published Ideas</p>
          <p className="mt-2 text-2xl font-extrabold text-[#142B49] dark:text-white">
            {data.statusCounts.PUBLISHED || 0} / {data.totalIdeas}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#152238]">
          <p className="text-xs font-semibold text-slate-500">Completed Sales</p>
          <p className="mt-2 text-2xl font-extrabold text-[#142B49] dark:text-white">
            {data.totalSalesCount}
          </p>
        </div>
      </div>

      {data.sellerTrust && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-5 dark:border-slate-800 dark:bg-[#152238]">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className={`h-5 w-5 ${data.sellerTrust.isVerifiedSeller ? 'text-[#16A34A]' : 'text-slate-400'}`} />
              <h2 className="text-sm font-bold text-[#142B49] dark:text-white">
                {data.sellerTrust.isVerifiedSeller
                  ? 'Verified Seller (25+ Sales Milestone Reached)'
                  : 'Verified Seller & Auto-List Milestone'}
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              {data.sellerTrust.autoListStatus === 'APPROVED'
                ? 'Your seller account has Owner-approved Auto-Listing permission — new ideas publish directly!'
                : data.sellerTrust.autoListStatus === 'ELIGIBLE'
                  ? 'You reached 25+ sales and are automatically placed in the Auto-List category awaiting Owner review.'
                  : data.sellerTrust.autoListStatus === 'REVOKED'
                    ? 'Auto-Listing permission was revoked by the Owner; submissions go through moderation.'
                    : `Complete ${Math.max(0, data.sellerTrust.threshold - data.sellerTrust.completedSales)} more sales (${data.sellerTrust.completedSales} / ${data.sellerTrust.threshold}) to unlock automatic Verified Seller status and Auto-List eligibility.`}
            </p>
          </div>
          <span className="rounded-full bg-white px-3 py-1 text-xs font-bold shadow-sm dark:bg-slate-900">
            {data.sellerTrust.completedSales} / {data.sellerTrust.threshold} Sales
          </span>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#152238]">
        <h2 className="text-lg font-bold text-[#142B49] dark:text-white">Recent Sales</h2>
        {data.recentSales.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">No sales yet. Publish an idea to start earning.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-800">
                <tr>
                  <th className="py-2">Order</th>
                  <th className="py-2">Idea</th>
                  <th className="py-2">Sale Price</th>
                  <th className="py-2">Commission</th>
                  <th className="py-2">Net Proceeds</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.recentSales.map((s) => (
                  <tr key={s.id}>
                    <td className="py-3 font-mono text-xs">{s.order.orderNumber}</td>
                    <td className="py-3 font-medium">{s.ideaTitleSnapshot}</td>
                    <td className="py-3">{formatINR(s.unitPricePaise, true)}</td>
                    <td className="py-3 text-slate-500">-{formatINR(s.commissionPaise, true)}</td>
                    <td className="py-3 font-bold text-[#16A34A]">
                      {formatINR(s.sellerProceedsPaise, true)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#152238]">
        <h2 className="text-lg font-bold text-[#142B49] dark:text-white">Recent Buyer Reviews</h2>
        {data.recentReviews.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">No reviews received yet.</p>
        ) : (
          <div className="mt-4 space-y-4">
            {data.recentReviews.map((rev) => (
              <div key={rev.id} className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold">{rev.idea.title}</span>
                  <span className="inline-flex items-center gap-1 text-amber-500">
                    <Star className="h-3.5 w-3.5 fill-amber-400" /> {rev.rating}/5
                  </span>
                </div>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{rev.comment}</p>
                {rev.sellerResponse ? (
                  <p className="mt-2 text-xs text-[#16A34A]">Your response: {rev.sellerResponse}</p>
                ) : (
                  <div className="mt-3 flex gap-2">
                    <input
                      type="text"
                      value={replyText[rev.id] || ''}
                      onChange={(e) => setReplyText({ ...replyText, [rev.id]: e.target.value })}
                      placeholder="Write a seller response..."
                      className="h-9 flex-1 rounded-lg border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() => submitReply(rev.id)}
                      className="rounded-lg bg-[#142B49] px-3 text-xs font-semibold text-white"
                    >
                      Reply
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
