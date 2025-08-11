// src/page/Dashboard.jsx
import React from "react";
import { useAuth, useRole } from "../contexts/AuthContext";
export default function Dashboard() {
  const { loading, user } = useAuth();
  const role = useRole();
  if (loading) return <div className="p-6">در حال بارگذاری...</div>;
  if (!user) return <div className="p-6">نیاز به ورود</div>;
  return (
    <div className="p-4 space-y-6">
      <h1 className="text-2xl font-bold">داشبورد</h1>
      <div className="rounded-full bg-gray-100 px-3 py-1 text-sm inline-block">نقش: {role}</div>
    </div>
  );
}
