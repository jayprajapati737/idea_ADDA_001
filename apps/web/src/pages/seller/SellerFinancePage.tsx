import { useEffect, useState } from 'react';
import { Smartphone, Building2, Trash2 } from 'lucide-react';
import { formatINR, rupeesToPaise } from '@syi/shared';
import { ErrorState, LoadingState } from '../../components/States';
import { apiRequest } from '../../lib/api';

interface WalletPayload {
  balance: {
    pendingPaise: number;
    availablePaise: number;
    totalEarnedPaise: number;
    totalWithdrawnPaise: number;
  };
  bankAccounts: Array<{
    id: string;
    payoutMethod: string;
    accountHolderName: string;
    accountNumberLast4?: string | null;
    ifscCode?: string | null;
    bankName?: string | null;
    upiId?: string | null;
    kycStatus: string;
  }>;
  payouts: Array<{
    id: string;
    amountPaise: number;
    status: string;
    providerReference?: string | null;
    failureReason?: string | null;
    createdAt: string;
    bankAccount: {
      payoutMethod?: string;
      accountHolderName?: string;
      bankName?: string | null;
      accountNumberLast4?: string | null;
      upiId?: string | null;
    };
  }>;
  transactions: Array<{
    id: string;
    type: string;
    amountPaise: number;
    description: string;
    createdAt: string;
  }>;
}

