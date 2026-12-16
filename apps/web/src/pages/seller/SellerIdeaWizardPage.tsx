import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import {
  calculateCommission,
  DEFAULT_COMMISSION_BPS,
  formatINR,
  LICENSE_TYPES,
  rupeesToPaise,
} from '@syi/shared';
import { LoadingState } from '../../components/States';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';

interface Category {
  id: string;
  name: string;
}

interface UploadedFile {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
}

const STEPS = [
  'Basic Info',
  'Idea Description',
  'Pricing',
  'Idea Materials',
  'Purchase Terms',
  'Preview & Publish',
];

export function SellerIdeaWizardPage() {
  const { id: editId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [step, setStep] = useState(0);
  const [categories, setCategories] = useState<Category[]>([]);
  const [ideaId, setIdeaId] = useState<string | null>(editId || null);
  const [loading, setLoading] = useState(Boolean(editId));
  const [saving, setSaving] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [verifyDevToken, setVerifyDevToken] = useState('');
  const [files, setFiles] = useState<UploadedFile[]>([]);

  const [form, setForm] = useState({
    title: '',
    categoryId: '',
    shortIntro: '',
    coverImageUrl: '',
    descriptionHtml: '',
    problemSolved: '',
    howItWorks: '',
    potentialApps: '',
    benefits: '',
    priceRupees: '1499',
    textDeliverableComplete: false,
    licenseType: LICENSE_TYPES.NON_EXCLUSIVE as string,
    commercialUse: true,
    resaleAllowed: false,
    redistributionAllowed: false,
    deliverablesSummary: '',
    additionalTerms: '',
    rightsConfirmed: false,
  });

  useEffect(() => {
    apiRequest<Category[]>('/marketplace/categories').then((cats) => {
      setCategories(cats);
      if (cats.length > 0) {
        setForm((prev) => ({ ...prev, categoryId: prev.categoryId || cats[0].id }));
      }
    });
  }, []);

  useEffect(() => {
    if (!editId) return;
    setLoading(true);
    apiRequest<{
      id: string;
      title: string;
      categoryId: string;
      shortIntro: string;
      coverImageUrl?: string | null;
      descriptionHtml: string;
      problemSolved: string;
      howItWorks: string;
      potentialApps: string;
      benefits: string;
      pricePaise: number;
      textDeliverableComplete: boolean;
      files: UploadedFile[];
      license?: {
        licenseType: string;
        commercialUse: boolean;
        resaleAllowed: boolean;
        redistributionAllowed: boolean;
        deliverablesSummary: string;
        additionalTerms?: string | null;
        rightsConfirmed: boolean;
      } | null;
    }>(`/seller/ideas/${editId}`)
      .then((idea) => {
        setIdeaId(idea.id);
        setFiles(idea.files || []);
        setForm({
          title: idea.title,
          categoryId: idea.categoryId,
          shortIntro: idea.shortIntro,
          coverImageUrl: idea.coverImageUrl || '',
          descriptionHtml: idea.descriptionHtml,
          problemSolved: idea.problemSolved,
          howItWorks: idea.howItWorks,
          potentialApps: idea.potentialApps,
          benefits: idea.benefits,
          priceRupees: String(idea.pricePaise / 100),
          textDeliverableComplete: idea.textDeliverableComplete,
          licenseType: idea.license?.licenseType || LICENSE_TYPES.NON_EXCLUSIVE,
          commercialUse: idea.license?.commercialUse ?? true,
          resaleAllowed: idea.license?.resaleAllowed ?? false,
          redistributionAllowed: idea.license?.redistributionAllowed ?? false,
          deliverablesSummary: idea.license?.deliverablesSummary || '',
          additionalTerms: idea.license?.additionalTerms || '',
          rightsConfirmed: idea.license?.rightsConfirmed ?? false,
        });
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Unable to load idea'))
      .finally(() => setLoading(false));
  }, [editId]);

  const pricePaise = (() => {
    const num = Number(form.priceRupees);
    return Number.isFinite(num) && num >= 0 ? rupeesToPaise(num) : 0;
  })();
  const earnings = calculateCommission(pricePaise, DEFAULT_COMMISSION_BPS);

  const persistDraft = async (): Promise<string | null> => {
    setError('');
    setStatusMsg('');
    if (!form.categoryId) {
      setError('Please select a category first.');
      return null;
    }
    setSaving(true);
    try {
      const safeTitle = form.title.trim().length >= 2 ? form.title.trim() : 'Untitled Idea Draft';
      const safePricePaise = pricePaise >= 4900 ? pricePaise : 149900;

      const payload = {
        title: safeTitle,
        categoryId: form.categoryId,
        shortIntro: form.shortIntro,
        coverImageUrl: form.coverImageUrl,
        descriptionHtml: form.descriptionHtml,
        problemSolved: form.problemSolved,
        howItWorks: form.howItWorks,
        potentialApps: form.potentialApps,
        benefits: form.benefits,
        pricePaise: safePricePaise,
        textDeliverableComplete: form.textDeliverableComplete,
        license: {
          licenseType: form.licenseType,
          commercialUse: form.commercialUse,
          resaleAllowed: form.resaleAllowed,
          redistributionAllowed: form.redistributionAllowed,
          deliverablesSummary: form.deliverablesSummary,
          additionalTerms: form.additionalTerms,
          rightsConfirmed: form.rightsConfirmed,
        },
      };

      if (ideaId) {
        await apiRequest(`/seller/ideas/${ideaId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        setStatusMsg('Draft saved.');
        return ideaId;
      } else {
        const created = await apiRequest<{ id: string }>('/seller/ideas', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setIdeaId(created.id);
        setStatusMsg('Draft created.');
        return created.id;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save listing.');
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setStatusMsg('');
    let targetId = ideaId;
    if (!targetId) {
      targetId = await persistDraft();
      if (!targetId) return;
    }
    const fd = new FormData();
    fd.append('cover', file);
    setUploadingFile(true);
    try {
      const res = await apiRequest<{ coverImageUrl: string }>(`/seller/ideas/${targetId}/cover`, {
        method: 'POST',
        body: fd,
      });
      setForm((prev) => ({ ...prev, coverImageUrl: res.coverImageUrl }));
      setStatusMsg(`Cover image "${file.name}" uploaded.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cover upload failed');
    } finally {
      setUploadingFile(false);
      e.target.value = '';
    }
  };

  const handleMaterialUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setStatusMsg('');
    let targetId = ideaId;
    if (!targetId) {
      targetId = await persistDraft();
      if (!targetId) return;
    }
    const fd = new FormData();
    fd.append('file', file);
    setUploadingFile(true);
    try {
      const uploaded = await apiRequest<UploadedFile>(`/seller/ideas/${targetId}/files`, {
        method: 'POST',
        body: fd,
      });
      setFiles((prev) => [...prev, uploaded]);
      setStatusMsg(`Material "${uploaded.originalName}" scanned and uploaded to private storage.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Material upload failed');
    } finally {
      setUploadingFile(false);
      e.target.value = '';
    }
  };

  const removeFile = async (fileId: string) => {
    if (!ideaId) return;
    setError('');
    try {
      await apiRequest(`/seller/ideas/${ideaId}/files/${fileId}`, { method: 'DELETE' });
      setFiles((prev) => prev.filter((f) => f.id !== fileId));
      setStatusMsg('File removed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove file');
    }
  };

  const submitForModeration = async () => {
    setError('');
    setStatusMsg('');
    if (form.title.trim().length < 5) {
      setError('Step 1: Idea Title must be at least 5 characters.');
      setStep(0);
      return;
    }
    if (form.shortIntro.trim().length < 20) {
      setError('Step 1: Short Introduction must be at least 20 characters.');
      setStep(0);
      return;
    }
    if (form.descriptionHtml.trim().length < 50) {
      setError('Step 2: Complete Idea Description must be at least 50 characters.');
      setStep(1);
      return;
    }
    if (form.problemSolved.trim().length < 20 || form.howItWorks.trim().length < 20) {
      setError('Step 2: Problem Solved and How It Works must each be at least 20 characters.');
      setStep(1);
      return;
    }
    if (form.potentialApps.trim().length < 10 || form.benefits.trim().length < 10) {
      setError('Step 2: Potential Applications and Benefits must each be at least 10 characters.');
      setStep(1);
      return;
    }
    if (pricePaise < 4900) {
      setError('Step 3: Minimum selling price is ₹49.');
      setStep(2);
      return;
    }
    if (files.length === 0 && !form.textDeliverableComplete) {
      setError('Step 4: Upload at least one supporting document or confirm your written blueprint is a complete deliverable.');
      setStep(3);
      return;
    }
    if (form.deliverablesSummary.trim().length < 10) {
      setError('Step 5: Describe what exactly the buyer receives (at least 10 characters).');
      setStep(4);
      return;
    }
    if (!form.rightsConfirmed) {
      setError('Step 5: You must confirm ownership and licensing rights before publishing.');
      setStep(4);
      return;
    }

    const targetId = await persistDraft();
    if (!targetId) return;

    setSaving(true);
    setError('');
    try {
      const submitted = await apiRequest<{ status: string }>(`/seller/ideas/${targetId}/submit`, {
        method: 'POST',
      });
      navigate(submitted.status === 'PUBLISHED' ? '/seller/ideas?published=1' : '/seller/ideas?submitted=1');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed');
    } finally {
      setSaving(false);
    }
  };

  const triggerVerifyEmail = async () => {
    setError('');
    const res = await apiRequest<{ devVerifyToken?: string }>('/auth/resend-verification', {
      method: 'POST',
    });
    if (res.devVerifyToken) {
      setVerifyDevToken(res.devVerifyToken);
    } else {
      setStatusMsg('Verification email sent. Check your inbox.');
    }
  };

  if (loading) return <LoadingState label="Loading idea editor..." />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#142B49] dark:text-white">
          {editId ? 'Edit Idea Listing' : 'Sell an Idea — 5-Step Listing Studio'}
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Package your concept once. Buyers receive materials automatically after payment verification.
        </p>
      </div>

      {user && !user.emailVerified && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 shrink-0" />
            <span>Verify your email before saving, uploading files, or submitting an idea listing.</span>
          </div>
          {verifyDevToken ? (
            <Link
              to={`/verify-email?token=${verifyDevToken}`}
              className="rounded-lg bg-[#16A34A] px-3.5 py-1.5 text-xs font-bold text-white"
            >
              Complete Email Verification →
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

      {/* Stepper */}
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {STEPS.map((label, idx) => (
          <button
            key={label}
            type="button"
            onClick={() => setStep(idx)}
            className={`rounded-xl border px-2 py-2.5 text-center text-xs font-semibold transition ${
              step === idx
                ? 'border-[#16A34A] bg-[#16A34A] text-white'
                : idx < step
                  ? 'border-emerald-300 bg-emerald-50 text-[#16A34A] dark:border-emerald-900 dark:bg-emerald-950/40'
                  : 'border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-[#152238] dark:text-slate-400'
            }`}
          >
            {idx + 1}. {label}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 p-3.5 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
          {error}
        </div>
      )}
      {statusMsg && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-3.5 text-sm text-[#16A34A] dark:border-emerald-900 dark:bg-emerald-950/40">
          {statusMsg}
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#152238]">
        {step === 0 && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold">Step 1: Basic Information</h2>
            <div>
              <label className="block text-xs font-semibold">Idea Title (min 5 chars)</label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g., Solar-Passive Courtyard Duplex Concept for 30x40 Plots"
                className="mt-1 h-11 w-full rounded-xl border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold">Category</label>
              <select
                value={form.categoryId}
                onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                className="mt-1 h-11 w-full rounded-xl border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold">Short Introduction (Public Summary, min 20 chars)</label>
              <textarea
                rows={3}
                value={form.shortIntro}
                onChange={(e) => setForm({ ...form, shortIntro: e.target.value })}
                placeholder="Concise hook summarizing the concept without giving away the full blueprint..."
                className="mt-1 w-full rounded-xl border border-slate-300 p-3 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold">Cover Image (JPEG, PNG, WebP — Max 5MB)</label>
              <div className="mt-2 flex flex-wrap items-center gap-4">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={uploadingFile}
                  onChange={handleCoverUpload}
                />
                {form.coverImageUrl && (
                  <img
                    src={form.coverImageUrl}
                    alt="Cover preview"
                    className="h-16 w-24 rounded-lg object-cover"
                  />
                )}
              </div>
              {uploadingFile && <p className="mt-1 text-xs text-[#16A34A]">Uploading cover image...</p>}
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold">Step 2: Complete Idea Description (Protected Paid Content)</h2>
            <p className="text-xs text-slate-500">
              Only the first 220 characters are previewed publicly. Complete content unlocks exclusively for verified buyers.
            </p>
            <div>
              <label className="block text-xs font-semibold">Complete Idea Description (min 50 chars)</label>
              <textarea
                rows={5}
                value={form.descriptionHtml}
                onChange={(e) => setForm({ ...form, descriptionHtml: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 p-3 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold">Problem the Idea Solves (min 20 chars)</label>
              <textarea
                rows={3}
                value={form.problemSolved}
                onChange={(e) => setForm({ ...form, problemSolved: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 p-3 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold">How the Idea Works (min 20 chars)</label>
              <textarea
                rows={3}
                value={form.howItWorks}
                onChange={(e) => setForm({ ...form, howItWorks: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 p-3 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold">Potential Applications (min 10 chars)</label>
                <textarea
                  rows={3}
                  value={form.potentialApps}
                  onChange={(e) => setForm({ ...form, potentialApps: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-300 p-3 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold">Benefits and Advantages (min 10 chars)</label>
                <textarea
                  rows={3}
                  value={form.benefits}
                  onChange={(e) => setForm({ ...form, benefits: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-300 p-3 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-6">
            <h2 className="text-lg font-bold">Step 3: Pricing & Automatic Earnings Calculator</h2>
            <div>
              <label className="block text-xs font-semibold">Selling Price (INR)</label>
              <input
                type="number"
                min="49"
                step="1"
                value={form.priceRupees}
                onChange={(e) => setForm({ ...form, priceRupees: e.target.value })}
                className="mt-1 h-12 w-full max-w-xs rounded-xl border border-slate-300 px-4 text-lg font-bold dark:border-slate-700 dark:bg-slate-900"
              />
              <p className="mt-1 text-xs text-slate-500">Minimum ₹49. Commission is deducted from seller proceeds, never added to buyer checkout.</p>
            </div>

            <div className="max-w-md rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5 dark:border-emerald-900 dark:bg-emerald-950/30">
              <div className="space-y-2.5 text-sm">
                <div className="flex justify-between">
                  <span>Idea Price (Buyer Pays)</span>
                  <span className="font-bold">{formatINR(earnings.grossPaise, true)}</span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>Platform Commission (5%)</span>
                  <span>- {formatINR(earnings.commissionPaise, true)}</span>
                </div>
                <hr className="border-emerald-200 dark:border-emerald-800" />
                <div className="flex justify-between text-base font-extrabold text-[#16A34A]">
                  <span>Your Seller Earnings (95%)</span>
                  <span>{formatINR(earnings.sellerProceedsPaise, true)}</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-5">
            <h2 className="text-lg font-bold">Step 4: Idea Materials (Private Protected Storage)</h2>
            <p className="text-xs text-slate-500">
              Supported: PDF, DOC, DOCX, PPT, PPTX, XLS, XLSX, TXT, MD, JPG, PNG, WebP, ZIP (max 25 MB each). Files are stored privately and delivered automatically only after verified payment.
            </p>

            <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-[#F8FAFC] p-8 text-center transition hover:border-[#16A34A] dark:border-slate-700 dark:bg-slate-900/50">
              <UploadCloud className="h-8 w-8 text-[#16A34A]" />
              <span className="mt-2 text-sm font-semibold">
                {uploadingFile ? 'Scanning & uploading...' : 'Click to upload supporting materials'}
              </span>
              <input
                type="file"
                accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.md,.jpg,.jpeg,.png,.webp,.zip"
                disabled={uploadingFile}
                onChange={handleMaterialUpload}
                className="hidden"
              />
            </label>

            {files.length > 0 && (
              <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                {files.map((f) => (
                  <li key={f.id} className="flex items-center justify-between px-4 py-3 text-sm">
                    <span className="flex items-center gap-2">
                      <FileText className="h-4 w-4 text-[#16A34A]" />
                      {f.originalName}
                      <span className="text-xs text-slate-400">
                        ({(f.sizeBytes / 1024).toFixed(1)} KB)
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => removeFile(f.id)}
                      className="text-rose-600 hover:text-rose-700"
                      aria-label={`Remove ${f.originalName}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 p-4 text-sm dark:border-slate-800">
              <input
                type="checkbox"
                checked={form.textDeliverableComplete}
                onChange={(e) => setForm({ ...form, textDeliverableComplete: e.target.checked })}
                className="mt-1"
              />
              <span>
                My complete written blueprint in Step 2 is self-contained and ready as a digital deliverable even without file attachments.
              </span>
            </label>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold">Step 5: Purchase and Ownership Terms</h2>
            <div>
              <label className="block text-xs font-semibold">License Type</label>
              <select
                value={form.licenseType}
                onChange={(e) => setForm({ ...form, licenseType: e.target.value })}
                className="mt-1 h-11 w-full rounded-xl border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
              >
                <option value={LICENSE_TYPES.NON_EXCLUSIVE}>Non-Exclusive Usage Rights</option>
                <option value={LICENSE_TYPES.EXCLUSIVE}>Exclusive Rights Transfer (Locks after 1st sale)</option>
                <option value={LICENSE_TYPES.LIMITED}>Limited Usage License</option>
                <option value={LICENSE_TYPES.CUSTOM}>Custom Terms</option>
              </select>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <label className="flex items-center gap-2 rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-800">
                <input
                  type="checkbox"
                  checked={form.commercialUse}
                  onChange={(e) => setForm({ ...form, commercialUse: e.target.checked })}
                />
                Commercial Use Permitted
              </label>
              <label className="flex items-center gap-2 rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-800">
                <input
                  type="checkbox"
                  checked={form.resaleAllowed}
                  onChange={(e) => setForm({ ...form, resaleAllowed: e.target.checked })}
                />
                Resale Allowed
              </label>
              <label className="flex items-center gap-2 rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-800">
                <input
                  type="checkbox"
                  checked={form.redistributionAllowed}
                  onChange={(e) => setForm({ ...form, redistributionAllowed: e.target.checked })}
                />
                Redistribution Allowed
              </label>
            </div>

            <div>
              <label className="block text-xs font-semibold">What Exactly the Buyer Receives (min 10 chars)</label>
              <textarea
                rows={3}
                value={form.deliverablesSummary}
                onChange={(e) => setForm({ ...form, deliverablesSummary: e.target.value })}
                placeholder="e.g., 24-page architectural PDF, floor plan zoning matrix, and material BOQ"
                className="mt-1 w-full rounded-xl border border-slate-300 p-3 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold">Additional Conditions (Optional)</label>
              <textarea
                rows={2}
                value={form.additionalTerms}
                onChange={(e) => setForm({ ...form, additionalTerms: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 p-3 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>

            <label className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 text-sm dark:border-emerald-900 dark:bg-emerald-950/20">
              <input
                type="checkbox"
                checked={form.rightsConfirmed}
                onChange={(e) => setForm({ ...form, rightsConfirmed: e.target.checked })}
                className="mt-1"
              />
              <span>
                I confirm that I hold all necessary original rights to sell or license these submitted materials.
              </span>
            </label>
          </div>
        )}

        {step === 5 && (
          <div className="space-y-5">
            <div className="flex items-center gap-2 text-lg font-bold text-[#142B49] dark:text-white">
              <CheckCircle2 className="h-5 w-5 text-[#16A34A]" />
              Step 6: Listing Preview & Submit for Moderation
            </div>
            <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-5 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="text-xl font-extrabold">{form.title || 'Untitled Idea'}</h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{form.shortIntro}</p>
              <div className="mt-4 flex flex-wrap gap-4 text-xs font-semibold">
                <span className="rounded-full bg-[#16A34A] px-3 py-1 text-white">
                  Price: {formatINR(earnings.grossPaise, true)}
                </span>
                <span className="rounded-full bg-slate-200 px-3 py-1 text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                  Net Earnings: {formatINR(earnings.sellerProceedsPaise, true)}
                </span>
                <span className="rounded-full bg-slate-200 px-3 py-1 text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                  Files Attached: {files.length}
                </span>
                <span className="rounded-full bg-slate-200 px-3 py-1 text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                  Rights: {form.licenseType}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Navigation Footer */}
        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5 dark:border-slate-800">
          <div className="flex gap-2">
            {step > 0 && (
              <button
                type="button"
                onClick={() => setStep((s) => s - 1)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold dark:border-slate-700"
              >
                Back
              </button>
            )}
            <button
              type="button"
              disabled={saving}
              onClick={persistDraft}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              {saving ? 'Saving...' : 'Save Draft'}
            </button>
          </div>

          {step < STEPS.length - 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s + 1)}
              className="rounded-xl bg-[#142B49] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#1e3a5f]"
            >
              Continue
            </button>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={submitForModeration}
              className="rounded-xl bg-[#16A34A] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#15803D] disabled:opacity-50"
            >
              {saving ? 'Submitting...' : 'Submit for Moderation Review'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
