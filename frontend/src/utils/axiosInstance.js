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

const instance = axios.create({
  baseURL: BASE_URL,
  withCredentials: false,
});

instance.interceptors.request.use((config) => {
  if (!isAuthUrl(config.url)) {
    const t = getAccess();
    if (t) config.headers.Authorization = `Bearer ${t}`;
  }
  if (!config.headers["Content-Type"]) config.headers["Content-Type"] = "application/json";
  if (!config.headers["Accept"]) config.headers["Accept"] = "application/json";
  return config;
});

let refreshing = false;
let queue = [];
const flushQueue = (err, token = null) => {
  queue.forEach((p) => (err ? p.reject(err) : p.resolve(token)));
  queue = [];
};

instance.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error?.config;
    const status = error?.response?.status;

    if (status === 401 && !original?._retry && !isAuthUrl(original?.url)) {
      if (refreshing) {
        return new Promise((resolve, reject) => queue.push({ resolve, reject }))
          .then((newToken) => {
            if (newToken) original.headers.Authorization = `Bearer ${newToken}`;
            original._retry = true;
            return instance(original);
          });
      }
      original._retry = true;
      refreshing = true;
      try {
        const rtk = getRefresh();
        if (!rtk) throw error;
        const { data } = await axios.post(
          `${BASE_URL}/token/refresh/`,
          { refresh: rtk },
          { headers: { "Content-Type": "application/json" } }
        );
        const newAccess = data?.access || data?.access_token;
        if (!newAccess) throw error;
        setAccess(newAccess);
        instance.defaults.headers.common.Authorization = `Bearer ${newAccess}`;
        flushQueue(null, newAccess);
        return instance(original);
      } catch (e) {
        flushQueue(e, null);
        clearAll();
        throw e;
      } finally {
        refreshing = false;
      }
    }
    throw error;
  }
);

export default instance;
