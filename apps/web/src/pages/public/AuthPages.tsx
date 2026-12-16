import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, ShieldAlert } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const redirectTo = searchParams.get('redirect');
  const safeRedirect = redirectTo && redirectTo.startsWith('/') ? redirectTo : '/buyer';

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await login(email, password);
      navigate(safeRedirect);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm dark:border-slate-800 dark:bg-[#152238]">
        <h1 className="text-2xl font-extrabold text-[#142B49] dark:text-white">Welcome Back</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Sign in with your single Sell Your Idea account to buy or sell ideas.
        </p>

        {error && (
          <div className="mt-4 rounded-xl bg-rose-50 p-3 text-xs font-medium text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
            {error}
          </div>
        )}

        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 h-11 w-full rounded-xl border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 h-11 w-full rounded-xl border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <div className="flex justify-end">
            <Link to="/forgot-password" className="text-xs font-semibold text-[#16A34A] hover:underline">
              Forgot password?
            </Link>
          </div>
          <button
            type="submit"
            disabled={busy}
            className="h-11 w-full rounded-xl bg-[#16A34A] text-sm font-bold text-white hover:bg-[#15803D] disabled:opacity-50"
          >
            {busy ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-slate-600 dark:text-slate-400">
          New to Sell Your Idea?{' '}
          <Link to="/register" className="font-semibold text-[#16A34A] hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    fullName: '',
    username: '',
    email: '',
    country: 'India',
    password: '',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await register(form);
      if (res.devVerifyToken) {
        navigate(`/verify-email?token=${res.devVerifyToken}`);
      } else {
        navigate('/account');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-14">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm dark:border-slate-800 dark:bg-[#152238]">
        <h1 className="text-2xl font-extrabold text-[#142B49] dark:text-white">
          Create Your Account
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          One account lets you both list original ideas and purchase ideas from others.
        </p>

        {error && (
          <div className="mt-4 rounded-xl bg-rose-50 p-3 text-xs font-medium text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
            {error}
          </div>
        )}

        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold">Full Name</label>
            <input
              type="text"
              required
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              className="mt-1 h-11 w-full rounded-xl border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold">Username</label>
            <input
              type="text"
              required
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
              placeholder="letters, numbers, underscore"
              className="mt-1 h-11 w-full rounded-xl border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold">Email Address</label>
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="mt-1 h-11 w-full rounded-xl border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold">Country</label>
            <input
              type="text"
              required
              value={form.country}
              onChange={(e) => setForm({ ...form, country: e.target.value })}
              className="mt-1 h-11 w-full rounded-xl border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold">Password</label>
            <input
              type="password"
              required
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              placeholder="Min 8 chars, upper, lower, number"
              className="mt-1 h-11 w-full rounded-xl border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="h-11 w-full rounded-xl bg-[#16A34A] text-sm font-bold text-white hover:bg-[#15803D] disabled:opacity-50"
          >
            {busy ? 'Creating Account...' : 'Register'}
          </button>
        </form>
      </div>
    </div>
  );
}

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const { refreshUser } = useAuth();
  const token = params.get('token') || '';
  const [status, setStatus] = useState<'idle' | 'verified' | 'error'>('idle');
  const [message, setMessage] = useState('');

  const verify = async () => {
    try {
      await apiRequest('/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ token }),
      });
      await refreshUser();
      setStatus('verified');
      setMessage('Your email has been verified! You can now buy and sell ideas.');
    } catch (err) {
      setStatus('error');
      setMessage(err instanceof Error ? err.message : 'Verification failed.');
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16 text-center">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 dark:border-slate-800 dark:bg-[#152238]">
        {status === 'verified' ? (
          <CheckCircle2 className="mx-auto h-12 w-12 text-[#16A34A]" />
        ) : (
          <ShieldAlert className="mx-auto h-12 w-12 text-amber-500" />
        )}
        <h1 className="mt-4 text-xl font-extrabold text-[#142B49] dark:text-white">
          Email Verification
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          {message || 'Click below to confirm your email verification token.'}
        </p>
        {token && status !== 'verified' && (
          <button
            type="button"
            onClick={verify}
            className="mt-6 rounded-xl bg-[#16A34A] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#15803D]"
          >
            Verify My Email
          </button>
        )}
        {status === 'verified' && (
          <Link
            to="/explore"
            className="mt-6 inline-block rounded-xl bg-[#16A34A] px-6 py-2.5 text-sm font-bold text-white"
          >
            Explore Marketplace
          </Link>
        )}
      </div>
    </div>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [devToken, setDevToken] = useState<string | undefined>();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiRequest<{ devResetToken?: string }>('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
    setDevToken(res.devResetToken);
    setSent(true);
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 dark:border-slate-800 dark:bg-[#152238]">
        <h1 className="text-2xl font-extrabold text-[#142B49] dark:text-white">Forgot Password</h1>
        {sent ? (
          <div className="mt-4 space-y-3 text-sm text-slate-600 dark:text-slate-300">
            <p>If an account exists for that email, a reset link has been sent.</p>
            {devToken && (
              <Link
                to={`/reset-password?token=${devToken}`}
                className="inline-block font-semibold text-[#16A34A] underline"
              >
                Open Dev Reset Link
              </Link>
            )}
          </div>
        ) : (
          <form onSubmit={submit} className="mt-5 space-y-4">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter your registered email"
              className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
            <button
              type="submit"
              className="h-11 w-full rounded-xl bg-[#16A34A] text-sm font-bold text-white"
            >
              Send Reset Link
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token: params.get('token') || '', newPassword }),
      });
      navigate('/login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reset failed');
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 dark:border-slate-800 dark:bg-[#152238]">
        <h1 className="text-2xl font-extrabold text-[#142B49] dark:text-white">Reset Password</h1>
        {error && <p className="mt-3 text-xs text-rose-600">{error}</p>}
        <form onSubmit={submit} className="mt-5 space-y-4">
          <input
            type="password"
            required
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="New strong password"
            className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
          <button
            type="submit"
            className="h-11 w-full rounded-xl bg-[#16A34A] text-sm font-bold text-white"
          >
            Update Password
          </button>
        </form>
      </div>
    </div>
  );
}
