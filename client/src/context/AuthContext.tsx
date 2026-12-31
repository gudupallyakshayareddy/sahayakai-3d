import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  api,
  apiPublic,
  getToken,
  setToken,
  type AppConfig,
  type Language,
  type User,
} from '../lib/api';
import { initSpeech } from '../lib/voice';
import { useToast } from './ToastContext';

interface UserPatch {
  name?: string;
  preferredLanguage?: Language;
  voiceReplies?: boolean;
  whisperLanguage?: 'auto' | Language;
}

interface AuthApi {
  user: User | null;
  config: AppConfig | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (name: string, email: string, password: string) => Promise<User>;
  googleDemo: () => Promise<User>;
  googleCredential: (credential: string) => Promise<User>;
  guest: () => Promise<User>;
  logout: () => void;
  updateUser: (patch: UserPatch) => Promise<User>;
}

const AuthContext = createContext<AuthApi | null>(null);

export function useAuth(): AuthApi {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

interface AuthPayload {
  token: string;
  user: User;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    initSpeech();
    let alive = true;
    (async () => {
      try {
        const cfg = await apiPublic<AppConfig>('/config');
        if (alive) setConfig(cfg);
      } catch {
        if (alive) setConfig(null);
      }
      if (getToken()) {
        try {
          const me = await api<{ user: User }>('/auth/me');
          if (alive) setUser(me.user);
        } catch {
          setToken(null);
          if (alive) setUser(null);
        }
      }
      if (alive) setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const onExpired = () => {
      setToken(null);
      setUser(null);
      toast('Your session expired. Please sign in again.', 'info');
    };
    window.addEventListener('sahayak:auth-expired', onExpired);
    return () => window.removeEventListener('sahayak:auth-expired', onExpired);
  }, [toast]);

  const accept = useCallback((payload: AuthPayload) => {
    setToken(payload.token);
    setUser(payload.user);
    return payload.user;
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const payload = await apiPublic<AuthPayload>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      return accept(payload);
    },
    [accept]
  );

  const register = useCallback(
    async (name: string, email: string, password: string) => {
      const payload = await apiPublic<AuthPayload>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ name, email, password }),
      });
      return accept(payload);
    },
    [accept]
  );

  const googleDemo = useCallback(async () => {
    const payload = await apiPublic<AuthPayload>('/auth/google/demo', { method: 'POST', body: '{}' });
    return accept(payload);
  }, [accept]);

  const googleCredential = useCallback(
    async (credential: string) => {
      const payload = await apiPublic<AuthPayload>('/auth/google', {
        method: 'POST',
        body: JSON.stringify({ credential }),
      });
      return accept(payload);
    },
    [accept]
  );

  const guest = useCallback(async () => {
    const payload = await apiPublic<AuthPayload>('/auth/guest', { method: 'POST', body: '{}' });
    return accept(payload);
  }, [accept]);

  const updateUser = useCallback(async (patch: UserPatch) => {
    const res = await api<{ user: User }>('/me', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    setUser(res.user);
    return res.user;
  }, []);

  const value = useMemo<AuthApi>(
    () => ({ user, config, loading, login, register, googleDemo, googleCredential, guest, logout, updateUser }),
    [user, config, loading, login, register, googleDemo, googleCredential, guest, logout, updateUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
