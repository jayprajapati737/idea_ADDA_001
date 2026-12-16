import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, Lock, ShieldCheck, Smartphone } from 'lucide-react';
import { formatINR } from '@syi/shared';
import { ErrorState, LoadingState } from '../../components/States';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on?: (event: string, cb: (res: { error?: { description?: string } }) => void) => void;
    };
  }
}

export function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

interface PreviewData {
  idea: {
    id: string;
    slug: string;
    title: string;
    category: string;
    sellerName: string;
    fileCount: number;
  };
  buyerPaysPaise: number;
  agreementText: string;
  gatewayStatus: {
    gateway: string;
    configured: boolean;
    supportedMethods: string[];
  };
}

export function CheckoutPage() {
  const { ideaId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [preview, setPreview] = useState<PreviewData | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'UPI' | 'DEBIT_CARD' | 'CREDIT_CARD' | 'NET_BANKING'>('UPI');
  const [buyerUpiId, setBuyerUpiId] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [verifyDevToken, setVerifyDevToken] = useState('');

  useEffect(() => {
    setLoading(true);
    apiRequest<PreviewData>('/checkout/preview', {
      method: 'POST',
      body: JSON.stringify({ ideaId }),
    })
      .then(setPreview)
      .catch((e) => setError(e instanceof Error ? e.message : 'Unable to prepare checkout'))
      .finally(() => setLoading(false));
  }, [ideaId]);

  const triggerVerifyEmail = async () => {
    const res = await apiRequest<{ devVerifyToken?: string }>('/auth/resend-verification', {
      method: 'POST',
    });
    if (res.devVerifyToken) setVerifyDevToken(res.devVerifyToken);
  };

  const startPayment = async () => {
    if (!preview || !accepted) return;
    if (!preview.gatewayStatus.configured) {
      setError('Payment gateway is pending configuration. Configure Razorpay keys before accepting live or test payments.');
      return;
    }

    setBusy(true);
    setError('');
    try {
      const idempotencyKey = `${ideaId}-${crypto.randomUUID()}`;
      const order = await apiRequest<{
        orderId: string;
        orderNumber: string;
        gatewayOrderId: string;
        amountPaise: number;
        currency: string;
        keyId: string;
      }>('/checkout/orders', {
        method: 'POST',
        body: JSON.stringify({ ideaId, acceptedAgreement: true, idempotencyKey }),
      });

      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        throw new Error('Could not load Razorpay Checkout SDK.');
      }

      const rzp = new window.Razorpay({
        key: order.keyId,
        amount: order.amountPaise,
        currency: order.currency,
        name: 'Sell Your Idea',
        description: preview.idea.title,
        order_id: order.gatewayOrderId,
        prefill: {
          email: user?.email || '',
          ...(paymentMethod === 'UPI' && buyerUpiId.trim()
            ? { vpa: buyerUpiId.trim().toLowerCase() }
            : {}),
        },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            await apiRequest('/checkout/verify', {
              method: 'POST',
              body: JSON.stringify({
                orderId: order.orderId,
                gatewayOrderId: response.razorpay_order_id,
                gatewayPaymentId: response.razorpay_payment_id,
                gatewaySignature: response.razorpay_signature,
              }),
            });
            navigate('/buyer/purchases');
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
      setError(err instanceof Error ? err.message : 'Checkout failed.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <LoadingState label="Preparing secure checkout..." />;
  if (!preview) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <ErrorState message={error || 'Unable to load checkout'} />
      </div>
    );
  }

  const gatewayNotConfigured = !preview.gatewayStatus.configured;

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-extrabold text-[#142B49] dark:text-white">
        Secure Idea Checkout
      </h1>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
        Pay securely via Razorpay (UPI Apps: GPay, PhonePe, Paytm, BHIM, Cards, or Net Banking).
      </p>

      {user && !user.emailVerified && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          <span>Please verify your email address before purchasing an idea.</span>
          {verifyDevToken ? (
            <Link
              to={`/verify-email?token=${verifyDevToken}`}
              className="rounded-lg bg-[#16A34A] px-3.5 py-1.5 text-xs font-bold text-white"
            >
              Complete Verification →
            </Link>
          ) : (
            <button
              type="button"
              onClick={triggerVerifyEmail}
              className="rounded-lg bg-amber-600 px-3.5 py-1.5 text-xs font-bold text-white"
            >
              Verify Email Now
            </button>
          )}
        </div>
      )}

      {gatewayNotConfigured && (
        <div className="mt-6 flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-bold">Payment Gateway Pending Configuration</p>
            <p className="mt-1 text-xs">
              Real Razorpay credentials (<code>RAZORPAY_KEY_ID</code> and <code>RAZORPAY_KEY_SECRET</code>) are not configured on this server yet. Purchases cannot be completed without verified gateway payment—no simulated or false payments are allowed.
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="mt-4 rounded-xl bg-rose-50 p-3.5 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
          {error}
        </div>
      )}

      <div className="mt-6 space-y-6 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#152238]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-4 dark:border-slate-800">
          <div>
            <p className="text-xs text-slate-500">{preview.idea.category}</p>
            <h2 className="text-lg font-bold">{preview.idea.title}</h2>
            <p className="text-xs text-slate-500">
              Seller: {preview.idea.sellerName} • {preview.idea.fileCount} protected files
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs text-slate-500">Total Payable</p>
            <p className="text-2xl font-extrabold text-[#16A34A]">
              {formatINR(preview.buyerPaysPaise, true)}
            </p>
          </div>
        </div>

        <div>
          <h3 className="flex items-center gap-1.5 text-sm font-bold">
            <ShieldCheck className="h-4 w-4 text-[#16A34A]" />
            Seller Purchase &amp; Ownership Agreement
          </h3>
          <pre className="mt-2 max-h-48 overflow-y-auto whitespace-pre-wrap rounded-xl bg-[#F8FAFC] p-4 font-mono text-xs dark:bg-slate-900">
            {preview.agreementText}
          </pre>
        </div>

        <div className="space-y-4 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <label className="block text-xs font-bold">Payment Method</label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as typeof paymentMethod)}
              className="mt-1 h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="UPI">UPI ID / UPI App (GPay, PhonePe, Paytm, BHIM via Razorpay)</option>
              <option value="DEBIT_CARD">Debit Card</option>
              <option value="CREDIT_CARD">Credit Card</option>
              <option value="NET_BANKING">Net Banking</option>
            </select>
          </div>

          {paymentMethod === 'UPI' && (
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold">
                <Smartphone className="h-3.5 w-3.5 text-[#16A34A]" />
                Your UPI ID (Optional — prefilled in Razorpay UPI checkout)
              </label>
              <input
                type="text"
                value={buyerUpiId}
                onChange={(e) => setBuyerUpiId(e.target.value)}
                placeholder="e.g. yourname@okicici or 9876543210@ybl"
                className="mt-1 h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          )}
        </div>

        <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 p-4 text-sm dark:border-slate-800">
          <input
            type="checkbox"
            checked={accepted}
            onChange={(e) => setAccepted(e.target.checked)}
            className="mt-1"
          />
          <span>
            I have read and accept the seller&apos;s purchase &amp; ownership terms. This agreement version will be permanently attached to my purchase receipt.
          </span>
        </label>

        <button
          type="button"
          disabled={!accepted || busy || gatewayNotConfigured || !user?.emailVerified}
          onClick={startPayment}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#16A34A] py-3.5 text-sm font-bold text-white hover:bg-[#15803D] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Lock className="h-4 w-4" />
          {busy
            ? 'Opening Razorpay Gateway...'
            : gatewayNotConfigured
              ? 'Payment Gateway Pending Configuration'
              : `Proceed to Razorpay (${formatINR(preview.buyerPaysPaise, true)})`}
        </button>
      </div>
    </div>
  );
}
