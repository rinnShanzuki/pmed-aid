import { createContext, useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import LogoutConfirmModal from '../components/common/LogoutConfirmModal';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true); // true while checking session
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const navigate = useNavigate();

  const fetchCurrentUser = useCallback(async () => {
    try {
      const { data } = await api.get('/auth/me');
      setUser(data.data.user);
    } catch {
      sessionStorage.removeItem('token');
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  // On mount: ping /auth/me — if cookie valid, restore session
  useEffect(() => {
    fetchCurrentUser();

    // Listen for 401 events from api interceptor
    const handler = () => {
      sessionStorage.removeItem('token');
      setUser(null);
    };
    window.addEventListener('auth:unauthorized', handler);
    return () => window.removeEventListener('auth:unauthorized', handler);
  }, [fetchCurrentUser]);

  const login = useCallback(async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password });
    if (data.data.token) {
      sessionStorage.setItem('token', data.data.token);
    }
    setUser(data.data.user);
    setLoading(false);
    return data.data.user;
  }, []);

  const googleAuth = useCallback(async (googleData) => {
    const { data } = await api.post('/auth/google', googleData);
    if (data.data.token) {
      sessionStorage.setItem('token', data.data.token);
    }
    setUser(data.data.user);
    setLoading(false);
    return data.data.user;
  }, []);

  const qrBind = useCallback(async (payload) => {
    const { data } = await api.post('/auth/qr-bind', payload);
    if (data.data.token) {
      sessionStorage.setItem('token', data.data.token);
    }
    setUser(data.data.user);
    return data.data;
  }, []);

  const logout = useCallback(async () => {
    try { await api.post('/auth/logout'); } catch { /* ignore */ }
    sessionStorage.removeItem('token');
    setUser(null);
  }, []);

  const requestLogout = useCallback(() => {
    setIsLogoutModalOpen(true);
  }, []);

  const cancelLogout = useCallback(() => {
    setIsLogoutModalOpen(false);
  }, []);

  const handleConfirmedLogout = useCallback(async () => {
    setIsLoggingOut(true);
    try {
      await api.post('/auth/logout');
    } catch {
      /* ignore */
    }
    sessionStorage.removeItem('token');
    setUser(null);
    setIsLoggingOut(false);
    setIsLogoutModalOpen(false);
    navigate('/login', { replace: true });
  }, [navigate]);

  // Role → default redirect path
  const ROLE_REDIRECTS = {
    admin: '/admin',
    info_desk: '/info-desk',
    doctor: '/doctor',
    nurse: '/nurse',
    patient: '/patient',
    pharmacy: '/pharmacy',
  };

  return (
    <AuthContext.Provider value={{
      user,
      loading,
      refreshUser: fetchCurrentUser,
      login,
      googleAuth,
      qrBind,
      logout,
      requestLogout,
      confirmLogout: requestLogout,
      cancelLogout,
      ROLE_REDIRECTS
    }}>
      {children}
      <LogoutConfirmModal
        isOpen={isLogoutModalOpen}
        onClose={cancelLogout}
        onConfirm={handleConfirmedLogout}
        loading={isLoggingOut}
      />
    </AuthContext.Provider>
  );
}
