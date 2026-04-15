import axios from 'axios';

const api = axios.create({
  baseURL: '/api/v1',
  headers: { 'Content-Type': 'application/json' },
  timeout: 30000,
});

// Request interceptor — attach token
api.interceptors.request.use((config) => {
  const auth = localStorage.getItem('itrack-auth');
  if (auth) {
    const { state } = JSON.parse(auth);
    if (state?.accessToken) {
      config.headers.Authorization = `Bearer ${state.accessToken}`;
    }
  }
  return config;
});

// Response interceptor — handle token refresh
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;

    if (error.response?.status === 401 && error.response?.data?.code === 'TOKEN_EXPIRED' && !original._retry) {
      original._retry = true;
      try {
        const auth = localStorage.getItem('itrack-auth');
        if (!auth) throw new Error('No auth');
        const { state } = JSON.parse(auth);
        const res = await api.post('/auth/refresh', { refreshToken: state.refreshToken });
        const { accessToken, refreshToken } = res.data.data;

        // Update store
        const { useAuthStore } = await import('./authStore');
        useAuthStore.getState().setTokens(accessToken, refreshToken);

        original.headers.Authorization = `Bearer ${accessToken}`;
        return api(original);
      } catch (refreshError) {
        const { useAuthStore } = await import('./authStore');
        await useAuthStore.getState().logout();
        window.location.href = '/login';
        return Promise.reject(refreshError);
      }
    }
    return Promise.reject(error);
  }
);

export default api;
