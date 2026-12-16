import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Crown, Search, SlidersHorizontal } from 'lucide-react';
import { rupeesToPaise } from '@syi/shared';
import { IdeaCard, PublicIdeaSummary } from '../../components/IdeaCard';
import { EmptyState, ErrorState, LoadingState } from '../../components/States';
import { apiRequest } from '../../lib/api';

interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  publishedCount: number;
}

interface IdeasResponse {
  items: PublicIdeaSummary[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export function ExplorePage() {
  const { slug: routeCategorySlug } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();

  const [q, setQ] = useState(searchParams.get('q') || '');
  const [category, setCategory] = useState(routeCategorySlug || searchParams.get('category') || '');
  const [sort, setSort] = useState(searchParams.get('sort') || 'trending');
  const [minInr, setMinInr] = useState(searchParams.get('min') || '');
  const [maxInr, setMaxInr] = useState(searchParams.get('max') || '');
  const [page, setPage] = useState(Number(searchParams.get('page') || 1));

  const [categories, setCategories] = useState<Category[]>([]);
  const [result, setResult] = useState<IdeasResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (routeCategorySlug) setCategory(routeCategorySlug);
  }, [routeCategorySlug]);

  useEffect(() => {
    apiRequest<Category[]>('/marketplace/categories')
      .then(setCategories)
      .catch(() => {});
  }, []);

  const loadIdeas = async (targetPage = page) => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams();
      if (q.trim()) qs.set('q', q.trim());
      if (category) qs.set('category', category);
      if (sort) qs.set('sort', sort);
      if (minInr && Number(minInr) > 0) qs.set('minPricePaise', String(rupeesToPaise(Number(minInr))));
      if (maxInr && Number(maxInr) > 0) qs.set('maxPricePaise', String(rupeesToPaise(Number(maxInr))));
      qs.set('page', String(targetPage));
      qs.set('limit', '12');

      const res = await apiRequest<IdeasResponse>(`/marketplace/ideas?${qs.toString()}`);
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load ideas.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadIdeas(page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category, sort, page]);

  const handleApply = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    const next = new URLSearchParams();
    if (q.trim()) next.set('q', q.trim());
    if (category) next.set('category', category);
    if (sort) next.set('sort', sort);
    setSearchParams(next);
    void loadIdeas(1);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end dark:border-slate-800">
        <div>
          <h1 className="text-3xl font-extrabold text-[#142B49] dark:text-white">
            {category
              ? categories.find((c) => c.slug === category)?.name || 'Category Ideas'
              : 'Explore Ideas Marketplace'}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Browse verified, ready-to-acquire original concepts across 12+ categories.
          </p>
        </div>

        <Link
          to={`/buyer/premium-discovery?q=${encodeURIComponent(q)}&category=${encodeURIComponent(category)}`}
          className="inline-flex items-center gap-2 rounded-xl bg-[#142B49] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#1e3a5f]"
        >
          <Crown className="h-4 w-4 text-amber-400" />
          Unlock Top 10 Matches (₹20)
        </Link>
      </div>

      <form
        onSubmit={handleApply}
        className="mt-6 grid gap-3 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4 md:grid-cols-12 dark:border-slate-800 dark:bg-[#152238]"
      >
        <div className="relative md:col-span-4">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search keywords..."
            className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
        </div>

        <div className="md:col-span-3">
          <select
            value={category}
            onChange={(e) => {
              setPage(1);
              setCategory(e.target.value);
            }}
            className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.slug}>
                {c.name} ({c.publishedCount})
              </option>
            ))}
          </select>
        </div>

        <div className="flex gap-2 md:col-span-2">
          <input
            type="number"
            min="0"
            value={minInr}
            onChange={(e) => setMinInr(e.target.value)}
            placeholder="Min ₹"
            className="h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
          <input
            type="number"
            min="0"
            value={maxInr}
            onChange={(e) => setMaxInr(e.target.value)}
            placeholder="Max ₹"
            className="h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
        </div>

        <div className="md:col-span-2">
          <select
            value={sort}
            onChange={(e) => {
              setPage(1);
              setSort(e.target.value);
            }}
            className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="trending">Trending</option>
            <option value="top_rated">Highest Rated</option>
            <option value="recent">Recently Listed</option>
            <option value="popular">Most Popular</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>
        </div>

        <div className="md:col-span-1">
          <button
            type="submit"
            className="flex h-10 w-full items-center justify-center gap-1 rounded-lg bg-[#16A34A] text-sm font-semibold text-white hover:bg-[#15803D]"
          >
            <SlidersHorizontal className="h-4 w-4" />
            Go
          </button>
        </div>
      </form>

      <div className="mt-8">
        {loading ? (
          <LoadingState label="Searching ideas..." />
        ) : error ? (
          <ErrorState message={error} onRetry={() => loadIdeas(page)} />
        ) : !result || result.items.length === 0 ? (
          <EmptyState
            title="No matching ideas found"
            description="Try widening your price range or searching a different keyword."
          />
        ) : (
          <>
            <p className="mb-4 text-xs font-medium text-slate-500 dark:text-slate-400">
              Showing {result.items.length} of {result.pagination.total} published ideas
            </p>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {result.items.map((idea) => (
                <IdeaCard key={idea.id} idea={idea} />
              ))}
            </div>

            {result.pagination.totalPages > 1 && (
              <div className="mt-10 flex items-center justify-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="rounded-lg border border-slate-300 px-3.5 py-2 text-sm disabled:opacity-40 dark:border-slate-700"
                >
                  Previous
                </button>
                <span className="px-3 text-sm font-medium">
                  Page {result.pagination.page} of {result.pagination.totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= result.pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded-lg border border-slate-300 px-3.5 py-2 text-sm disabled:opacity-40 dark:border-slate-700"
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export function CategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<Category[]>('/marketplace/categories')
      .then(setCategories)
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-extrabold text-[#142B49] dark:text-white">
        Browse All Idea Categories
      </h1>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
        Select a category to explore original ideas ready for instant acquisition.
      </p>

      {loading ? (
        <LoadingState />
      ) : (
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((cat) => (
            <Link
              key={cat.id}
              to={`/categories/${cat.slug}`}
              className="rounded-2xl border border-slate-200 bg-white p-6 transition hover:border-[#16A34A] hover:shadow-md dark:border-slate-800 dark:bg-[#152238]"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-[#142B49] dark:text-white">{cat.name}</h2>
                <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-[#16A34A] dark:bg-emerald-950/60">
                  {cat.publishedCount} ideas
                </span>
              </div>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{cat.description}</p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
