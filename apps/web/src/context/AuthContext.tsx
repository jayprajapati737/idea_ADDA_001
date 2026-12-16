import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, getAccessToken, setAccessToken } from '../lib/api';

export interface AuthUser {
  id: string;
  email: string;
  emailVerified: boolean;
  canSell: boolean;
  roles: string[];
  permissions?: string[];
  isAdminSession?: boolean;
  profile: {
    id: string;
    fullName: string;
    username: string;
    avatarUrl?: string | null;
    bio?: string | null;
    country: string;
    sellerAvgRating: number;
    sellerReviewCount: number;
  } | null;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  refreshUser: () => Promise<void>;
  login: (email: string, password: string) => Promise<AuthUser>;
  adminLogin: (email: string, password: string) => Promise<AuthUser>;
  register: (payload: {
    email: string;
    password: string;
    fullName: string;
    username: string;
    country: string;
  }) => Promise<{ user: AuthUser; devVerifyToken?: string }>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    if (!getAccessToken()) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const me = await apiRequest<AuthUser>('/auth/me');
      setUser(me);
    } catch {
      setAccessToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const login = async (email: string, password: string) => {
    const res = await apiRequest<{ accessToken: string; user: AuthUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
      skipAuthRefresh: true,
    });
    setAccessToken(res.accessToken);
    setUser(res.user);
    return res.user;
  };

  const adminLogin = async (email: string, password: string) => {
    const res = await apiRequest<{ accessToken: string; user: AuthUser }>('/auth/admin-login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
      skipAuthRefresh: true,
    });
    setAccessToken(res.accessToken);
    setUser(res.user);
    return res.user;
  };

  const register = async (payload: {
    email: string;
    password: string;
    fullName: string;
    username: string;
    country: string;
  }) => {
    const res = await apiRequest<{
      accessToken: string;
      user: AuthUser;
      devVerifyToken?: string;
    }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
      skipAuthRefresh: true,
    });
    setAccessToken(res.accessToken);
    setUser(res.user);
    return { user: res.user, devVerifyToken: res.devVerifyToken };
  };

  const logout = async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST', skipAuthRefresh: true });
    } catch {
      // ignore
    }
    setAccessToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, refreshUser, login, adminLogin, register, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
