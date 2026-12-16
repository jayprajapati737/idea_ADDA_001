import { useEffect, useState } from 'react';
import { Bell, Check, KeyRound, ShieldCheck, User } from 'lucide-react';
import { io } from 'socket.io-client';
import { LoadingState } from '../../components/States';
import { useAuth } from '../../context/AuthContext';
import { ThemeMode, useTheme } from '../../context/ThemeContext';
import { apiRequest, getAccessToken } from '../../lib/api';

export function AccountPage() {
  const { user, refreshUser } = useAuth();
  const { mode, setMode } = useTheme();
  const [profileForm, setProfileForm] = useState({
    fullName: user?.profile?.fullName || '',
    bio: user?.profile?.bio || '',
    country: user?.profile?.country || 'India',
    avatarUrl: user?.profile?.avatarUrl || '',
  });
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '' });
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (user?.profile) {
      setProfileForm({
        fullName: user.profile.fullName,
        bio: user.profile.bio || '',
        country: user.profile.country,
        avatarUrl: user.profile.avatarUrl || '',
      });
    }
  }, [user]);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    setError('');
    try {
      await apiRequest('/users/me/profile', {
        method: 'PATCH',
        body: JSON.stringify(profileForm),
      });
      await refreshUser();
      setMsg('Profile updated successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed');
    }
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    setError('');
    try {
      await apiRequest('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify(pwForm),
      });
      setPwForm({ currentPassword: '', newPassword: '' });
      setMsg('Password updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password change failed');
    }
  };

  const resendVerification = async () => {
    const res = await apiRequest<{ devVerifyToken?: string }>('/auth/resend-verification', {
      method: 'POST',
    });
    setMsg(
      res.devVerifyToken
        ? `Verification email queued. Dev token: ${res.devVerifyToken}`
        : 'Verification email sent.'
    );
  };

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-10 sm:px-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#142B49] dark:text-white">
          Account, Profile & Security
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Manage your public creator identity, theme preference, and security settings.
        </p>
      </div>

      {msg && (
        <div className="rounded-xl bg-emerald-50 p-3 text-sm font-medium text-[#16A34A] dark:bg-emerald-950/40">
          {msg}
        </div>
      )}
      {error && (
        <div className="rounded-xl bg-rose-50 p-3 text-sm font-medium text-rose-600 dark:bg-rose-950/40">
          {error}
        </div>
      )}

      {!user?.emailVerified && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm dark:border-amber-800 dark:bg-amber-950/30">
          <span>Your email address is not verified yet. Verify to list or purchase ideas.</span>
          <button
            type="button"
            onClick={resendVerification}
            className="rounded-lg bg-amber-600 px-3.5 py-1.5 text-xs font-bold text-white"
          >
            Resend Verification
          </button>
        </div>
      )}

      <form
        onSubmit={saveProfile}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#152238]"
      >
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <User className="h-5 w-5 text-[#16A34A]" /> Profile Details
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold">Full Name</label>
            <input
              type="text"
              required
              value={profileForm.fullName}
              onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })}
              className="mt-1 h-10 w-full rounded-xl border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold">Country</label>
            <input
              type="text"
              required
              value={profileForm.country}
              onChange={(e) => setProfileForm({ ...profileForm, country: e.target.value })}
              className="mt-1 h-10 w-full rounded-xl border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold">Short Bio</label>
          <textarea
            rows={3}
            value={profileForm.bio}
            onChange={(e) => setProfileForm({ ...profileForm, bio: e.target.value })}
            placeholder="Share your creative focus areas..."
            className="mt-1 w-full rounded-xl border border-slate-300 p-3 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
        </div>
        <button type="submit" className="rounded-xl bg-[#16A34A] px-5 py-2 text-sm font-bold text-white">
          Save Profile
        </button>
      </form>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#152238]">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <ShieldCheck className="h-5 w-5 text-[#16A34A]" /> Theme Preference
        </h2>
        <div className="mt-3 flex flex-wrap gap-3">
          {(['system', 'light', 'dark'] as ThemeMode[]).map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => setMode(opt)}
              className={`rounded-xl border px-4 py-2 text-sm font-semibold capitalize ${
                mode === opt
                  ? 'border-[#16A34A] bg-[#16A34A] text-white'
                  : 'border-slate-300 dark:border-slate-700'
              }`}
            >
              {opt}
            </button>
          ))}
        </div>
      </div>

      <form
        onSubmit={changePassword}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#152238]"
      >
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <KeyRound className="h-5 w-5 text-[#16A34A]" /> Change Password
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <input
            type="password"
            required
            placeholder="Current password"
            value={pwForm.currentPassword}
            onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
            className="h-10 rounded-xl border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
          <input
            type="password"
            required
            placeholder="New strong password"
            value={pwForm.newPassword}
            onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
            className="h-10 rounded-xl border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
        </div>
        <button type="submit" className="rounded-xl bg-[#142B49] px-5 py-2 text-sm font-bold text-white">
          Update Password
        </button>
      </form>
    </div>
  );
}

export function NotificationsPage() {
  const [items, setItems] = useState<Array<{
    id: string;
    title: string;
    message: string;
    readAt?: string | null;
    createdAt: string;
  }>>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    const res = await apiRequest<{ items: typeof items }>('/community/notifications');
    setItems(res.items);
    setLoading(false);
  };

  useEffect(() => {
    void load();
    const token = getAccessToken();
    const socketUrl = import.meta.env.VITE_SOCKET_URL;
    if (!token || !socketUrl) return;
    const socket = io(socketUrl, { auth: { token } });
    socket.on('notification:new', (notif) => {
      setItems((prev) => [notif, ...prev]);
    });
    return () => {
      socket.disconnect();
    };
  }, []);

  const markAllRead = async () => {
    await apiRequest('/community/notifications/read-all', { method: 'POST' });
    await load();
  };

  if (loading) return <LoadingState />;

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-10 sm:px-6">
      <div className="flex items-center justify-between">
        <h1 className="flex items-center gap-2 text-2xl font-extrabold text-[#142B49] dark:text-white">
          <Bell className="h-6 w-6 text-[#16A34A]" /> Notifications
        </h1>
        <button
          type="button"
          onClick={markAllRead}
          className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold dark:border-slate-700"
        >
          <Check className="h-3.5 w-3.5" /> Mark all read
        </button>
      </div>

      {items.length === 0 ? (
        <p className="text-sm text-slate-500">No notifications yet.</p>
      ) : (
        <div className="space-y-3">
          {items.map((n) => (
            <div
              key={n.id}
              className={`rounded-2xl border p-4 ${
                n.readAt
                  ? 'border-slate-200 bg-white dark:border-slate-800 dark:bg-[#152238]'
                  : 'border-emerald-300 bg-emerald-50/40 dark:border-emerald-900 dark:bg-emerald-950/20'
              }`}
            >
              <div className="flex justify-between text-xs text-slate-500">
                <span className="font-bold text-[#142B49] dark:text-white">{n.title}</span>
                <span>{new Date(n.createdAt).toLocaleString('en-IN')}</span>
              </div>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{n.message}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
