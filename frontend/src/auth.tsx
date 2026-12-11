import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { api, getToken, storeToken } from './api';
import type { AuthUser } from './types';

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  loading: boolean;
  setSession: (token: string, user: AuthUser) => void;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => getToken());
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const logout = useCallback(() => {
    storeToken(null);
    setToken(null);
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    const result = await api<AuthUser>('/auth/me');
    setUser(result);
  }, []);

  useEffect(() => {
    let active = true;
    if (!token) {
      setUser(null);
      setLoading(false);
      return () => {
        active = false;
      };
    }

    setLoading(true);
    api<AuthUser>('/auth/me')
      .then((result) => {
        if (active) setUser(result);
      })
      .catch((error: unknown) => {
        if (!active) return;
        const status = (error as { status?: number }).status;
        if (status === 401 || status === 403) {
          storeToken(null);
          setToken(null);
          setUser(null);
        } else {
          console.error('Không thể khôi phục phiên đăng nhập:', error);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token]);

  const setSession = useCallback((newToken: string, newUser: AuthUser) => {
    storeToken(newToken);
    setToken(newToken);
    setUser(newUser);
  }, []);

  const value = useMemo(
    () => ({ user, token, loading, setSession, logout, refreshUser }),
    [user, token, loading, setSession, logout, refreshUser],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth phải được dùng bên trong AuthProvider');
  return value;
}
