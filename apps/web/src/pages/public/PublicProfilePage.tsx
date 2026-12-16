import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Calendar, MapPin, Star } from 'lucide-react';
import { IdeaCard, PublicIdeaSummary } from '../../components/IdeaCard';
import { ErrorState, LoadingState } from '../../components/States';
import { apiRequest } from '../../lib/api';

interface PublicProfile {
  username: string;
  fullName: string;
  avatarUrl?: string | null;
  bio?: string | null;
  country: string;
  isVerifiedSeller?: boolean;
  memberSince: string;
  sellerAvgRating: number;
  sellerReviewCount: number;
  publishedIdeas: PublicIdeaSummary[];
}

export function PublicProfilePage() {
  const { username } = useParams();
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    apiRequest<PublicProfile>(`/users/public/${username}`)
      .then(setProfile)
      .catch((e) => setError(e instanceof Error ? e.message : 'Profile not found'))
      .finally(() => setLoading(false));
  }, [username]);

  if (loading) return <LoadingState />;
  if (error || !profile) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <ErrorState message={error || 'Profile not found'} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 dark:border-slate-800 dark:bg-[#152238]">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="flex flex-wrap items-center gap-2 text-2xl font-extrabold text-[#142B49] dark:text-white">
              {profile.fullName}
              {profile.isVerifiedSeller && (
                <span className="rounded-full bg-emerald-50 px-3 py-0.5 text-xs font-bold text-[#16A34A] dark:bg-emerald-950/60">
                  Verified Seller (25+ Sales)
                </span>
              )}
            </h1>
            <p className="text-sm text-slate-500">@{profile.username}</p>
            {profile.bio && (
              <p className="mt-3 max-w-2xl text-sm text-slate-600 dark:text-slate-300">
                {profile.bio}
              </p>
            )}
            <div className="mt-4 flex flex-wrap gap-4 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" /> {profile.country}
              </span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" /> Joined{' '}
                {new Date(profile.memberSince).toLocaleDateString('en-IN')}
              </span>
              {profile.sellerReviewCount > 0 && (
                <span className="inline-flex items-center gap-1 font-semibold text-amber-500">
                  <Star className="h-3.5 w-3.5 fill-amber-400" />
                  {profile.sellerAvgRating.toFixed(1)} ({profile.sellerReviewCount} reviews)
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      <h2 className="mt-10 text-xl font-bold text-[#142B49] dark:text-white">
        Published Ideas ({profile.publishedIdeas.length})
      </h2>
      <div className="mt-5 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {profile.publishedIdeas.map((idea) => (
          <IdeaCard key={idea.id} idea={idea} />
        ))}
      </div>
    </div>
  );
}
