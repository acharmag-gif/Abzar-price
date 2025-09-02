// src/components/dashboard/admin/MirrorChangeLogs.jsx
import React from "react";
import { useQuery } from "@tanstack/react-query";
import axios from "../../../utils/axiosInstance";
import { RefreshCw } from "lucide-react";

const API_URL = "/mirror/logs/"; // مطابق بک‌اند (router.register("mirror/logs", ...))

function nf(n) {
  if (n === null || n === undefined || n === "") return "-";
  const num = Number(n);
  if (!Number.isFinite(num)) return String(n);
  try { return num.toLocaleString("fa-IR"); }
  catch { return num.toLocaleString(); }
}

export default function MirrorChangeLogs() {
  const [days, setDays] = React.useState(30);
  const [ordering, setOrdering] = React.useState("-created_at");

  const logsQ = useQuery({
    queryKey: ["mirror-logs", days, ordering],
    queryFn: async () =>
      (await axios.get(API_URL, { params: { days, ordering } })).data,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  const { data, isLoading, isError, refetch, isFetching } = logsQ;
  const rows = Array.isArray(data?.results)
    ? data.results
    : Array.isArray(data)
    ? data
    : [];

  return (
    <div className="p-4" dir="rtl">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <select
            className="select select-sm select-bordered"
            value={days}
            onChange={(e) => setDays(Number(e.target.value) || 30)}
          >
            <option value={7}>۷ روز</option>
            <option value={30}>۳۰ روز</option>
            <option value={90}>۹۰ روز</option>
          </select>

          <div className="dropdown">
            <label tabIndex={0} className="btn btn-sm btn-outline">
              مرتب‌سازی
            </label>
            <ul
              tabIndex={0}
              className="dropdown-content menu p-2 shadow bg-base-100 rounded-box w-48 text-sm"
            >
              <li>
                <button
                  className={ordering === "-created_at" ? "active" : ""}
                  onClick={() => setOrdering("-created_at")}
                >
                  جدیدترین
                </button>
              </li>
              <li>
                <button
                  className={ordering === "created_at" ? "active" : ""}
                  onClick={() => setOrdering("created_at")}
                >
                  قدیمی‌ترین
                </button>
              </li>
            </ul>
          </div>
        </div>

        <button
          className="btn btn-primary btn-sm"
          onClick={() => refetch()}
          disabled={isFetching}
        >
          <RefreshCw className={`w-4 h-4 ${isFetching ? "animate-spin" : ""}`} />
          به‌روزسازی
        </button>
      </div>

      <div className="bg-white rounded-2xl shadow border border-gray-200 overflow-x-auto">
        {isLoading ? (
          <div className="p-6">در حال بارگذاری…</div>
        ) : isError ? (
          <div className="p-6 text-error">خطا در دریافت لاگ‌ها</div>
        ) : !rows.length ? (
          <div className="p-6 text-base-content/60">لاگی یافت نشد.</div>
        ) : (
          <table className="table table-zebra text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="text-right">تاریخ</th>
                <th className="text-right">رفرنس</th>
                <th className="text-right">لیست</th>
                <th className="text-right">اکشن</th>
                <th className="text-right">قبل</th>
                <th className="text-right">بعد</th>
                <th className="text-right">کاربر</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.id ?? i}>
                  <td className="whitespace-nowrap">
                    {new Date(r.created_at).toLocaleString("fa-IR")}
                  </td>
                  <td>
                    <div className="font-medium">{r.reference?.name || "-"}</div>
                    <div className="text-xs text-base-content/60">
                      SKU: {r.reference?.sku || "-"}
                    </div>
                  </td>
                  <td>
                    <div>{r.source_list?.title || "-"}</div>
                    <div className="text-xs text-base-content/60">
                      @{r.source_list?.owner?.username || "-"}
                    </div>
                  </td>
                  <td className="whitespace-nowrap">{r.action}</td>
                  <td>
                    <div className="text-xs">قیمت عادی: {nf(r.before_regular)}</div>
                    <div className="text-xs">فروش: {nf(r.before_sale)}</div>
                    <div className="text-xs">تخفیف٪: {r.before_discount ?? "-"}</div>
                    <div className="text-xs">
                      موجود: {String(r.before_available ?? "-")}
                    </div>
                  </td>
                  <td>
                    <div className="text-xs">قیمت عادی: {nf(r.after_regular)}</div>
                    <div className="text-xs">فروش: {nf(r.after_sale)}</div>
                    <div className="text-xs">تخفیف٪: {r.after_discount ?? "-"}</div>
                    <div className="text-xs">
                      موجود: {String(r.after_available ?? "-")}
                    </div>
                  </td>
                  <td className="whitespace-nowrap">@{r.actor?.username || "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
