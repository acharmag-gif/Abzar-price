// -*- coding: utf-8 -*-
import axios from "axios";

const BASE_URL = (import.meta?.env?.VITE_API_BASE || "http://localhost:8000/api").replace(/\/+$/, "");
const ACCESS_KEY = "accessToken";
const REFRESH_KEY = "refreshToken";

export const getAccess = () => localStorage.getItem(ACCESS_KEY) || "";
export const getRefresh = () => localStorage.getItem(REFRESH_KEY) || "";
export const setAccess = (t) => t && localStorage.setItem(ACCESS_KEY, t);
export const setRefresh = (t) => t && localStorage.setItem(REFRESH_KEY, t);
export const clearAll = () => {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
  localStorage.removeItem("user");
};

const AUTH_PATHS = ["/login/", "/signup/", "/token/refresh/", "/token/verify/"];
const isAuthUrl = (url = "") => AUTH_PATHS.some((p) => url.includes(p));

const instance = axios.create({
  baseURL: BASE_URL,
  withCredentials: false,
  timeout: 30000,
  headers: {
    Accept: "application/json",
    "X-Requested-With": "XMLHttpRequest",
  },
});

// Request
instance.interceptors.request.use((config) => {
  const isForm = typeof FormData !== "undefined" && config.data instanceof FormData;
  if (!isForm && !config.headers["Content-Type"]) {
    config.headers["Content-Type"] = "application/json";
  }
  if (!isAuthUrl(config.url)) {
    const t = getAccess();
    if (t) config.headers.Authorization = `Bearer ${t}`;
  }
  return config;
});

// Single-flight refresh
let refreshing = false;
let queue = [];
const flushQueue = (err, token = null) => {
  queue.forEach((p) => (err ? p.reject(err) : p.resolve(token)));
  queue = [];
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Response
instance.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error?.config || {};
    const status = error?.response?.status;

    // Light backoff for 429/503 (GET only)
    if ((status === 429 || status === 503) && !original._retried && (original.method || "get").toLowerCase() === "get") {
      original._retried = true;
      const retryAfter = parseInt(error?.response?.headers?.["retry-after"] || "0", 10);
      const waitMs = Math.min(15000, (retryAfter > 0 ? retryAfter * 1000 : 1200));
      await sleep(waitMs);
      return instance(original);
    }

    // 401 → try refresh (no history.back)
    if (status === 401 && !original._retry && !isAuthUrl(original?.url)) {
      original._retry = true;

      if (refreshing) {
        return new Promise((resolve, reject) => queue.push({ resolve, reject }))
          .then((newToken) => {
            if (newToken) original.headers.Authorization = `Bearer ${newToken}`;
            return instance(original);
          });
      }

      refreshing = true;
      try {
        const rtk = getRefresh();
        if (!rtk) throw error;

        const { data } = await axios.post(
          `${BASE_URL}/token/refresh/`,
          { refresh: rtk },
          { headers: { "Content-Type": "application/json", Accept: "application/json" }, timeout: 20000 }
        );
        const newAccess = data?.access || data?.access_token;
        if (!newAccess) throw error;

        setAccess(newAccess);
        instance.defaults.headers.common.Authorization = `Bearer ${newAccess}`;
        flushQueue(null, newAccess);

        original.headers = original.headers || {};
        original.headers.Authorization = `Bearer ${newAccess}`;
        return instance(original);
      } catch (e) {
        flushQueue(e, null);
        clearAll();
        // به‌جای برگشت به صفحه قبل، یک ایونت سراسری بده:
        window.dispatchEvent(new CustomEvent("app:unauthorized"));
        throw e;
      } finally {
        refreshing = false;
      }
    }

    throw error;
  }
);

export default instance;
