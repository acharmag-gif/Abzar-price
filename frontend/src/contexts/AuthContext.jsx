// src/contexts/AuthContext.jsx
import React, { createContext, useContext, useEffect, useMemo, useCallback, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { fetchUserProfile, refreshToken as refreshTokenThunk, logout as logoutAction } from "../redux/authSlice";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const dispatch = useDispatch();
  const { user, loading: reduxLoading, isAuthenticated, accessToken } = useSelector((s) => s.auth);
  const [booting, setBooting] = useState(true);

  // هیدراته‌ی اولیه: اگر توکن هست ولی user نداریم، پروفایل را بگیر
  useEffect(() => {
    const hasAccess = !!localStorage.getItem("accessToken");
    if (hasAccess && !user) {
      dispatch(fetchUserProfile()).finally(() => setBooting(false));
    } else {
      setBooting(false);
    }
  }, [dispatch]); // فقط بار اول

  const refreshAuth = useCallback(async () => {
    const hasRefresh = !!localStorage.getItem("refreshToken");
    if (!hasRefresh) return false;
    try {
      await dispatch(refreshTokenThunk()).unwrap();
      await dispatch(fetchUserProfile()).unwrap();
      return true;
    } catch {
      dispatch(logoutAction());
      return false;
    }
  }, [dispatch]);

  const logout = useCallback(() => { dispatch(logoutAction()); }, [dispatch]);

  const value = useMemo(
    () => ({
      user,
      role: user?.role ?? null,
      loading: booting || reduxLoading,
      isAuthenticated: !!accessToken,
      refreshAuth,
      logout,
    }),
    [user, reduxLoading, booting, accessToken, refreshAuth, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("AuthProvider missing");
  return ctx;
};
export const useRole = () => useAuth().role ?? "user";
