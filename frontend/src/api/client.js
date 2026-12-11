import axios from "axios";

export const API_URL = (import.meta.env.VITE_API_URL || "http://localhost:8000/api").replace(/\/$/, "");

const ACCESS = "lr_access";
const REFRESH = "lr_refresh";

export const tokens = {
  get access() { return localStorage.getItem(ACCESS); },
  get refresh() { return localStorage.getItem(REFRESH); },
  set({ access, refresh }) {
    if (access) localStorage.setItem(ACCESS, access);
    if (refresh) localStorage.setItem(REFRESH, refresh);
  },
  clear() {
    localStorage.removeItem(ACCESS);
    localStorage.removeItem(REFRESH);
  },
};

const api = axios.create({ baseURL: API_URL, timeout: 20000 });

api.interceptors.request.use((config) => {
  const access = tokens.access;
  if (access) config.headers.Authorization = `Bearer ${access}`;
  return config;
});

// One refresh at a time; concurrent 401s wait for the same promise.
let refreshing = null;
const AUTH_ROUTES = ["/auth/login/", "/auth/register/", "/auth/refresh/"];

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;
    const status = error.response?.status;
    const isAuthRoute = AUTH_ROUTES.some((p) => original?.url?.includes(p));

    if (status !== 401 || !original || original._retry || isAuthRoute || !tokens.refresh) {
      if (status === 401 && !isAuthRoute) endSession();
      return Promise.reject(error);
    }

    original._retry = true;
    try {
      refreshing ??= axios
        .post(`${API_URL}/auth/refresh/`, { refresh: tokens.refresh })
        .then((r) => tokens.set(r.data))
        .finally(() => { refreshing = null; });
      await refreshing;
      original.headers.Authorization = `Bearer ${tokens.access}`;
      return api(original);
    } catch (refreshError) {
      endSession();
      return Promise.reject(error);
    }
  },
);

function endSession() {
  tokens.clear();
  window.dispatchEvent(new Event("auth:logout"));
}

export default api;
