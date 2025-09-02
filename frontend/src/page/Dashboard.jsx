// src/page/Dashboard.jsx
import React from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import axios from "../utils/axiosInstance";
import { ListChecks, History } from "lucide-react";
import { useAuth, useRole } from "../contexts/AuthContext";

export default function Dashboard() {
  const { loading, user } = useAuth();
  const role = useRole();

  if (loading) return <div className="p-6">در حال بارگذاری...</div>;
  if (!user) return <div className="p-6">نیاز به ورود</div>;

  const isAdmin = role === "admin" || role === "superadmin";

  // شمارش پندینگ‌ها (فقط برای ادمین)
  const pendingsCountQ = useQuery({
    queryKey: ["mirror-pendings-count"],
    queryFn: async () => {
      const resp = await axios.get("/mirror/pendings/", {
        params: { status: "pending", page_size: 1, page: 1 },
      });
      const c = Number(resp?.data?.count ?? 0);
      return Number.isFinite(c) ? c : 0;
    },
    enabled: isAdmin,
    staleTime: 30000,
    refetchOnWindowFocus: false,
  });

  return (
    <div className="p-4 space-y-6" dir="rtl">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h1 className="text-2xl font-bold">داشبورد</h1>
        <div className="rounded-full bg-gray-100 px-3 py-1 text-sm">
          نقش: {role || "نامشخص"}
        </div>
      </div>

      {isAdmin ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {/* کارت پندینگ‌ها */}
          <Link
            to="/admin/mirror/pendings"
            className="group rounded-2xl border bg-white p-4 shadow hover:shadow-md transition flex items-center justify-between"
          >
            <div>
              <div className="text-sm text-gray-500 mb-1">
                مدیریت تغییرات قیمت
              </div>
              <div className="text-lg font-bold">پندینگ‌ها</div>
              <div className="mt-1 text-xs text-gray-500">
                {pendingsCountQ.isLoading
                  ? "در حال دریافت…"
                  : `تعداد در انتظار: ${pendingsCountQ.data ?? 0}`}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-gray-100 group-hover:bg-gray-200 transition">
              <ListChecks className="w-6 h-6" />
            </div>
          </Link>

          {/* کارت لاگ‌ها */}
          <Link
            to="/admin/mirror/logs"
            className="group rounded-2xl border bg-white p-4 shadow hover:shadow-md transition flex items-center justify-between"
          >
            <div>
              <div className="text-sm text-gray-500 mb-1">تاریخچهٔ اعمال</div>
              <div className="text-lg font-bold">لاگ تغییرات</div>
              <div className="mt-1 text-xs text-gray-500">۳۰ روز اخیر</div>
            </div>
            <div className="p-3 rounded-xl bg-gray-100 group-hover:bg-gray-200 transition">
              <History className="w-6 h-6" />
            </div>
          </Link>
        </div>
      ) : (
        <div className="rounded-2xl border bg-white p-4 shadow">
          <div className="font-bold mb-2">خوش آمدی 👋</div>
          <div className="text-sm text-base-content/70">
            به‌زودی خلاصهٔ لیست همکار شما اینجا میاد.
          </div>
        </div>
      )}
    </div>
  );
}
