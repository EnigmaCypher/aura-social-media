import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  // undefined = still checking, null = signed out
  const [user, setUser] = useState(undefined);
  const [demoAvailable, setDemoAvailable] = useState(false);

  useEffect(() => {
    let alive = true;
    api.get('/auth/me')
      .then((d) => {
        if (!alive) return;
        setDemoAvailable(!!d.demo);
        setUser(d.user);
      })
      .catch(() => alive && setUser(null));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const onUnauthorized = () => setUser(null);
    window.addEventListener('aura:unauthorized', onUnauthorized);
    return () => window.removeEventListener('aura:unauthorized', onUnauthorized);
  }, []);

  const login = useCallback(async (loginId, password) => {
    const d = await api.post('/auth/login', { login: loginId, password });
    setUser(d.user);
    return d.user;
  }, []);

  const register = useCallback(async (fields) => {
    const d = await api.post('/auth/register', fields);
    setUser(d.user);
    return d.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      setUser(null);
    }
  }, []);

  const value = useMemo(
    () => ({ user, setUser, login, register, logout, demoAvailable }),
    [user, login, register, logout, demoAvailable],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
