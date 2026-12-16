import { Link } from 'react-router-dom';
import { FileText, ShieldCheck, Star } from 'lucide-react';
import { formatINR } from '@syi/shared';

export interface PublicIdeaSummary {
  id: string;
  slug: string;
  title: string;
  shortIntro: string;
  coverImageUrl?: string | null;
  pricePaise: number;
  ratingAvg: number;
  ratingCount: number;
  salesCount: number;
  isExclusiveSold?: boolean;
  category: { id: string; name: string; slug: string };
  seller: {
    id: string;
    profile?: {
      fullName: string;
      username: string;
      avatarUrl?: string | null;
      sellerAvgRating?: number;
    } | null;
  };
  license?: {
    licenseType: string;
    commercialUse: boolean;
  } | null;
  _count?: { files: number; reviews: number };
}

const LICENSE_BADGE_MAP: Record<string, string> = {
  NON_EXCLUSIVE: 'Non-Exclusive',
  EXCLUSIVE: 'Exclusive Transfer',
  LIMITED: 'Limited License',
  CUSTOM: 'Custom Terms',
};

export function IdeaCard({ idea }: { idea: PublicIdeaSummary }) {
  const sellerName = idea.seller?.profile?.fullName || 'Verified Creator';
  const licenseLabel = idea.license ? LICENSE_BADGE_MAP[idea.license.licenseType] || idea.license.licenseType : 'Licensed';

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white transition duration-200 hover:-translate-y-0.5 hover:border-[#16A34A]/50 hover:shadow-lg dark:border-slate-800 dark:bg-[#152238]">
      <Link to={`/ideas/${idea.slug}`} className="relative block aspect-[16/10] overflow-hidden bg-slate-100 dark:bg-slate-900">
        {idea.coverImageUrl ? (
          <img
            src={idea.coverImageUrl}
            alt={idea.title}
            className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#142B49] to-[#1e3a5f] p-5 text-white">
            <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-emerald-300">
              {idea.category.name}
            </span>
            <p className="mt-3 line-clamp-2 text-center text-sm font-semibold text-white/90">
              {idea.title}
            </p>
          </div>
        )}
        <div className="absolute left-3 top-3 flex items-center gap-1.5">
          <span className="rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-[#142B49] shadow-sm dark:bg-slate-900/90 dark:text-slate-100">
            {idea.category.name}
          </span>
        </div>
        <div className="absolute right-3 top-3">
          <span className="rounded-full bg-[#16A34A] px-2.5 py-1 text-xs font-bold text-white shadow-sm">
            {formatINR(idea.pricePaise)}
          </span>
        </div>
      </Link>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1 font-medium text-amber-500">
            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
            {idea.ratingAvg > 0 ? idea.ratingAvg.toFixed(1) : 'New'}
            {idea.ratingCount > 0 && (
              <span className="text-slate-400">({idea.ratingCount})</span>
            )}
          </span>
          <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            <ShieldCheck className="h-3 w-3 text-[#16A34A]" />
            {licenseLabel}
          </span>
        </div>

        <Link to={`/ideas/${idea.slug}`} className="mt-2.5 block">
          <h3 className="line-clamp-2 text-base font-bold leading-snug text-[#142B49] transition group-hover:text-[#16A34A] dark:text-white">
            {idea.title}
          </h3>
        </Link>

        <p className="mt-2 line-clamp-2 flex-1 text-sm text-slate-600 dark:text-slate-300">
          {idea.shortIntro}
        </p>

        <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3.5 text-xs dark:border-slate-800">
          <Link
            to={idea.seller?.profile?.username ? `/u/${idea.seller.profile.username}` : '#'}
            className="font-medium text-slate-700 hover:text-[#16A34A] dark:text-slate-300"
          >
            by {sellerName}
          </Link>
          <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
            <FileText className="h-3.5 w-3.5" />
            {idea._count?.files ? `${idea._count.files} files` : 'Digital Brief'}
          </span>
        </div>
      </div>
    </article>
  );
}
