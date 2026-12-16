import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Archive, CheckCircle2, Edit3, Send } from 'lucide-react';
import { formatINR } from '@syi/shared';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { EmptyState, ErrorState, LoadingState } from '../../components/States';
import { apiRequest } from '../../lib/api';

interface SellerIdeaRow {
  id: string;
  slug: string;
  title: string;
  status: string;
  moderationNote?: string | null;
  pricePaise: number;
  salesCount: number;
  isExclusiveSold: boolean;
  category: { name: string };
  files: Array<{ id: string }>;
}

export function SellerIdeasPage() {
  const [searchParams] = useSearchParams();
  const submittedJustNow = searchParams.get('submitted') === '1';
  const publishedJustNow = searchParams.get('published') === '1';
  const [ideas, setIdeas] = useState<SellerIdeaRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [archiveTarget, setArchiveTarget] = useState<SellerIdeaRow | null>(null);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<SellerIdeaRow[]>('/seller/ideas');
      setIdeas(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load listings.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const submitForReview = async (id: string) => {
    try {
      await apiRequest(`/seller/ideas/${id}/submit`, { method: 'POST' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit.');
    }
  };

  const confirmArchive = async () => {
    if (!archiveTarget) return;
    await apiRequest(`/seller/ideas/${archiveTarget.id}/archive`, { method: 'POST' });
    setArchiveTarget(null);
    await load();
  };

  if (loading) return <LoadingState />;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold text-[#142B49] dark:text-white">My Listed Ideas</h1>
        <Link
          to="/seller/create"
          className="rounded-xl bg-[#16A34A] px-4 py-2 text-sm font-bold text-white"
        >
          + Create Idea
        </Link>
      </div>

      {publishedJustNow && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-[#16A34A] dark:border-emerald-900 dark:bg-emerald-950/30">
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <span>
            Your idea is now <strong>PUBLISHED</strong> and live on the public homepage and marketplace!
          </span>
        </div>
      )}

      {submittedJustNow && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-[#16A34A] dark:border-emerald-900 dark:bg-emerald-950/30">
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <span>
            Your idea has been submitted for moderation (<code>PENDING_REVIEW</code>). Once approved in the Admin Console, it appears live in the marketplace.
          </span>
        </div>
      )}

      {error && <ErrorState message={error} onRetry={load} />}

      {ideas.length === 0 ? (
        <EmptyState
          title="No idea listings yet"
          description="Create your first idea listing, attach private materials, and earn 95% on every sale."
        />
      ) : (
        <div className="space-y-4">
          {ideas.map((idea) => (
            <div
              key={idea.id}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center dark:border-slate-800 dark:bg-[#152238]"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      idea.status === 'PUBLISHED'
                        ? 'bg-emerald-100 text-[#16A34A] dark:bg-emerald-950'
                        : idea.status === 'PENDING_REVIEW'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                          : idea.status === 'REJECTED' || idea.status === 'SUSPENDED'
                            ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                            : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {idea.status === 'PUBLISHED' ? 'APPROVED & PUBLISHED' : idea.status}
                  </span>
                  <span className="text-xs text-slate-500">{idea.category.name}</span>
                  {idea.isExclusiveSold && (
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-700">
                      Exclusive Sold
                    </span>
                  )}
                </div>
                <h2 className="mt-1.5 text-base font-bold text-[#142B49] dark:text-white">
                  {idea.title}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  {formatINR(idea.pricePaise)} • {idea.files.length} private files • {idea.salesCount} sales
                </p>
                {idea.status === 'PENDING_REVIEW' && (
                  <p className="mt-1.5 text-xs font-medium text-amber-600 dark:text-amber-400">
                    Awaiting Owner/Admin approval before appearing on the public homepage &amp; marketplace.
                  </p>
                )}
                {idea.moderationNote && (
                  <p className="mt-2 text-xs text-rose-600">Moderation note: {idea.moderationNote}</p>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {idea.status === 'PUBLISHED' && (
                  <Link
                    to={`/ideas/${idea.slug}`}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-bold text-[#16A34A] hover:bg-emerald-100 dark:bg-emerald-950/60"
                  >
                    View Live →
                  </Link>
                )}
                {!idea.isExclusiveSold && (
                  <Link
                    to={`/seller/edit/${idea.id}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold dark:border-slate-700"
                  >
                    <Edit3 className="h-3.5 w-3.5" /> Edit
                  </Link>
                )}
                {(idea.status === 'DRAFT' || idea.status === 'REJECTED') && (
                  <button
                    type="button"
                    onClick={() => submitForReview(idea.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#16A34A] px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    <Send className="h-3.5 w-3.5" /> Submit
                  </button>
                )}
                {idea.status !== 'ARCHIVED' && (
                  <button
                    type="button"
                    onClick={() => setArchiveTarget(idea)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                  >
                    <Archive className="h-3.5 w-3.5" /> Archive
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title="Archive Idea Listing?"
        description="Archiving removes the listing from public discovery. Existing buyers retain full access to previously purchased materials."
        confirmLabel="Archive Listing"
        onConfirm={confirmArchive}
        onCancel={() => setArchiveTarget(null)}
      />
    </div>
  );
}
