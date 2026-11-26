import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { registerRefreshHandler, setAuthMemoryTokens } from '@/services/apiClient';
import { authApi } from '@/services/phishguardApi';
import type { AuthUser } from '@/types/api';

interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  register: (payload: {
    full_name: string;
    email: string;
    password: string;
    confirm_password: string;
    accept_terms: boolean;
  }) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<boolean>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const refreshSession = useCallback(async (): Promise<boolean> => {
    try {
      const res = await authApi.refresh();
      setAuthMemoryTokens(res.accessToken, res.csrfToken);
      setUser(res.user);
      return true;
    } catch {
      setAuthMemoryTokens(null, null);
      setUser(null);
      return false;
    }
  }, []);

  useEffect(() => {
    registerRefreshHandler(refreshSession);
    return () => registerRefreshHandler(null);
  }, [refreshSession]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await authApi.me();
        if (active) {
          setUser(res.user);
          if (res.csrfToken) {
            setAuthMemoryTokens(null, res.csrfToken);
          }
        }
      } catch {
        // Attempt silent cookie refresh if access token expired
        try {
          const refreshed = await authApi.refresh();
          if (active) {
            setAuthMemoryTokens(refreshed.accessToken, refreshed.csrfToken);
            setUser(refreshed.user);
          }
        } catch {
          if (active) {
            setAuthMemoryTokens(null, null);
            setUser(null);
          }
        }
      } finally {
        if (active) setIsLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await authApi.login({ email, password });
    setAuthMemoryTokens(res.accessToken, res.csrfToken);
    setUser(res.user);
    return res.user;
  }, []);

  const register = useCallback(
    async (payload: {
      full_name: string;
      email: string;
      password: string;
      confirm_password: string;
      accept_terms: boolean;
    }) => {
      const res = await authApi.register(payload);
      setAuthMemoryTokens(res.accessToken, res.csrfToken);
      setUser(res.user);
      return res.user;
    },
    [],
  );

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      setAuthMemoryTokens(null, null);
      setUser(null);
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isLoading,
      login,
      register,
      logout,
      refreshSession,
    }),
    [user, isLoading, login, register, logout, refreshSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
