import axios from "axios";

const BASE_URL = (import.meta?.env?.VITE_API_BASE) || "http://localhost:8000/api";
const ACCESS_KEY = "accessToken";
const REFRESH_KEY = "refreshToken";

// کلاینت اصلی با اینترسپتور
const api = axios.create({
  baseURL: BASE_URL,
  headers: { "Content-Type": "application/json" },
});

function getAccess() { return localStorage.getItem(ACCESS_KEY) || ""; }
function getRefresh() { return localStorage.getItem(REFRESH_KEY) || ""; }
function setAccess(t) { if (t) localStorage.setItem(ACCESS_KEY, t); }
function clearAll() {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
  localStorage.removeItem("user");
}

api.interceptors.request.use((config) => {
  const t = getAccess();
  if (t) config.headers.Authorization = `Bearer ${t}`;
  return config;
});

// صف برای زمان رفرش
let isRefreshing = false;
let waiters = [];
const subscribe = (cb) => waiters.push(cb);
const publish = (token) => { waiters.forEach(cb => cb(token)); waiters = []; };

// کلاینت خام بدون اینترسپتور برای رفرش
const raw = axios.create({
  baseURL: BASE_URL,
  headers: { "Content-Type": "application/json" },
});

api.interceptors.response.use(
  (r) => r,
  async (error) => {
    const original = error.config || {};
    const status = error?.response?.status;
    const path = (original?.url || "");

    // روی خود login یا refresh لوپ نزن
    const isAuthPath = path.includes("/token/refresh/") || path.includes("/login/");

    if (status === 401 && !original._retry && !isAuthPath) {
      original._retry = true;

      // اگر الان در حال رفرشیم، درخواست‌ها را در صف نگه دار
      if (isRefreshing) {
        return new Promise((resolve) => {
          subscribe((token) => {
            if (token) original.headers.Authorization = `Bearer ${token}`;
            resolve(api(original));
          });
        });
      }

      isRefreshing = true;
      try {
        const refresh = getRefresh();
        if (!refresh) throw new Error("no-refresh");
        const { data } = await raw.post("/token/refresh/", { refresh });
        const newAccess = data?.access;
        if (!newAccess) throw new Error("no-access");

        setAccess(newAccess);
        isRefreshing = false;
        publish(newAccess);

        original.headers.Authorization = `Bearer ${newAccess}`;
        return api(original);
      } catch (e) {
        isRefreshing = false;
        publish(null);
        clearAll();
        if (typeof window !== "undefined") window.location.href = "/login";
        return Promise.reject(e);
      }
    }

    return Promise.reject(error);
  }
);

export default api;
