// -*- coding: utf-8 -*-
import React from "react";
import { Search } from "lucide-react";

export default function PartnerSelectTab({
  partners, openListForPartner, hasListMap, filterText, setFilterText,
}) {
  const filtered = partners.filter(
    (u) =>
      (u.username || "").toLowerCase().includes(filterText.toLowerCase()) ||
      (u.email || "").toLowerCase().includes(filterText.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="relative max-w-md w-full mx-auto">
        <Search className="absolute right-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-base-content/60" />
        <input
          type="text" placeholder="جستجو بر اساس نام کاربری یا ایمیل..."
          className="input input-bordered w-full pr-10"
          value={filterText}
          onChange={(e) => setFilterText(e.target.value)}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.length === 0 && (
          <div className="col-span-full text-center text-base-content/60">
            همکاری یافت نشد
          </div>
        )}
        {filtered.map((u) => {
          const hasList = !!hasListMap[u.id];
          return (
            <div key={u.id} className="card bg-base-100 shadow-md border p-4">
              <div className="flex items-center justify-between mb-2">
                <div className="font-semibold truncate">{u.username}</div>
                <span className={`badge ${hasList ? "badge-success" : "badge-warning"}`}>
                  {hasList ? "دارای لیست" : "بدون لیست"}
                </span>
              </div>
              <div className="text-sm text-base-content/70 truncate mb-4">
                {u.email || "-"}
              </div>
              <button className="btn btn-sm w-full" onClick={() => openListForPartner(u.id)}>
                {hasList ? "مشاهده لیست" : "ایجاد و مشاهده لیست"}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
