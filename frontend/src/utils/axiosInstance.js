// src/utils/axiosInstance.js
import axios from "axios";

const BASE_URL = import.meta?.env?.VITE_API_BASE || "http://localhost:8000/api";
const ACCESS_KEY = "accessToken";
const REFRESH_KEY = "refreshToken";

export function getAccess() { return localStorage.getItem(ACCESS_KEY) || ""; }
export function getRefresh() { return localStorage.getItem(REFRESH_KEY) || ""; }
export function setAccess(t) { if (t) localStorage.setItem(ACCESS_KEY, t); }
export function setRefresh(t) { if (t) localStorage.setItem(REFRESH_KEY, t); }
export function clearAll() {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
  localStorage.removeItem("user");
}

const AUTH_PATHS = ["/login/", "/signup/", "/token/refresh/"];
const isAuthUrl = (url) => AUTH_PATHS.some((p) => (url || "").includes(p));

// ---------- main axios (برای همه‌ی درخواست‌ها) ----------
const api = axios.create({
  baseURL: BASE_URL,
  headers: { "Content-Type": "application/json" },
  // کوکی لازم نداریم چون JWT داریم
  withCredentials: false,
  timeout: 30000,
});

// ---------- raw axios (صرفاً برای رفرش/لاگین در صورت نیاز) ----------
const raw = axios.create({
  baseURL: BASE_URL,
  withCredentials: false,
  timeout: 30000,
});

// ---- Request interceptor: حذف Authorization روی مسیرهای auth + تبدیل به urlencoded برای حذف preflight
api.interceptors.request.use((config) => {
  config.headers = config.headers || {};
  const url = config.url || "";
  const method = (config.method || "get").toLowerCase();

  if (isAuthUrl(url)) {
    // 1) هیچ Authorization روی مسیرهای احراز هویت
    delete config.headers.Authorization;

    // 2) برای جلوگیری از preflight، بدنه را urlencoded کن (فقط روی POST/PUT/PATCH)
    if (["post", "put", "patch"].includes(method) && config.data && typeof config.data === "object" && !(config.data instanceof FormData)) {
      const usp = new URLSearchParams();
      Object.entries(config.data).forEach(([k, v]) => {
        if (v !== undefined && v !== null) usp.append(k, String(v));
      });
      config.data = usp.toString();
      config.headers["Content-Type"] = "application/x-www-form-urlencoded;charset=UTF-8";
    }
  } else {
    // سایر مسیرها: توکن بگذار
    const t = getAccess();
    if (t) config.headers.Authorization = `Bearer ${t}`;
    // مطمئن شو Content-Type اگر بدنه آبجکت بود JSON است
    if (!config.headers["Content-Type"] && config.data && typeof config.data === "object" && !(config.data instanceof FormData)) {
      config.headers["Content-Type"] = "application/json";
    }
  }

  return config;
});

// ---- Refresh queue
let isRefreshing = false;
let waiters = [];
const subscribe = (cb) => waiters.push(cb);
const publish = (token) => { waiters.forEach((cb) => cb(token)); waiters = []; };

// ---- Response interceptor: رفرش خودکار
api.interceptors.response.use(
  (r) => r,
  async (error) => {
    const original = error?.config || {};
    const status = error?.response?.status;
    const path = original?.url || "";
    const isAuthPath = isAuthUrl(path);

    if (status === 401 && !original._retry && !isAuthPath) {
      original._retry = true;

      // اگر در حال رفرش هستیم، منتظر شو
      if (isRefreshing) {
        return new Promise((resolve) => {
          subscribe((token) => {
            original.headers = original.headers || {};
            if (token) original.headers.Authorization = `Bearer ${token}`;
            resolve(api(original));
          });
        });
      }

      // شروع رفرش
      isRefreshing = true;
      try {
        const refresh = getRefresh();
        if (!refresh) throw new Error("no-refresh-token");

        // برای حذف preflight در رفرش هم urlencoded بفرست
        const usp = new URLSearchParams();
        usp.set("refresh", refresh);

        const { data } = await raw.post("/token/refresh/", usp.toString(), {
          headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
        });

        const newAccess = data?.access;
        if (!newAccess) throw new Error("no-access-token");

        setAccess(newAccess);
        isRefreshing = false;
        publish(newAccess);

        original.headers = original.headers || {};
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
