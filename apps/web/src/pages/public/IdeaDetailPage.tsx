import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Bookmark,
  CheckCircle2,
  Download,
  FileText,
  Lock,
  ShieldCheck,
  Star,
} from 'lucide-react';
import { formatINR } from '@syi/shared';
import { ErrorState, LoadingState } from '../../components/States';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';

interface IdeaDetailData {
  id: string;
  slug: string;
  title: string;
  shortIntro: string;
  coverImageUrl?: string | null;
  pricePaise: number;
  status: string;
  isExclusiveSold: boolean;
  ratingAvg: number;
  ratingCount: number;
  salesCount: number;
  category: { name: string; slug: string };
  seller: {
    id: string;
    isVerifiedSeller?: boolean;
    memberSince: string;
    profile?: {
      fullName: string;
      username: string;
      bio?: string | null;
      country: string;
      sellerAvgRating: number;
      sellerReviewCount: number;
    } | null;
  };
  license?: {
    licenseType: string;
    commercialUse: boolean;
    resaleAllowed: boolean;
    redistributionAllowed: boolean;
    deliverablesSummary: string;
    additionalTerms?: string | null;
    version: number;
  } | null;
  reviews: Array<{
    id: string;
    rating: number;
    comment: string;
    sellerResponse?: string | null;
    createdAt: string;
    buyer: { profile?: { fullName: string; username: string } | null };
  }>;
  isSaved: boolean;
  isSeller: boolean;
  isPurchased: boolean;
  entitlementId?: string | null;
  protectedPreview: string;
  deliverableFilesSummary: Array<{
    id: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
  }>;
  protectedContent?: {
    descriptionHtml: string;
    problemSolved: string;
    howItWorks: string;
    potentialApps: string;
    benefits: string;
  } | null;
}

