// src/contexts/AuthContext.jsx
import { createContext, useContext, useState, useEffect, useMemo } from "react";
import axios from "../utils/axiosInstance";

const AuthContext = createContext(null);

function parseJwt(t) {
  try {
    const b = t.split(".")[1];
    const s = atob(b.replace(/-/g, "+").replace(/_/g, "/"));
    return JSON.parse(
      decodeURIComponent([...s].map(c => "%" + c.charCodeAt(0).toString(16).padStart(2,"0")).join(""))
    );
  } catch { return null; }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // هیدراته اولیه روی mount
  useEffect(() => { refreshAuth(); }, []);

  const refreshAuth = async () => {
    const t = localStorage.getItem("accessToken");
    if (!t) { setUser(null); setLoading(false); return; }
    setLoading(true);
    const p = parseJwt(t);
    if (p) setUser(prev => ({ ...prev, id: p.user_id || p.sub || p.id, role: p.role, ...p }));
    try {
      const { data } = await axios.get("/profile/");
      setUser(prev => ({ ...prev, ...data }));
    } catch {
      localStorage.removeItem("accessToken");
      localStorage.removeItem("refreshToken");
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  const value = useMemo(() => ({
    user,
    role: user?.role ?? null,
    loading,
    refreshAuth, // ← این را اکسپورت می‌کنیم
    logout: () => {
      localStorage.removeItem("accessToken");
      localStorage.removeItem("refreshToken");
      setUser(null);
    },
  }), [user, loading]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("AuthProvider missing");
  return ctx;
}
export function useRole() { const { role } = useAuth(); return role ?? null; }
