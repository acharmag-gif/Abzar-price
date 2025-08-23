// src/store/authSlice.js
import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import api, { setAccess, setRefresh } from "../utils/axiosInstance";
import axios from "axios";

const ACCESS_KEY = "accessToken";
const REFRESH_KEY = "refreshToken";
const USER_KEY = "user";
const BASE_URL = import.meta?.env?.VITE_API_BASE || "http://localhost:8000/api";

const initialUser = (() => {
  try { return JSON.parse(localStorage.getItem(USER_KEY) || "null"); }
  catch { return null; }
})();

const initialState = {
  user: initialUser,
  accessToken: localStorage.getItem(ACCESS_KEY) || null,
  refreshToken: localStorage.getItem(REFRESH_KEY) || null,
  loading: false,
  error: null,
  isAuthenticated: !!localStorage.getItem(ACCESS_KEY),
  initialized: true,
};

export const loginUser = createAsyncThunk(
  "auth/loginUser",
  async ({ username, password }, { rejectWithValue }) => {
    try {
      const id = (username || "").trim();
      const body = id.includes("@") ? { email: id, password } : { username: id, password };
      const { data } = await api.post("/login/", body); // در صورت نیاز اگر بک‌اند JSON نمی‌پذیرد، مسیر لاگین را فرم‌انکد کن
      if (!data.access || !data.refresh) throw new Error("token-missing");

      // همگام‌سازی فوری
      setAccess(data.access);
      setRefresh(data.refresh);

      localStorage.setItem(ACCESS_KEY, data.access);
      localStorage.setItem(REFRESH_KEY, data.refresh);
      localStorage.setItem(USER_KEY, JSON.stringify(data.user || null));

      return {
        access: data.access,
        refresh: data.refresh,
        user: data.user || null,
      };
    } catch (e) {
      return rejectWithValue(e?.response?.data?.detail || "ورود ناموفق");
    }
  }
);

export const fetchUserProfile = createAsyncThunk(
  "auth/fetchUserProfile",
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await api.get("/profile/");
      localStorage.setItem(USER_KEY, JSON.stringify(data));
      return data;
    } catch {
      return rejectWithValue("خطا در دریافت پروفایل");
    }
  }
);

export const refreshToken = createAsyncThunk(
  "auth/refreshToken",
  async (_, { rejectWithValue }) => {
    try {
      const refresh = localStorage.getItem(REFRESH_KEY);
      if (!refresh) throw new Error("no-refresh");
      const usp = new URLSearchParams();
      usp.set("refresh", refresh);
      const { data } = await axios.post(
        `${BASE_URL}/token/refresh/`,
        usp.toString(),
        { headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" } }
      );
      if (!data.access) throw new Error("no-access");
      localStorage.setItem(ACCESS_KEY, data.access);
      setAccess(data.access);
      return data.access;
    } catch {
      localStorage.removeItem(ACCESS_KEY);
      localStorage.removeItem(REFRESH_KEY);
      localStorage.removeItem(USER_KEY);
      return rejectWithValue("تمدید ناموفق");
    }
  }
);

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    logout(state) {
      state.user = null;
      state.accessToken = null;
      state.refreshToken = null;
      state.isAuthenticated = false;
      state.loading = false;
      state.error = null;
      localStorage.removeItem(ACCESS_KEY);
      localStorage.removeItem(REFRESH_KEY);
      localStorage.removeItem(USER_KEY);
    },
    clearError(state) { state.error = null; },
  },
  extraReducers: (b) => {
    b.addCase(loginUser.pending, (s) => { s.loading = true; s.error = null; })
     .addCase(loginUser.fulfilled, (s, a) => {
       s.loading = false;
       s.accessToken = a.payload.access;
       s.refreshToken = a.payload.refresh;
       s.user = a.payload.user;
       s.isAuthenticated = true;
     })
     .addCase(loginUser.rejected, (s, a) => {
       s.loading = false;
       s.error = a.payload;
     })

     .addCase(fetchUserProfile.pending, (s) => { s.loading = true; s.error = null; })
     .addCase(fetchUserProfile.fulfilled, (s, a) => {
       s.loading = false;
       s.user = a.payload;
       s.isAuthenticated = true;
     })
     .addCase(fetchUserProfile.rejected, (s, a) => {
       s.loading = false;
       s.error = a.payload;
     })

     .addCase(refreshToken.fulfilled, (s, a) => {
       s.accessToken = a.payload;
       s.isAuthenticated = true;
     })
     .addCase(refreshToken.rejected, (s, a) => {
       s.accessToken = null;
       s.refreshToken = null;
       s.user = null;
       s.isAuthenticated = false;
       s.error = a.payload;
     });
  },
});

export const { clearError, logout } = authSlice.actions;
export default authSlice.reducer;