export function IdeaDetailPage() {
  const { slug } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [idea, setIdea] = useState<IdeaDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest<IdeaDetailData>(`/marketplace/ideas/${slug}`);
      setIdea(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load idea.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  const toggleSave = async () => {
    if (!user || !idea) {
      navigate('/login');
      return;
    }
    setSaving(true);
    try {
      await apiRequest(`/marketplace/saved/${idea.id}`, {
        method: idea.isSaved ? 'DELETE' : 'POST',
      });
      setIdea({ ...idea, isSaved: !idea.isSaved });
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingState label="Loading idea details..." />;
  if (error || !idea) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <ErrorState message={error || 'Idea not found'} onRetry={load} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="grid gap-8 lg:grid-cols-3">
        {/* Left Main Content */}
        <div className="space-y-8 lg:col-span-2">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
              <Link
                to={`/categories/${idea.category.slug}`}
                className="rounded-full bg-emerald-50 px-3 py-1 text-[#16A34A] dark:bg-emerald-950/60"
              >
                {idea.category.name}
              </Link>
              <span className="inline-flex items-center gap-1 text-amber-500">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                {idea.ratingAvg > 0 ? `${idea.ratingAvg.toFixed(1)} (${idea.ratingCount} reviews)` : 'No reviews yet'}
              </span>
              <span className="text-slate-400">• {idea.salesCount} acquisitions</span>
            </div>

            <h1 className="mt-3 text-3xl font-extrabold text-[#142B49] dark:text-white">
              {idea.title}
            </h1>
            <p className="mt-3 text-base text-slate-600 dark:text-slate-300">{idea.shortIntro}</p>
          </div>

          {idea.coverImageUrl && (
            <img
              src={idea.coverImageUrl}
              alt={idea.title}
              className="aspect-[16/9] w-full rounded-2xl border border-slate-200 object-cover dark:border-slate-800"
            />
          )}

          {/* Protected Preview or Full Purchased Content */}
          {idea.protectedContent ? (
            <div className="space-y-6 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-6 dark:border-emerald-900 dark:bg-emerald-950/20">
              <div className="flex items-center gap-2 text-sm font-bold text-[#16A34A]">
                <CheckCircle2 className="h-5 w-5" />
                Full Paid Content Unlocked
              </div>
              <div
                className="prose prose-sm max-w-none dark:prose-invert"
                dangerouslySetInnerHTML={{ __html: idea.protectedContent.descriptionHtml }}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl bg-white p-4 dark:bg-slate-900">
                  <h3 className="text-sm font-bold">Problem Solved</h3>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                    {idea.protectedContent.problemSolved}
                  </p>
                </div>
                <div className="rounded-xl bg-white p-4 dark:bg-slate-900">
                  <h3 className="text-sm font-bold">How It Works</h3>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                    {idea.protectedContent.howItWorks}
                  </p>
                </div>
                <div className="rounded-xl bg-white p-4 dark:bg-slate-900">
                  <h3 className="text-sm font-bold">Potential Applications</h3>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                    {idea.protectedContent.potentialApps}
                  </p>
                </div>
                <div className="rounded-xl bg-white p-4 dark:bg-slate-900">
                  <h3 className="text-sm font-bold">Benefits & Advantages</h3>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                    {idea.protectedContent.benefits}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-6 dark:border-slate-800 dark:bg-[#152238]">
              <div className="flex items-center gap-2 text-sm font-bold text-[#142B49] dark:text-white">
                <Lock className="h-4 w-4 text-[#16A34A]" />
                Protected Concept Preview
              </div>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {idea.protectedPreview}
              </p>
              <div className="mt-5 rounded-xl border border-dashed border-slate-300 bg-white p-4 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
                Complete execution blueprint, problem analysis, mechanics, applications, and private deliverable files are automatically unlocked immediately after verified payment.
              </div>
            </div>
          )}

          {/* Expected Deliverables */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#152238]">
            <h2 className="text-lg font-bold text-[#142B49] dark:text-white">
              Expected Deliverables
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              {idea.license?.deliverablesSummary}
            </p>
            {idea.deliverableFilesSummary.length > 0 && (
              <ul className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                {idea.deliverableFilesSummary.map((file) => (
                  <li key={file.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                    <span className="flex items-center gap-2">
                      <FileText className="h-4 w-4 text-[#16A34A]" />
                      {file.originalName}
                    </span>
                    <span className="text-xs text-slate-500">
                      {(file.sizeBytes / 1024).toFixed(1)} KB • {idea.isPurchased || idea.isSeller ? 'Ready' : 'Locked'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Verified Reviews */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#152238]">
            <h2 className="text-lg font-bold text-[#142B49] dark:text-white">
              Verified Buyer Reviews ({idea.reviews.length})
            </h2>
            {idea.reviews.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">No verified reviews yet for this listing.</p>
            ) : (
              <div className="mt-4 space-y-4">
                {idea.reviews.map((rev) => (
                  <div key={rev.id} className="border-b border-slate-100 pb-4 last:border-0 dark:border-slate-800">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[#142B49] dark:text-white">
                        {rev.buyer.profile?.fullName || 'Verified Buyer'}
                      </span>
                      <span className="inline-flex items-center gap-1 text-amber-500">
                        <Star className="h-3.5 w-3.5 fill-amber-400" /> {rev.rating}/5
                      </span>
                    </div>
                    <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{rev.comment}</p>
                    {rev.sellerResponse && (
                      <div className="mt-2 rounded-lg bg-slate-50 p-3 text-xs dark:bg-slate-900">
                        <span className="font-semibold text-[#16A34A]">Seller response: </span>
                        {rev.sellerResponse}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Purchase & License Card */}
        <aside className="space-y-6">
          <div className="sticky top-24 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-[#152238]">
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Idea Price
              </span>
              <span className="text-3xl font-extrabold text-[#142B49] dark:text-white">
                {formatINR(idea.pricePaise)}
              </span>
            </div>

            {idea.license && (
              <div className="mt-5 space-y-2 rounded-xl bg-[#F8FAFC] p-4 text-xs dark:bg-slate-900">
                <div className="flex items-center gap-1.5 font-bold text-[#142B49] dark:text-white">
                  <ShieldCheck className="h-4 w-4 text-[#16A34A]" />
                  Rights: {idea.license.licenseType.replace('_', ' ')} (v{idea.license.version})
                </div>
                <p>Commercial Usage: {idea.license.commercialUse ? 'Permitted' : 'Restricted'}</p>
                <p>Resale Allowed: {idea.license.resaleAllowed ? 'Yes' : 'No'}</p>
                <p>Redistribution: {idea.license.redistributionAllowed ? 'Allowed' : 'Prohibited'}</p>
              </div>
            )}

            <div className="mt-6 space-y-3">
              {idea.isPurchased && idea.entitlementId ? (
                <Link
                  to={`/buyer/purchases/${idea.entitlementId}`}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#16A34A] py-3 text-sm font-bold text-white hover:bg-[#15803D]"
                >
                  <Download className="h-4 w-4" />
                  Open Purchased Materials
                </Link>
              ) : idea.isSeller ? (
                <Link
                  to={`/seller/edit/${idea.id}`}
                  className="block w-full rounded-xl bg-[#142B49] py-3 text-center text-sm font-bold text-white"
                >
                  Manage Your Listing
                </Link>
              ) : idea.isExclusiveSold ? (
                <button
                  type="button"
                  disabled
                  className="w-full cursor-not-allowed rounded-xl bg-slate-300 py-3 text-sm font-bold text-slate-600"
                >
                  Exclusive Rights Sold
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    navigate(
                      user
                        ? `/checkout/${idea.id}`
                        : `/login?redirect=${encodeURIComponent(`/checkout/${idea.id}`)}`
                    )
                  }
                  className="w-full rounded-xl bg-[#16A34A] py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#15803D]"
                >
                  Purchase &amp; Unlock Automatically
                </button>
              )}

              <button
                type="button"
                disabled={saving}
                onClick={toggleSave}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 py-2.5 text-sm font-semibold text-[#142B49] hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Bookmark className={`h-4 w-4 ${idea.isSaved ? 'fill-[#16A34A] text-[#16A34A]' : ''}`} />
                {idea.isSaved ? 'Saved in Wishlist' : 'Save Idea'}
              </button>
            </div>

            {/* Seller Summary */}
            <div className="mt-6 border-t border-slate-200 pt-5 dark:border-slate-800">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Idea Creator
              </p>
              <Link
                to={idea.seller.profile?.username ? `/u/${idea.seller.profile.username}` : '#'}
                className="mt-2 inline-flex items-center gap-1.5 font-bold text-[#142B49] hover:text-[#16A34A] dark:text-white"
              >
                {idea.seller.profile?.fullName || 'Verified Seller'}
                {idea.seller.isVerifiedSeller && (
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-[#16A34A] dark:bg-emerald-950/60">
                    Verified Seller
                  </span>
                )}
              </Link>
              <p className="mt-1 text-xs text-slate-500">
                @{idea.seller.profile?.username} • {idea.seller.profile?.country || 'India'}
              </p>
              {idea.seller.profile && idea.seller.profile.sellerReviewCount > 0 && (
                <p className="mt-1 text-xs font-medium text-amber-500">
                  ★ {idea.seller.profile.sellerAvgRating.toFixed(1)} seller rating ({idea.seller.profile.sellerReviewCount} reviews)
                </p>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
