// src/components/dashboard/admin/MirrorDashboard.jsx
import React from "react";
import { NavLink, Outlet } from "react-router-dom";
import { ListChecks, History } from "lucide-react";

export default function MirrorDashboard() {
  const tabClass = ({ isActive }) =>
    `flex-1 px-4 py-2 rounded-xl text-sm flex items-center gap-2 justify-center ${
      isActive ? "bg-white shadow border" : "text-gray-600"
    }`;

  return (
    <div className="p-6" dir="rtl">
      <div className="max-w-7xl mx-auto">
        <div className="flex items-center justify-between mb-5">
          <h1 className="text-2xl font-bold text-gray-800">
            تغییرات قیمت (میرور)
          </h1>
        </div>

        {/* Tabs */}
        <div className="mb-4 bg-gray-100 rounded-2xl p-1 w-full max-w-lg">
          <div className="flex">
            {/* لینک‌های مطلق تا URL تودرتو نشه */}
            <NavLink to="/admin/mirror/pendings" className={tabClass}>
              <ListChecks className="w-4 h-4" /> پندینگ‌ها
            </NavLink>
            <NavLink to="/admin/mirror/logs" className={tabClass}>
              <History className="w-4 h-4" /> لاگ تغییرات
            </NavLink>
          </div>
        </div>

        {/* Tab content */}
        <div className="bg-white rounded-2xl shadow border border-gray-200">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
