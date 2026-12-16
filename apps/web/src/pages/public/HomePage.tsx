import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Crown,
  Lock,
  Search,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  Zap,
} from 'lucide-react';
import { formatINR } from '@syi/shared';
import { IdeaCard, PublicIdeaSummary } from '../../components/IdeaCard';
import { EmptyState, LoadingState, ErrorState } from '../../components/States';
import { apiRequest } from '../../lib/api';

interface CategoryItem {
  id: string;
  name: string;
  slug: string;
  description: string;
  iconName: string;
  publishedCount: number;
}

interface HomepagePayload {
  announcementBanner: string | null;
  premiumUnlockPricePaise: number;
  categories: CategoryItem[];
  trending: PublicIdeaSummary[];
  recent: PublicIdeaSummary[];
  topRated: PublicIdeaSummary[];
}

export function HomePage() {
  const [data, setData] = useState<HomepagePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const navigate = useNavigate();

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<HomepagePayload>('/marketplace/homepage');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load marketplace.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const onSearch = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(`/explore${searchQuery.trim() ? `?q=${encodeURIComponent(searchQuery.trim())}` : ''}`);
  };

  return (
    <div>
      {data?.announcementBanner && (
        <div className="bg-[#142B49] px-4 py-2 text-center text-xs font-medium text-white">
          {data.announcementBanner}
        </div>
      )}

      {/* Hero Section */}
      <section className="border-b border-slate-200 bg-[#F8FAFC] py-16 sm:py-24 dark:border-slate-800 dark:bg-[#0e1729]">
        <div className="mx-auto max-w-5xl px-4 text-center sm:px-6 lg:px-8">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1 text-xs font-semibold text-[#16A34A] dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-400">
            <Sparkles className="h-3.5 w-3.5" />
            Original Ideas Marketplace • Instant Automatic Delivery
          </span>

          <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-[#142B49] sm:text-5xl lg:text-6xl dark:text-white">
            Have an Idea? There&apos;s a Market for It.
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-lg text-slate-600 dark:text-slate-300">
            Discover creative ideas, explore new possibilities and turn your imagination into opportunity.
          </p>

          <form onSubmit={onSearch} className="mx-auto mt-8 flex max-w-2xl flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search house designs, startup concepts, product ideas, agriculture..."
                className="h-12 w-full rounded-xl border border-slate-300 bg-white pl-11 pr-4 text-sm text-[#142B49] shadow-sm outline-none focus:border-[#16A34A] focus:ring-2 focus:ring-[#16A34A]/20 dark:border-slate-700 dark:bg-[#152238] dark:text-white"
              />
            </div>
            <button
              type="submit"
              className="h-12 rounded-xl bg-[#142B49] px-6 text-sm font-semibold text-white transition hover:bg-[#1e3a5f] dark:bg-slate-700 dark:hover:bg-slate-600"
            >
              Search
            </button>
          </form>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-4">
            <Link
              to="/explore"
              className="inline-flex items-center gap-2 rounded-xl bg-[#16A34A] px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#15803D]"
            >
              Explore Ideas
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/seller/create"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-[#142B49] transition hover:bg-slate-50 dark:border-slate-700 dark:bg-[#152238] dark:text-white dark:hover:bg-slate-800"
            >
              Sell an Idea
            </Link>
          </div>
        </div>
      </section>

      {loading ? (
        <LoadingState label="Loading marketplace ideas..." />
      ) : error || !data ? (
        <div className="mx-auto max-w-3xl px-4 py-12">
          <ErrorState message={error || 'Unable to load marketplace.'} onRetry={load} />
        </div>
      ) : (
        <>
          {/* 1. Trending Ideas */}
          <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
            <div className="mb-7 flex items-end justify-between">
              <div>
                <h2 className="text-2xl font-extrabold text-[#142B49] dark:text-white">
                  Trending Ideas
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  Original concepts buyers are unlocking and acquiring right now.
                </p>
              </div>
              <Link to="/explore?sort=trending" className="text-sm font-semibold text-[#16A34A] hover:underline">
                View all
              </Link>
            </div>
            {data.trending.length === 0 ? (
              <EmptyState
                title="No ideas published yet"
                description="The marketplace is live for real creators. Be the first to package and publish an original idea."
                action={
                  <Link
                    to="/seller/create"
                    className="inline-block rounded-xl bg-[#16A34A] px-5 py-2.5 text-sm font-bold text-white"
                  >
                    Sell an Idea
                  </Link>
                }
              />
            ) : (
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {data.trending.map((idea) => (
                  <IdeaCard key={idea.id} idea={idea} />
                ))}
              </div>
            )}
          </section>

          {/* 2. Explore Categories */}
          <section className="border-y border-slate-200 bg-[#F8FAFC] py-14 dark:border-slate-800 dark:bg-[#0e1729]">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
              <div className="mb-7 flex items-end justify-between">
                <div>
                  <h2 className="text-2xl font-extrabold text-[#142B49] dark:text-white">
                    Explore Categories
                  </h2>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                    From home architecture and agriculture to startup playbooks and product inventions.
                  </p>
                </div>
                <Link to="/categories" className="text-sm font-semibold text-[#16A34A] hover:underline">
                  All categories
                </Link>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                {data.categories.map((cat) => (
                  <Link
                    key={cat.id}
                    to={`/categories/${cat.slug}`}
                    className="rounded-xl border border-slate-200 bg-white p-4 transition hover:border-[#16A34A] hover:shadow-sm dark:border-slate-800 dark:bg-[#152238]"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="font-bold text-[#142B49] dark:text-white">{cat.name}</h3>
                      <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-[#16A34A] dark:bg-emerald-950/60 dark:text-emerald-400">
                        {cat.publishedCount}
                      </span>
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">
                      {cat.description}
                    </p>
                  </Link>
                ))}
              </div>
            </div>
          </section>

          {/* 3. Recently Listed Ideas */}
          <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
            <div className="mb-7 flex items-end justify-between">
              <div>
                <h2 className="text-2xl font-extrabold text-[#142B49] dark:text-white">
                  Recently Listed Ideas
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  Freshly moderated concepts added by verified creators.
                </p>
              </div>
              <Link to="/explore?sort=recent" className="text-sm font-semibold text-[#16A34A] hover:underline">
                View recent
              </Link>
            </div>
            {data.recent.length === 0 ? (
              <EmptyState
                title="No recent listings yet"
                description="Newly approved ideas from verified creators will appear here automatically."
              />
            ) : (
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {data.recent.map((idea) => (
                  <IdeaCard key={idea.id} idea={idea} />
                ))}
              </div>
            )}
          </section>

          {/* 4. Top-Rated Ideas */}
          <section className="border-t border-slate-200 bg-[#F8FAFC] py-14 dark:border-slate-800 dark:bg-[#0e1729]">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
              <div className="mb-7 flex items-end justify-between">
                <div>
                  <h2 className="text-2xl font-extrabold text-[#142B49] dark:text-white">
                    Top-Rated Ideas
                  </h2>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                    Backed by genuine verified-purchase buyer reviews.
                  </p>
                </div>
                <Link to="/explore?sort=top_rated" className="text-sm font-semibold text-[#16A34A] hover:underline">
                  View top-rated
                </Link>
              </div>
              {data.topRated.length === 0 ? (
                <EmptyState
                  title="No rated ideas yet"
                  description="Verified buyer reviews will highlight the highest-rated ideas here."
                />
              ) : (
                <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {data.topRated.map((idea) => (
                    <IdeaCard key={idea.id} idea={idea} />
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* 5. How It Works */}
          <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
            <div className="text-center">
              <h2 className="text-2xl font-extrabold text-[#142B49] sm:text-3xl dark:text-white">
                How Sell Your Idea Works
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                No proposals, no bidding, no service contracts—pure digital idea ownership and instant delivery.
              </p>
            </div>

            <div className="mt-10 grid gap-6 md:grid-cols-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#152238]">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-[#16A34A] dark:bg-emerald-950/60">
                  <UploadCloud className="h-6 w-6" />
                </span>
                <h3 className="mt-4 text-lg font-bold text-[#142B49] dark:text-white">
                  1. Package & Protect Your Idea
                </h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                  Write a clear public overview, upload private supporting files once, choose licensing rights, and set your price in INR.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#152238]">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-[#16A34A] dark:bg-emerald-950/60">
                  <Lock className="h-6 w-6" />
                </span>
                <h3 className="mt-4 text-lg font-bold text-[#142B49] dark:text-white">
                  2. Protected Preview & Verified Checkout
                </h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                  Visitors see only your safe public summary until payment is verified on the server via UPI, cards, or net banking.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#152238]">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-[#16A34A] dark:bg-emerald-950/60">
                  <Zap className="h-6 w-6" />
                </span>
                <h3 className="mt-4 text-lg font-bold text-[#142B49] dark:text-white">
                  3. Automatic Instant Delivery
                </h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                  Buyers receive immediate access and short-lived signed downloads, while 95% of the sale is credited to your seller wallet.
                </p>
              </div>
            </div>
          </section>

          {/* 6. Why Sell Your Idea */}
          <section className="border-y border-slate-200 bg-[#F8FAFC] py-14 dark:border-slate-800 dark:bg-[#0e1729]">
            <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
              <div>
                <h2 className="text-2xl font-extrabold text-[#142B49] sm:text-3xl dark:text-white">
                  Why Creators Choose Sell Your Idea
                </h2>
                <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
                  Built specifically for thinkers, architects, inventors, and strategists who want to monetize original concepts without delivering custom consulting hours.
                </p>
                <ul className="mt-6 space-y-3 text-sm">
                  {[
                    'Keep 95% of every idea sale — flat 5% platform commission deducted from seller proceeds.',
                    'Flexible ownership rights: Non-Exclusive, Exclusive Transfer, Limited, or Custom terms.',
                    'Automatic delivery means you upload materials once and earn around the clock.',
                    'Exclusive listings lock automatically after purchase to prevent conflicting double-sales.',
                  ].map((point) => (
                    <li key={point} className="flex items-start gap-2.5">
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#16A34A]" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-[#152238]">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#16A34A]">
                  <ShieldCheck className="h-4 w-4" />
                  Transparent Seller Earnings Example
                </div>
                <div className="mt-5 space-y-3 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-600 dark:text-slate-400">Your Idea Price</span>
                    <span className="font-bold text-[#142B49] dark:text-white">₹1,499.00</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600 dark:text-slate-400">Platform Commission (5%)</span>
                    <span className="font-medium text-slate-700 dark:text-slate-300">- ₹74.95</span>
                  </div>
                  <hr className="border-slate-200 dark:border-slate-700" />
                  <div className="flex justify-between text-base">
                    <span className="font-bold text-[#142B49] dark:text-white">Your Net Earnings (95%)</span>
                    <span className="font-extrabold text-[#16A34A]">₹1,424.05</span>
                  </div>
                </div>
                <Link
                  to="/seller/create"
                  className="mt-6 block w-full rounded-xl bg-[#16A34A] py-3 text-center text-sm font-semibold text-white hover:bg-[#15803D]"
                >
                  Start Listing Your Idea
                </Link>
              </div>
            </div>
          </section>

          {/* 7. Premium Discovery */}
          <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
            <div className="rounded-3xl bg-[#142B49] p-8 text-white sm:p-12">
              <div className="flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
                <div className="max-w-2xl">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-emerald-300">
                    <Crown className="h-3.5 w-3.5" />
                    Premium Discovery
                  </span>
                  <h2 className="mt-4 text-2xl font-extrabold sm:text-3xl">
                    Unlock 10 Top-Rated Matching Ideas for {formatINR(data.premiumUnlockPricePaise)}
                  </h2>
                  <p className="mt-2.5 text-sm text-slate-300">
                    Shortlist the highest-rated matching concepts for your search criteria in one click. Refreshing your active unlock never charges twice. (Idea ownership is purchased separately.)
                  </p>
                </div>
                <Link
                  to="/buyer/premium-discovery"
                  className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-[#16A34A] px-6 py-3.5 text-sm font-bold text-white shadow-lg transition hover:bg-[#15803D]"
                >
                  Try Premium Discovery ({formatINR(data.premiumUnlockPricePaise)})
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
