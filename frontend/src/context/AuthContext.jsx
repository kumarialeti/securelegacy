import React, { createContext, useContext, useEffect, useState } from 'react';
import { apiClient } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('lg_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [loading, setLoading] = useState(true);

  const fetchMe = async () => {
    const token = localStorage.getItem('lg_access_token');
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const res = await apiClient.get('/auth/me');
      setUser(res.data);
      localStorage.setItem('lg_user', JSON.stringify(res.data));
    } catch {
      localStorage.removeItem('lg_access_token');
      localStorage.removeItem('lg_user');
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMe();
  }, []);

  const login = async (email, password) => {
    const res = await apiClient.post('/auth/login', { email, password });
    const { access_token, user: userData } = res.data;
    localStorage.setItem('lg_access_token', access_token);
    localStorage.setItem('lg_user', JSON.stringify(userData));
    setUser(userData);
    return userData;
  };

  const register = async (payload) => {
    const res = await apiClient.post('/auth/register', payload);
    return res.data;
  };

  const logout = async () => {
    try {
      await apiClient.post('/auth/logout');
    } catch {
      // Clear local session even if server call fails
    }
    localStorage.removeItem('lg_access_token');
    localStorage.removeItem('lg_user');
    setUser(null);
  };

  const getDashboardRoute = (role) => {
    switch (role) {
      case 'Owner':
        return '/owner/overview';
      case 'Beneficiary':
        return '/beneficiary';
      case 'Trustee':
        return '/trustee';
      case 'Admin':
        return '/admin';
      default:
        return '/login';
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, fetchMe, getDashboardRoute }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
