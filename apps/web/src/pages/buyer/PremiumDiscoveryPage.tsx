import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, Crown, Search } from 'lucide-react';
import { formatINR } from '@syi/shared';
import { IdeaCard, PublicIdeaSummary } from '../../components/IdeaCard';
import { ErrorState, LoadingState } from '../../components/States';
import { apiRequest } from '../../lib/api';
import { loadRazorpayScript } from './CheckoutPage';

interface DiscoveryStatus {
  unlocked: boolean;
  pricePaise: number;
  totalEligible: number;
  expectedUnlockCount?: number;
  listings: PublicIdeaSummary[];
  gatewayStatus?: {
    configured: boolean;
  };
}

export function PremiumDiscoveryPage() {
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const [categorySlug, setCategorySlug] = useState(params.get('category') || '');
  const [categories, setCategories] = useState<Array<{ slug: string; name: string }>>([]);
  const [status, setStatus] = useState<DiscoveryStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [buyerUpiId, setBuyerUpiId] = useState('');

  useEffect(() => {
    apiRequest<Array<{ slug: string; name: string }>>('/marketplace/categories').then(setCategories);
  }, []);

  const checkStatus = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<DiscoveryStatus>('/premium-discovery/status', {
        method: 'POST',
        body: JSON.stringify({ q, categorySlug }),
      });
      setStatus(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to check discovery status.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void checkStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const unlockTop10 = async () => {
    if (status?.gatewayStatus && !status.gatewayStatus.configured) {
      setError('Payment gateway is pending configuration. Configure Razorpay keys to unlock Premium Discovery.');
      return;
    }

    setBusy(true);
    setError('');
    try {
      const res = await apiRequest<{
        alreadyUnlocked: boolean;
        premiumUnlockId?: string;
        gatewayOrderId?: string;
        amountPaise?: number;
        currency?: string;
        keyId?: string;
      }>('/premium-discovery/unlock', {
        method: 'POST',
        body: JSON.stringify({ q, categorySlug }),
      });

      if (res.alreadyUnlocked) {
        await checkStatus();
        return;
      }

      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay || !res.gatewayOrderId) {
        throw new Error('Payment gateway could not be initialized.');
      }

      const rzp = new window.Razorpay({
        key: res.keyId,
        amount: res.amountPaise,
        currency: res.currency || 'INR',
        name: 'Sell Your Idea',
        description: 'Premium Discovery — Unlock 10 Top-Rated Matching Listings',
        order_id: res.gatewayOrderId,
        prefill: buyerUpiId.trim() ? { vpa: buyerUpiId.trim().toLowerCase() } : undefined,
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            await apiRequest('/checkout/verify', {
              method: 'POST',
              body: JSON.stringify({
                premiumUnlockId: res.premiumUnlockId,
                gatewayOrderId: response.razorpay_order_id,
                gatewayPaymentId: response.razorpay_payment_id,
                gatewaySignature: response.razorpay_signature,
              }),
            });
            await checkStatus();
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Payment verification failed.');
          }
        },
      });
      rzp.on?.('payment.failed', (resp) => {
        setError(resp?.error?.description || 'Payment failed at gateway.');
      });
      rzp.open();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unlock failed.');
    } finally {
      setBusy(false);
    }
  };

  const gatewayNotConfigured = Boolean(status && !status.unlocked && !status.gatewayStatus?.configured);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-[#142B49] p-6 text-white">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-400">
          <Crown className="h-4 w-4" /> Premium Discovery — ₹20 Unlock
        </div>
        <h1 className="mt-2 text-2xl font-extrabold">
          Unlock 10 Top-Rated Matching Idea Listings
        </h1>
        <p className="mt-1 text-sm text-slate-300">
          Pay ₹20 once per search combination via Razorpay (UPI / Cards / Net Banking) to reveal the 10 highest-rated matching listings. Refreshing an active unlock never charges twice.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void checkStatus();
        }}
        className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row dark:border-slate-800 dark:bg-[#152238]"
      >
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Keyword filter..."
            className="h-10 w-full rounded-xl border border-slate-300 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
        </div>
        <select
          value={categorySlug}
          onChange={(e) => setCategorySlug(e.target.value)}
          className="h-10 rounded-xl border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
        >
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="h-10 rounded-xl bg-[#142B49] px-5 text-sm font-bold text-white"
        >
          Check Matches
        </button>
      </form>

      {error && <ErrorState message={error} />}

      {loading || !status ? (
        <LoadingState />
      ) : status.unlocked ? (
        <div className="space-y-4">
          <div className="rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-[#16A34A] dark:bg-emerald-950/40">
            Active Unlock: Showing {status.listings.length} top-rated matching listings (no extra charge on refresh).
          </div>
          <div className="grid gap-6 sm:grid-cols-2">
            {status.listings.map((idea) => (
              <IdeaCard key={idea.id} idea={idea} />
            ))}
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-[#152238]">
          {gatewayNotConfigured && (
            <div className="mb-5 flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-left text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                <strong>Payment Gateway Pending Configuration:</strong> Configure <code>RAZORPAY_KEY_ID</code> and <code>RAZORPAY_KEY_SECRET</code> in <code>.env</code> to process real ₹20 payments. No simulated unlock is permitted.
              </span>
            </div>
          )}
          <p className="text-lg font-bold text-[#142B49] dark:text-white">
            {status.totalEligible} matching ideas found
          </p>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Unlock the top {status.expectedUnlockCount} highest-rated matches for{' '}
            {formatINR(status.pricePaise)}.
          </p>
          <div className="mx-auto mt-4 max-w-xs">
            <input
              type="text"
              value={buyerUpiId}
              onChange={(e) => setBuyerUpiId(e.target.value)}
              placeholder="Optional UPI ID (e.g. name@okicici)"
              className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <button
            type="button"
            disabled={busy || status.totalEligible === 0 || gatewayNotConfigured}
            onClick={unlockTop10}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#16A34A] px-6 py-3 text-sm font-bold text-white hover:bg-[#15803D] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Crown className="h-4 w-4" />
            {busy
              ? 'Opening Razorpay...'
              : gatewayNotConfigured
                ? 'Payment Gateway Pending Configuration'
                : `Pay ${formatINR(status.pricePaise)} via Razorpay & Unlock`}
          </button>
        </div>
      )}
    </div>
  );
}