export function SellerFinancePage() {
  const [wallet, setWallet] = useState<WalletPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [payoutMethodTab, setPayoutMethodTab] = useState<'UPI' | 'BANK'>('UPI');
  const [upiForm, setUpiForm] = useState({ accountHolderName: '', upiId: '' });
  const [bankForm, setBankForm] = useState({
    accountHolderName: '',
    accountNumber: '',
    ifscCode: '',
    bankName: '',
    upiId: '',
  });
  const [withdrawRupees, setWithdrawRupees] = useState('');
  const [selectedBankId, setSelectedBankId] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<WalletPayload>('/finance/wallet');
      setWallet(res);
      if (res.bankAccounts.length > 0 && !res.bankAccounts.some((b) => b.id === selectedBankId)) {
        setSelectedBankId(res.bankAccounts[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load wallet');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const addPayoutMethod = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMsg('');
    setBusy(true);
    try {
      const payload =
        payoutMethodTab === 'UPI'
          ? {
              payoutMethod: 'UPI',
              accountHolderName: upiForm.accountHolderName,
              upiId: upiForm.upiId,
            }
          : {
              payoutMethod: 'BANK',
              ...bankForm,
            };

      const created = await apiRequest<{ id: string }>('/finance/bank-accounts', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setSelectedBankId(created.id);
      setUpiForm({ accountHolderName: '', upiId: '' });
      setBankForm({ accountHolderName: '', accountNumber: '', ifscCode: '', bankName: '', upiId: '' });
      setMsg(
        payoutMethodTab === 'UPI'
          ? 'UPI ID saved! You can now click Payout anytime and wait for Owner approval.'
          : 'Bank account saved!'
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save payout method');
    } finally {
      setBusy(false);
    }
  };

  const removePayoutMethod = async (id: string) => {
    setError('');
    setMsg('');
    try {
      await apiRequest(`/finance/bank-accounts/${id}`, { method: 'DELETE' });
      setMsg('Payout method removed.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove payout method');
    }
  };

  const requestWithdrawal = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMsg('');
    setBusy(true);
    try {
      await apiRequest('/finance/withdrawals', {
        method: 'POST',
        body: JSON.stringify({
          bankAccountId: selectedBankId,
          amountPaise: rupeesToPaise(Number(withdrawRupees)),
        }),
      });
      setWithdrawRupees('');
      setMsg('Payout request submitted! It is now waiting for Owner approval.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payout request failed');
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <LoadingState />;
  if (!wallet) return <ErrorState message={error} onRetry={load} />;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-extrabold text-[#142B49] dark:text-white">
          Earnings, UPI Payouts & Transaction Ledger
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Add your UPI ID (or bank account), request a payout anytime, and track Owner approval.
        </p>
      </div>

      {error && <ErrorState message={error} />}
      {msg && (
        <div className="rounded-xl bg-emerald-50 p-3 text-sm font-medium text-[#16A34A] dark:bg-emerald-950/40">
          {msg}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#152238]">
          <p className="text-xs text-slate-500">Available Balance</p>
          <p className="mt-1 text-xl font-extrabold text-[#16A34A]">
            {formatINR(wallet.balance.availablePaise, true)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#152238]">
          <p className="text-xs text-slate-500">Pending Owner Approval</p>
          <p className="mt-1 text-xl font-extrabold text-amber-600 dark:text-amber-400">
            {formatINR(wallet.balance.pendingPaise, true)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#152238]">
          <p className="text-xs text-slate-500">Total Earned</p>
          <p className="mt-1 text-xl font-extrabold">{formatINR(wallet.balance.totalEarnedPaise, true)}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#152238]">
          <p className="text-xs text-slate-500">Total Paid Out</p>
          <p className="mt-1 text-xl font-extrabold">{formatINR(wallet.balance.totalWithdrawnPaise, true)}</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Request Payout */}
        <form
          onSubmit={requestWithdrawal}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#152238]"
        >
          <h2 className="text-lg font-bold">Request Payout</h2>
          <div>
            <label className="block text-xs font-semibold">Payout Destination (UPI ID or Bank)</label>
            <select
              value={selectedBankId}
              onChange={(e) => setSelectedBankId(e.target.value)}
              className="mt-1 h-10 w-full rounded-xl border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              {wallet.bankAccounts.length === 0 ? (
                <option value="">Add your UPI ID or Bank Account first →</option>
              ) : (
                wallet.bankAccounts.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.payoutMethod === 'UPI' || b.upiId
                      ? `UPI: ${b.upiId} (${b.accountHolderName})`
                      : `${b.bankName} (•••• ${b.accountNumberLast4})`}
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="block text-xs font-semibold">Payout Amount (INR, min ₹100)</label>
              {wallet.balance.availablePaise >= 10000 && (
                <button
                  type="button"
                  onClick={() =>
                    setWithdrawRupees(String(Math.floor(wallet.balance.availablePaise / 100)))
                  }
                  className="text-xs font-bold text-[#16A34A] hover:underline"
                >
                  Use Max ({formatINR(wallet.balance.availablePaise)})
                </button>
              )}
            </div>
            <input
              type="number"
              min="100"
              step="1"
              required
              value={withdrawRupees}
              onChange={(e) => setWithdrawRupees(e.target.value)}
              placeholder="e.g. 500"
              className="mt-1 h-10 w-full rounded-xl border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </div>

          <button
            type="submit"
            disabled={busy || wallet.bankAccounts.length === 0 || wallet.balance.availablePaise < 10000}
            className="w-full rounded-xl bg-[#16A34A] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#15803D] disabled:opacity-40"
          >
            {busy ? 'Submitting...' : 'Request Payout (Wait for Owner Approval)'}
          </button>
          <p className="text-[11px] text-slate-500">
            Once requested, your payout sits in Pending status until the Owner reviews and transfers it to your UPI ID / bank.
          </p>
        </form>

        {/* Add Payout Method (UPI ID or Bank) */}
        <form
          onSubmit={addPayoutMethod}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#152238]"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold">Add Payout Method</h2>
            <div className="flex gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setPayoutMethodTab('UPI')}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1 text-xs font-bold ${
                  payoutMethodTab === 'UPI'
                    ? 'bg-[#16A34A] text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" /> UPI ID
              </button>
              <button
                type="button"
                onClick={() => setPayoutMethodTab('BANK')}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1 text-xs font-bold ${
                  payoutMethodTab === 'BANK'
                    ? 'bg-[#142B49] text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Building2 className="h-3.5 w-3.5" /> Bank
              </button>
            </div>
          </div>

          {payoutMethodTab === 'UPI' ? (
            <div className="space-y-3">
              <input
                type="text"
                required
                placeholder="Your Full Name (as on UPI)"
                value={upiForm.accountHolderName}
                onChange={(e) => setUpiForm({ ...upiForm, accountHolderName: e.target.value })}
                className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
              <input
                type="text"
                required
                placeholder="Your UPI ID (e.g. jay@okicici or 9876543210@ybl)"
                value={upiForm.upiId}
                onChange={(e) => setUpiForm({ ...upiForm, upiId: e.target.value })}
                className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
              <p className="text-[11px] text-slate-500">
                Supports Google Pay, PhonePe, Paytm, BHIM, and all Indian UPI handles.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <input
                type="text"
                required
                placeholder="Account Holder Name"
                value={bankForm.accountHolderName}
                onChange={(e) => setBankForm({ ...bankForm, accountHolderName: e.target.value })}
                className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
              <input
                type="text"
                required
                placeholder="Bank Name"
                value={bankForm.bankName}
                onChange={(e) => setBankForm({ ...bankForm, bankName: e.target.value })}
                className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Account Number"
                  value={bankForm.accountNumber}
                  onChange={(e) => setBankForm({ ...bankForm, accountNumber: e.target.value })}
                  className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
                <input
                  type="text"
                  required
                  placeholder="IFSC Code (e.g. HDFC0001234)"
                  value={bankForm.ifscCode}
                  onChange={(e) =>
                    setBankForm({ ...bankForm, ifscCode: e.target.value.toUpperCase() })
                  }
                  className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <input
                type="text"
                placeholder="UPI ID (Optional)"
                value={bankForm.upiId}
                onChange={(e) => setBankForm({ ...bankForm, upiId: e.target.value })}
                className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-[#142B49] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#1e3a5f]"
          >
            {payoutMethodTab === 'UPI' ? 'Save UPI ID' : 'Save Bank Account'}
          </button>

          {wallet.bankAccounts.length > 0 && (
            <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
              <p className="text-xs font-bold text-slate-500">Saved Payout Destinations</p>
              {wallet.bankAccounts.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between rounded-lg bg-[#F8FAFC] px-3 py-2 text-xs dark:bg-slate-900"
                >
                  <span>
                    {b.payoutMethod === 'UPI' || b.upiId
                      ? `UPI: ${b.upiId} (${b.accountHolderName})`
                      : `${b.bankName} •••• ${b.accountNumberLast4} (${b.ifscCode})`}
                  </span>
                  <button
                    type="button"
                    onClick={() => removePayoutMethod(b.id)}
                    aria-label="Remove payout destination"
                    className="text-rose-600 hover:text-rose-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </form>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#152238]">
        <h2 className="text-lg font-bold">Payout Requests</h2>
        {wallet.payouts.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">No payout requests yet.</p>
        ) : (
          <div className="mt-4 space-y-2 text-sm">
            {wallet.payouts.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 p-3 dark:border-slate-800"
              >
                <div>
                  <p className="font-semibold">
                    {formatINR(p.amountPaise, true)} →{' '}
                    {p.bankAccount.upiId
                      ? `UPI (${p.bankAccount.upiId})`
                      : `${p.bankAccount.bankName} (•••• ${p.bankAccount.accountNumberLast4})`}
                  </p>
                  <p className="text-xs text-slate-500">
                    {new Date(p.createdAt).toLocaleString('en-IN')}
                    {p.providerReference ? ` • Ref: ${p.providerReference}` : ''}
                    {p.failureReason ? ` • Note: ${p.failureReason}` : ''}
                  </p>
                </div>
                <span
                  className={`rounded-full px-3 py-0.5 text-xs font-bold ${
                    p.status === 'COMPLETED'
                      ? 'bg-emerald-100 text-[#16A34A] dark:bg-emerald-950'
                      : p.status === 'PENDING'
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                        : 'bg-rose-100 text-rose-700 dark:bg-rose-950'
                  }`}
                >
                  {p.status === 'PENDING' ? 'PENDING OWNER APPROVAL' : p.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#152238]">
        <h2 className="text-lg font-bold">Transaction History</h2>
        {wallet.transactions.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">No ledger entries yet.</p>
        ) : (
          <div className="mt-4 space-y-2 text-sm">
            {wallet.transactions.map((t) => (
              <div
                key={t.id}
                className="flex items-center justify-between border-b border-slate-100 py-2.5 last:border-0 dark:border-slate-800"
              >
                <div>
                  <p className="font-medium">{t.description}</p>
                  <p className="text-xs text-slate-500">
                    {t.type} • {new Date(t.createdAt).toLocaleString('en-IN')}
                  </p>
                </div>
                <span className={`font-bold ${t.amountPaise >= 0 ? 'text-[#16A34A]' : 'text-rose-600'}`}>
                  {t.amountPaise >= 0 ? '+' : ''}
                  {formatINR(t.amountPaise, true)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function SellerSalesPage() {
  const [sales, setSales] = useState<Array<{
    id: string;
    ideaTitleSnapshot: string;
    unitPricePaise: number;
    commissionPaise: number;
    sellerProceedsPaise: number;
    order: { orderNumber: string; completedAt: string; status: string; buyer: { profile?: { fullName: string } | null } };
    agreement?: { licenseType: string; licenseVersion: number } | null;
  }>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<typeof sales>('/seller/sales')
      .then(setSales)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState />;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold text-[#142B49] dark:text-white">My Sales</h1>
      {sales.length === 0 ? (
        <p className="text-sm text-slate-500">No completed sales yet.</p>
      ) : (
        <div className="space-y-3">
          {sales.map((s) => (
            <div key={s.id} className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#152238]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-mono text-slate-500">{s.order.orderNumber} • {s.order.status}</p>
                  <h2 className="text-base font-bold">{s.ideaTitleSnapshot}</h2>
                  <p className="text-xs text-slate-500">
                    Buyer: {s.order.buyer.profile?.fullName || 'Verified Buyer'} • License: {s.agreement?.licenseType} (v{s.agreement?.licenseVersion})
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-bold text-[#16A34A]">+{formatINR(s.sellerProceedsPaise, true)}</p>
                  <p className="text-xs text-slate-500">
                    Gross {formatINR(s.unitPricePaise, true)} • Fee {formatINR(s.commissionPaise, true)}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
