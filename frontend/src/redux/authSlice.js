// src/redux/authSlice.js
import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import axios from "../utils/axiosInstance";

export const loginUser = createAsyncThunk(
  "auth/loginUser",
  async ({ username, password }, { rejectWithValue }) => {
    try {
      const { data } = await axios.post("/login/", { username, password });
      if (!data.access || !data.refresh) throw new Error("توکن دریافت نشد");
      localStorage.setItem("accessToken", data.access);
      localStorage.setItem("refreshToken", data.refresh);
      localStorage.setItem("user", JSON.stringify(data.user || null));
      return { access: data.access, refresh: data.refresh, user: data.user || null };
    } catch (e) {
      return rejectWithValue(e?.response?.data?.detail || "ورود ناموفق");
    }
  }
);

export const fetchUserProfile = createAsyncThunk(
  "auth/fetchUserProfile",
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await axios.get("/profile/");
      localStorage.setItem("user", JSON.stringify(data));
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
      const refresh = localStorage.getItem("refreshToken");
      if (!refresh) throw new Error("رفرش موجود نیست");
      const { data } = await axios.post("/token/refresh/", { refresh });
      if (!data.access) throw new Error("access جدید نیامد");
      localStorage.setItem("accessToken", data.access);
      return data.access;
    } catch {
      return rejectWithValue("تمدید ناموفق");
    }
  }
);

// اگر OTP نداری فعلا غیر فعال باشه
export const sendOtp = createAsyncThunk("auth/sendOtp", async () => {
  return Promise.reject("OTP فعال نیست");
});
export const verifyOtp = createAsyncThunk("auth/verifyOtp", async () => {
  return Promise.reject("OTP فعال نیست");
});

const initialUser = localStorage.getItem("user") ? JSON.parse(localStorage.getItem("user")) : null;

const authSlice = createSlice({
  name: "auth",
  initialState: {
    user: initialUser,
    accessToken: localStorage.getItem("accessToken") || null,
    refreshToken: localStorage.getItem("refreshToken") || null,
    loading: false,
    error: null,
    isAuthenticated: !!localStorage.getItem("accessToken"),
    initialized: true,
  },
  reducers: {
    logout(state) {
      state.user = null;
      state.accessToken = null;
      state.refreshToken = null;
      state.isAuthenticated = false;
      state.loading = false;
      state.error = null;
      localStorage.removeItem("accessToken");
      localStorage.removeItem("refreshToken");
      localStorage.removeItem("user");
    },
    clearError(state) { state.error = null; },
  },
  extraReducers: (b) => {
    b
      .addCase(loginUser.pending, (s) => { s.loading = true; s.error = null; })
      .addCase(loginUser.fulfilled, (s, a) => {
        s.loading = false;
        s.accessToken = a.payload.access;
        s.refreshToken = a.payload.refresh;
        s.user = a.payload.user;
        s.isAuthenticated = true;
      })
      .addCase(loginUser.rejected, (s, a) => { s.loading = false; s.error = a.payload; })

      .addCase(fetchUserProfile.pending, (s) => { s.loading = true; s.error = null; })
      .addCase(fetchUserProfile.fulfilled, (s, a) => { s.loading = false; s.user = a.payload; s.isAuthenticated = true; })
      .addCase(fetchUserProfile.rejected, (s, a) => { s.loading = false; s.error = a.payload; })

      .addCase(refreshToken.pending, (s) => { s.loading = true; s.error = null; })
      .addCase(refreshToken.fulfilled, (s, a) => { s.loading = false; s.accessToken = a.payload; s.isAuthenticated = true; })
      .addCase(refreshToken.rejected, (s, a) => {
        s.loading = false;
        s.accessToken = null;
        s.refreshToken = null;
        s.user = null;
        s.isAuthenticated = false;
        s.error = a.payload;
        localStorage.removeItem("accessToken");
        localStorage.removeItem("refreshToken");
        localStorage.removeItem("user");
      });
  },
});

export const { clearError, logout } = authSlice.actions;
export default authSlice.reducer;
