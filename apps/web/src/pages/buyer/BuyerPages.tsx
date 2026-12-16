import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  CheckCircle2,
  Download,
  FileText,
  Flag,
  Receipt,
  Star,
} from 'lucide-react';
import { formatINR } from '@syi/shared';
import { IdeaCard, PublicIdeaSummary } from '../../components/IdeaCard';
import { EmptyState, ErrorState, LoadingState } from '../../components/States';
import { apiRequest } from '../../lib/api';

interface EntitlementRow {
  id: string;
  deliveredAt: string;
  idea: {
    id: string;
    slug: string;
    title: string;
    coverImageUrl?: string | null;
    category: { name: string };
    seller: { profile?: { fullName: string; username: string } | null };
    files: Array<{ id: string; originalName: string; mimeType: string; sizeBytes: number }>;
  };
  orderItem: {
    unitPricePaise: number;
    order: { id: string; orderNumber: string; completedAt: string };
    agreement: { licenseType: string; agreementTextSnapshot: string; acceptedAt: string };
  };
  review?: { id: string; rating: number; comment: string } | null;
}

export function BuyerDashboardPage() {
  const [purchases, setPurchases] = useState<EntitlementRow[]>([]);
  const [saved, setSaved] = useState<PublicIdeaSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      apiRequest<EntitlementRow[]>('/delivery/purchases'),
      apiRequest<PublicIdeaSummary[]>('/marketplace/saved'),
    ])
      .then(([p, s]) => {
        setPurchases(p);
        setSaved(s);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState />;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#142B49] dark:text-white">
            Buyer Dashboard
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Access your automatically delivered ideas, saved concepts, and receipts.
          </p>
        </div>
        <Link
          to="/explore"
          className="rounded-xl bg-[#16A34A] px-4 py-2.5 text-sm font-bold text-white"
        >
          Explore Marketplace
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#152238]">
          <p className="text-xs text-slate-500">Purchased Ideas</p>
          <p className="mt-1 text-2xl font-extrabold text-[#16A34A]">{purchases.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#152238]">
          <p className="text-xs text-slate-500">Saved Ideas</p>
          <p className="mt-1 text-2xl font-extrabold">{saved.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#152238]">
          <p className="text-xs text-slate-500">Premium Discovery</p>
          <Link to="/buyer/premium-discovery" className="mt-2 inline-block text-sm font-bold text-[#16A34A] hover:underline">
            Unlock Top 10 for ₹20 →
          </Link>
        </div>
      </div>

      <div>
        <h2 className="text-lg font-bold text-[#142B49] dark:text-white">Recent Purchases</h2>
        {purchases.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="No purchased ideas yet"
              description="Discover original concepts on the marketplace—materials deliver automatically upon verified payment."
              action={
                <Link to="/explore" className="rounded-xl bg-[#16A34A] px-5 py-2 text-sm font-bold text-white">
                  Browse Ideas
                </Link>
              }
            />
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {purchases.slice(0, 5).map((item) => (
              <Link
                key={item.id}
                to={`/buyer/purchases/${item.id}`}
                className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 hover:border-[#16A34A] dark:border-slate-800 dark:bg-[#152238]"
              >
                <div>
                  <p className="text-xs font-mono text-slate-500">{item.orderItem.order.orderNumber}</p>
                  <p className="font-bold text-[#142B49] dark:text-white">{item.idea.title}</p>
                  <p className="text-xs text-slate-500">
                    Delivered automatically • {item.idea.files.length} files
                  </p>
                </div>
                <span className="text-sm font-bold text-[#16A34A]">Open →</span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function MyPurchasesPage() {
  const [purchases, setPurchases] = useState<EntitlementRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<EntitlementRow[]>('/delivery/purchases')
      .then(setPurchases)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState />;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold text-[#142B49] dark:text-white">
        My Purchases Library
      </h1>
      {purchases.length === 0 ? (
        <EmptyState
          title="Your purchased ideas library is empty"
          description="Any idea you purchase is permanently accessible here with instant automatic downloads."
        />
      ) : (
        <div className="space-y-4">
          {purchases.map((p) => (
            <div
              key={p.id}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center dark:border-slate-800 dark:bg-[#152238]"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-bold text-[#16A34A] dark:bg-emerald-950/60">
                    Delivered Automatically
                  </span>
                  <span className="font-mono text-slate-500">{p.orderItem.order.orderNumber}</span>
                  <span className="text-slate-400">
                    • {new Date(p.deliveredAt).toLocaleDateString('en-IN')}
                  </span>
                </div>
                <h2 className="mt-1.5 text-lg font-bold text-[#142B49] dark:text-white">
                  {p.idea.title}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Paid {formatINR(p.orderItem.unitPricePaise, true)} • {p.orderItem.agreement.licenseType} • Seller:{' '}
                  {p.idea.seller.profile?.fullName}
                </p>
              </div>
              <Link
                to={`/buyer/purchases/${p.id}`}
                className="inline-flex items-center gap-2 rounded-xl bg-[#16A34A] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#15803D]"
              >
                <Download className="h-4 w-4" />
                View & Download
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function PurchasedIdeaDetailPage() {
  const { entitlementId } = useParams();
  const [data, setData] = useState<{
    id: string;
    deliveredAt: string;
    idea: {
      id: string;
      slug: string;
      title: string;
      descriptionHtml: string;
      problemSolved: string;
      howItWorks: string;
      potentialApps: string;
      benefits: string;
      files: Array<{ id: string; originalName: string; sizeBytes: number }>;
      seller: { profile?: { fullName: string; username: string } | null };
    };
    orderItem: {
      unitPricePaise: number;
      order: { id: string; orderNumber: string; completedAt: string };
      agreement: { agreementTextSnapshot: string; acceptedAt: string };
    };
    review?: { rating: number; comment: string } | null;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [reportReason, setReportReason] = useState('');
  const [reportDetails, setReportDetails] = useState('');
  const [feedbackMsg, setFeedbackMsg] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<NonNullable<typeof data>>(`/delivery/purchases/${entitlementId}`);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load purchase.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entitlementId]);

  const downloadFile = async (fileId: string) => {
    const res = await apiRequest<{ url: string }>(`/delivery/files/${fileId}/signed-url`, {
      method: 'POST',
    });
    window.open(res.url, '_blank', 'noopener,noreferrer');
  };

  const submitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;
    await apiRequest('/community/reviews', {
      method: 'POST',
      body: JSON.stringify({ ideaId: data.idea.id, rating, comment }),
    });
    setFeedbackMsg('Thank you! Your verified buyer review has been published.');
    await load();
  };

  const submitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;
    await apiRequest('/community/reports', {
      method: 'POST',
      body: JSON.stringify({
        targetType: 'ORDER',
        targetId: data.orderItem.order.id,
        reason: reportReason,
        details: reportDetails,
      }),
    });
    setReportReason('');
    setReportDetails('');
    setFeedbackMsg('Issue reported to platform trust & safety.');
  };

  if (loading) return <LoadingState />;
  if (error || !data) return <ErrorState message={error || 'Not found'} onRetry={load} />;

  return (
    <div className="space-y-8">
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-6 dark:border-emerald-900 dark:bg-emerald-950/20">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#16A34A]">
            <CheckCircle2 className="h-4 w-4" /> Automatic Delivery Active •{' '}
            {data.orderItem.order.orderNumber}
          </span>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
            <Receipt className="h-3.5 w-3.5" /> Paid {formatINR(data.orderItem.unitPricePaise, true)}
          </span>
        </div>
        <h1 className="mt-2 text-2xl font-extrabold text-[#142B49] dark:text-white">
          {data.idea.title}
        </h1>
      </div>

      {feedbackMsg && (
        <div className="rounded-xl bg-emerald-50 p-3 text-sm font-medium text-[#16A34A] dark:bg-emerald-950/40">
          {feedbackMsg}
        </div>
      )}

      {/* Download Center */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#152238]">
        <h2 className="text-lg font-bold">Download Materials (Short-Lived Signed Links)</h2>
        {data.idea.files.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">
            This listing is a complete written concept brief (see unlocked sections below).
          </p>
        ) : (
          <div className="mt-4 space-y-2.5">
            {data.idea.files.map((f) => (
              <div
                key={f.id}
                className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-3 dark:border-slate-800"
              >
                <span className="flex items-center gap-2 text-sm font-medium">
                  <FileText className="h-4 w-4 text-[#16A34A]" />
                  {f.originalName} ({(f.sizeBytes / 1024).toFixed(1)} KB)
                </span>
                <button
                  type="button"
                  onClick={() => downloadFile(f.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A34A] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#15803D]"
                >
                  <Download className="h-3.5 w-3.5" /> Download
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Complete Idea Content */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#152238]">
        <h2 className="text-lg font-bold">Complete Idea Blueprint</h2>
        <div
          className="prose prose-sm max-w-none dark:prose-invert"
          dangerouslySetInnerHTML={{ __html: data.idea.descriptionHtml }}
        />
        <div className="grid gap-4 pt-2 sm:grid-cols-2">
          <div className="rounded-xl bg-[#F8FAFC] p-4 dark:bg-slate-900">
            <h3 className="text-xs font-bold uppercase text-slate-500">Problem Solved</h3>
            <p className="mt-1 text-sm">{data.idea.problemSolved}</p>
          </div>
          <div className="rounded-xl bg-[#F8FAFC] p-4 dark:bg-slate-900">
            <h3 className="text-xs font-bold uppercase text-slate-500">How It Works</h3>
            <p className="mt-1 text-sm">{data.idea.howItWorks}</p>
          </div>
          <div className="rounded-xl bg-[#F8FAFC] p-4 dark:bg-slate-900">
            <h3 className="text-xs font-bold uppercase text-slate-500">Potential Applications</h3>
            <p className="mt-1 text-sm">{data.idea.potentialApps}</p>
          </div>
          <div className="rounded-xl bg-[#F8FAFC] p-4 dark:bg-slate-900">
            <h3 className="text-xs font-bold uppercase text-slate-500">Benefits & Advantages</h3>
            <p className="mt-1 text-sm">{data.idea.benefits}</p>
          </div>
        </div>
      </section>

      {/* Immutable Agreement Snapshot */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#152238]">
        <h2 className="text-lg font-bold">Frozen Purchase Agreement & Receipt</h2>
        <pre className="mt-3 whitespace-pre-wrap rounded-xl bg-[#F8FAFC] p-4 font-mono text-xs dark:bg-slate-900">
          {data.orderItem.agreement.agreementTextSnapshot}
        </pre>
      </section>

      {/* Verified Review */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#152238]">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <Star className="h-5 w-5 text-amber-500" /> Verified Purchase Review
        </h2>
        {data.review ? (
          <div className="mt-3 rounded-xl bg-slate-50 p-4 text-sm dark:bg-slate-900">
            <p className="font-bold text-amber-500">Rated {data.review.rating}/5</p>
            <p className="mt-1">{data.review.comment}</p>
          </div>
        ) : (
          <form onSubmit={submitReview} className="mt-4 space-y-3">
            <select
              value={rating}
              onChange={(e) => setRating(Number(e.target.value))}
              className="h-10 rounded-xl border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {n} Stars
                </option>
              ))}
            </select>
            <textarea
              required
              minLength={10}
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Share an honest review of this idea's clarity and completeness..."
              className="w-full rounded-xl border border-slate-300 p-3 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
            <button type="submit" className="rounded-xl bg-[#16A34A] px-5 py-2 text-sm font-bold text-white">
              Submit Verified Review
            </button>
          </form>
        )}
      </section>

      {/* Report a Problem */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#152238]">
        <h2 className="flex items-center gap-2 text-base font-bold">
          <Flag className="h-4 w-4 text-rose-500" /> Report a Problem
        </h2>
        <form onSubmit={submitReport} className="mt-3 space-y-3">
          <input
            type="text"
            required
            value={reportReason}
            onChange={(e) => setReportReason(e.target.value)}
            placeholder="Issue summary (e.g., corrupted file or mismatched deliverable)"
            className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
          <textarea
            required
            rows={2}
            value={reportDetails}
            onChange={(e) => setReportDetails(e.target.value)}
            placeholder="Describe details..."
            className="w-full rounded-xl border border-slate-300 p-3 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
          <button type="submit" className="rounded-xl border border-rose-300 px-4 py-2 text-xs font-bold text-rose-600">
            Submit Report
          </button>
        </form>
      </section>
    </div>
  );
}

export function SavedIdeasPage() {
  const [ideas, setIdeas] = useState<PublicIdeaSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<PublicIdeaSummary[]>('/marketplace/saved')
      .then(setIdeas)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState />;
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold text-[#142B49] dark:text-white">Saved Ideas</h1>
      {ideas.length === 0 ? (
        <EmptyState title="No saved ideas" description="Bookmark ideas you want to compare or revisit later." />
      ) : (
        <div className="grid gap-6 sm:grid-cols-2">
          {ideas.map((idea) => (
            <IdeaCard key={idea.id} idea={idea} />
          ))}
        </div>
      )}
    </div>
  );
}

export function MyReviewsPage() {
  const [reviews, setReviews] = useState<Array<{
    id: string;
    rating: number;
    comment: string;
    createdAt: string;
    idea: { title: string; slug: string };
  }>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<typeof reviews>('/community/my-reviews')
      .then(setReviews)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState />;
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold text-[#142B49] dark:text-white">My Reviews</h1>
      {reviews.length === 0 ? (
        <EmptyState title="No reviews written yet" description="Review any idea from your My Purchases page." />
      ) : (
        <div className="space-y-3">
          {reviews.map((r) => (
            <div key={r.id} className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#152238]">
              <div className="flex justify-between text-sm font-bold">
                <Link to={`/ideas/${r.idea.slug}`} className="hover:text-[#16A34A]">
                  {r.idea.title}
                </Link>
                <span className="text-amber-500">★ {r.rating}/5</span>
              </div>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{r.comment}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function PaymentHistoryPage() {
  const [data, setData] = useState<{
    orders: Array<{
      id: string;
      orderNumber: string;
      status: string;
      subtotalPaise: number;
      createdAt: string;
      items: Array<{ ideaTitleSnapshot: string }>;
    }>;
    premiumUnlocks: Array<{
      id: string;
      amountPaise: number;
      status: string;
      createdAt: string;
    }>;
  } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<NonNullable<typeof data>>('/checkout/my-payments')
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) return <LoadingState />;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold text-[#142B49] dark:text-white">Payment History</h1>
      <div className="space-y-3">
        {data.orders.map((o) => (
          <div key={o.id} className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 text-sm dark:border-slate-800 dark:bg-[#152238]">
            <div>
              <p className="font-mono text-xs text-slate-500">{o.orderNumber} • {o.status}</p>
              <p className="font-bold">{o.items.map((i) => i.ideaTitleSnapshot).join(', ')}</p>
              <p className="text-xs text-slate-500">{new Date(o.createdAt).toLocaleString('en-IN')}</p>
            </div>
            <span className="font-bold">{formatINR(o.subtotalPaise, true)}</span>
          </div>
        ))}
        {data.premiumUnlocks.map((u) => (
          <div key={u.id} className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 text-sm dark:border-slate-800 dark:bg-[#152238]">
            <div>
              <p className="font-mono text-xs text-slate-500">PREMIUM DISCOVERY • {u.status}</p>
              <p className="font-bold">Unlock 10 Top-Rated Matching Ideas</p>
              <p className="text-xs text-slate-500">{new Date(u.createdAt).toLocaleString('en-IN')}</p>
            </div>
            <span className="font-bold">{formatINR(u.amountPaise, true)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
