// همون چیزی که دادی
import React from "react";
import { useAuth, useRole } from "../contexts/AuthContext";
import AdminSummary from "../components/dashboard/AdminSummary";
import VendorSummary from "../components/dashboard/VendorSummary";
import RecentLists from "../components/dashboard/blocks/RecentLists";
import QuickActions from "../components/dashboard/blocks/QuickActions";

export default function Dashboard() {
  const { loading, user } = useAuth();
  const role = useRole();

  if (loading) return <div className="p-6">در حال بارگذاری...</div>;
  if (!user) return <div className="p-6">نیاز به ورود</div>;

  const isAdmin = role === "admin" || role === "superadmin";

  return (
    <div className="p-4 space-y-6" dir="rtl">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h1 className="text-2xl font-bold">داشبورد</h1>
        <div className="rounded-full bg-gray-100 px-3 py-1 text-sm">
          نقش: {role || "نامشخص"}
        </div>
      </div>

      {isAdmin ? <AdminSummary /> : <VendorSummary />}

      <RecentLists isAdmin={isAdmin} />
      <QuickActions isAdmin={isAdmin} />
    </div>
  );
}
