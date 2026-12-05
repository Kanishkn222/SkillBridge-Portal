import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import type { AuthUser, CatalogData, UserRole } from '../types';

interface SignupInput {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  college?: string;
  branch?: string;
  year?: number;
  companyName?: string;
  industry?: string;
  location?: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  catalog: CatalogData;
  loading: boolean;
  refreshCatalog: () => Promise<void>;
  apiFetch: <T>(url: string, init?: RequestInit) => Promise<T>;
  loginWithEmail: (email: string, password: string) => Promise<AuthUser>;
  signupWithEmail: (input: SignupInput) => Promise<AuthUser>;
  loginWithGoogle: (role: UserRole) => Promise<AuthUser>;
  switchRole: (role: UserRole) => Promise<AuthUser>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [catalog, setCatalog] = useState<CatalogData>({ skills: [], roles: [] });
  const [loading, setLoading] = useState<boolean>(true);

  const refreshCatalog = useCallback(async () => {
    const res = await fetch('/api/catalog');
    if (!res.ok) {
      throw new Error('Failed to load catalog');
    }
    const data: CatalogData = await res.json();
    setCatalog(data);
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/catalog')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('Failed to load catalog'))))
      .then((data: CatalogData) => {
        if (active) setCatalog(data);
      })
      .catch((err) => {
        console.error('Catalog load error:', err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const apiFetch = useCallback(
    async <T,>(url: string, init: RequestInit = {}): Promise<T> => {
      const headers = new Headers(init.headers);
      if (!headers.has('Content-Type') && init.body) {
        headers.set('Content-Type', 'application/json');
      }
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }

      const response = await fetch(url, { ...init, headers });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || `Request failed with status ${response.status}`);
      }
      return data as T;
    },
    [token]
  );

  const loginWithEmail = useCallback(async (email: string, password: string): Promise<AuthUser> => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Sign in failed');
    }
    setToken(data.token);
    setUser(data.user);
    return data.user as AuthUser;
  }, []);

  const signupWithEmail = useCallback(async (input: SignupInput): Promise<AuthUser> => {
    const res = await fetch('/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Registration failed');
    }
    setToken(data.token);
    setUser(data.user);
    return data.user as AuthUser;
  }, []);

  const loginWithGoogle = useCallback(async (role: UserRole): Promise<AuthUser> => {
    const credential = await signInWithPopup(auth, googleAuthProvider);
    const idToken = await credential.user.getIdToken();
    const res = await fetch('/api/auth/firebase-sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        role,
        name: credential.user.displayName ?? undefined,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Google sign-in synchronization failed');
    }
    setToken(idToken);
    setUser(data.user);
    return data.user as AuthUser;
  }, []);

  const switchRole = useCallback(
    async (role: UserRole): Promise<AuthUser> => {
      if (!token) {
        throw new Error('Please sign in to switch roles.');
      }
      const res = await fetch('/api/auth/switch-role', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ role }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to switch role');
      }
      setToken(data.token);
      setUser(data.user);
      return data.user as AuthUser;
    },
    [token]
  );

  const logout = useCallback(async () => {
    try {
      await signOut(auth);
    } catch {
      // Ignore if not signed in via Firebase popup
    }
    setToken(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        catalog,
        loading,
        refreshCatalog,
        apiFetch,
        loginWithEmail,
        signupWithEmail,
        loginWithGoogle,
        switchRole,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
