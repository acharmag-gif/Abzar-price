// src/utils/ProtectedRoute.jsx
import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";

export default function ProtectedRoute() {
  const { loading, user } = useAuth();
  const hasToken = !!localStorage.getItem("accessToken");

  if (loading && !hasToken) return <div className="p-6">در حال بارگذاری...</div>;
  if (!user && !hasToken) return <Navigate to="/login" replace />;
  return <Outlet />;
}
