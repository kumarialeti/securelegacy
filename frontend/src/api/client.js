import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('lg_access_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      const path = window.location.pathname;
      const isPublic =
        ['/login', '/register', '/forgot-password', '/reset-password', '/'].includes(path) ||
        path.startsWith('/accept-invitation');
      if (!isPublic) {
        localStorage.removeItem('lg_access_token');
        localStorage.removeItem('lg_user');
      }
    }
    return Promise.reject(error);
  }
);
