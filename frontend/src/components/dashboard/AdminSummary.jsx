// -*- coding: utf-8 -*-
// src/components/admin/AdminSummary.jsx
import React, { useMemo, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import axios from "../../utils/axiosInstance";
import toast from "react-hot-toast";
import { ok as okFn, err as errFn } from "../partner-inventory/helpers";
import { Check, X, RefreshCw, ChevronLeft, ChevronRight } from "lucide-react";

const ok = okFn(toast);
const err = errFn(toast);
const PAGE_SIZE = 20;

// هر ورودی را به رشته‌ی قابل رندر تبدیل می‌کند
function pickText(...cands) {
  for (const c of cands) {
    if (c == null) continue;
    if (typeof c === "object") {
      // تلاش برای انتخاب یک فیلد معنادار از آبجکت
      if (typeof c.name === "string" && c.name) return c.name;
      if (typeof c.title === "string" && c.title) return c.title;
      if (typeof c.username === "string" && c.username) return c.username;
      if (typeof c.email === "string" && c.email) return c.email;
      if (typeof c.id !== "undefined") return `#${c.id}`;
      // اگر هیچ‌کدام نبود، در نهایت stringify کوتاه:
      try { return JSON.stringify(c); } catch { continue; }
    } else {
      return String(c);
    }
  }
  return "-";
}

export default function AdminSummary() {
  const queryClient = useQueryClient();
  const [page, setPage] = React.useState(1);

  const buildUrl = useCallback(() => {
    const params = new URLSearchParams();
    params.set("limit", String(PAGE_SIZE));
    params.set("offset", String((page - 1) * PAGE_SIZE));
    return `/mirror/pendings/?${params.toString()}`;
  }, [page]);

  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["mirror-pendings", page],
    queryFn: async () => (await axios.get(buildUrl())).data,
    keepPreviousData: true,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    onError: () => err("دریافت پندینگ‌ها با خطا مواجه شد"),
  });

  const rows = Array.isArray(data?.results) ? data.results : Array.isArray(data) ? data : [];
  const total = Number.isFinite(data?.count) ? data.count : rows.length;
  const maxPage = Math.max(1, Math.ceil((total || 0) / PAGE_SIZE));

  const approve = useMutation({
    mutationFn: async (id) => axios.post(`/mirror/pendings/${id}/approve/`, {}),
    onSuccess: async () => {
      ok("درخواست تأیید شد");
      await queryClient.invalidateQueries({ queryKey: ["mirror-pendings"] });
    },
    onError: err,
  });

  const reject = useMutation({
    mutationFn: async (id) => axios.post(`/mirror/pendings/${id}/reject/`, {}),
    onSuccess: async () => {
      ok("درخواست رد شد");
      await queryClient.invalidateQueries({ queryKey: ["mirror-pendings"] });
    },
    onError: err,
  });

  const refreshOne = useMutation({
    mutationFn: async (id) => axios.post(`/mirror/pendings/${id}/refresh/`, {}),
    onSuccess: async () => {
      ok("به‌روز شد");
      await queryClient.invalidateQueries({ queryKey: ["mirror-pendings"] });
    },
    onError: err,
  });

  const isActing = useMemo(
    () => approve.isPending || reject.isPending || refreshOne.isPending,
    [approve.isPending, reject.isPending, refreshOne.isPending]
  );

  return (
    <div className="card bg-base-100 border shadow p-4" dir="rtl">
      <div className="flex items-center justify-between mb-3">
        <div className="font-bold text-lg">خلاصه ادمین</div>
        <button
          className="btn btn-sm btn-outline"
          onClick={() => refetch()}
          disabled={isFetching || isActing}
          title="بازخوانی"
        >
          <RefreshCw className={`w-4 h-4 ${isFetching ? "animate-spin" : ""}`} />
          <span className="ml-2">به‌روزسازی</span>
        </button>
      </div>

      <div className="text-sm text-base-content/70 mb-4">
        پندینگ‌های اتصال/اعمال میرور برای بررسی ادمین.
      </div>

      <div className="overflow-x-auto bg-base-100 rounded-lg border">
        <table className="table table-zebra w-full">
          <thead>
            <tr>
              <th className="text-right">#</th>
              <th className="text-right">رفرنس</th>
              <th className="text-right">لیست منبع</th>
              <th className="text-right">مالک مقصد</th>
              <th className="text-right">وضعیت</th>
              <th className="text-right">تاریخ</th>
              <th className="text-center">اقدام</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={7} className="py-10 text-center text-base-content/60">
                  در حال بارگذاری...
                </td>
              </tr>
            ) : isError ? (
              <tr>
                <td colSpan={7} className="py-10 text-center text-error">
                  خطا در دریافت داده
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-10 text-center text-base-content/60">
                  موردی یافت نشد
                </td>
              </tr>
            ) : (
              rows.map((r, idx) => {
                const id = r.id ?? r.pk ?? r._id;

                const refName = pickText(
                  r.reference_name,
                  r.reference?.name,
                  r.reference?.title,
                  r.reference // ممکن است رشته یا آبجکت باشد
                );

                const sourceList = pickText(
                  r.source_list_id,
                  r.source_list?.title,
                  r.source_list?.name,
                  r.source_list?.id,
                  r.source?.list_id,
                  r.source // fallback
                );

                const destOwner = pickText(
                  r.target_owner_username,
                  r.target_owner?.username,
                  r.owner?.username,
                  r.owner // ممکن است آبجکت یا رشته باشد
                );

                const statusRaw =
                  r.status ?? (r.is_pending ? "pending" : r.approved ? "approved" : "unknown");
                const status =
                  typeof statusRaw === "string" ? statusRaw : pickText(statusRaw);

                const createdRaw = r.created_at || r.created || r.timestamp || r.updated_at;
                const created =
                  typeof createdRaw === "string"
                    ? createdRaw.replace("T", " ").slice(0, 19)
                    : pickText(createdRaw);

                return (
                  <tr key={id}>
                    <td>{(page - 1) * PAGE_SIZE + idx + 1}</td>
                    <td className="max-w-[320px]">
                      <div className="truncate" title={refName}>{refName}</div>
                    </td>
                    <td>{sourceList}</td>
                    <td>{destOwner}</td>
                    <td>
                      <span
                        className={`badge ${
                          status === "pending"
                            ? "badge-warning"
                            : status === "approved"
                            ? "badge-success"
                            : status === "rejected"
                            ? "badge-error"
                            : "badge-ghost"
                        }`}
                      >
                        {status === "pending"
                          ? "در انتظار"
                          : status === "approved"
                          ? "تأیید شده"
                          : status === "rejected"
                          ? "رد شده"
                          : status}
                      </span>
                    </td>
                    <td className="text-sm text-base-content/70">{created}</td>
                    <td className="text-center">
                      <div className="inline-flex gap-2">
                        <button
                          className="btn btn-xs btn-success"
                          onClick={() => approve.mutate(id)}
                          disabled={isActing}
                          title="تأیید"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          className="btn btn-xs btn-error"
                          onClick={() => reject.mutate(id)}
                          disabled={isActing}
                          title="رد"
                        >
                          <X className="w-4 h-4" />
                        </button>
                        <button
                          className="btn btn-xs btn-outline"
                          onClick={() => refreshOne.mutate(id)}
                          disabled={isActing}
                          title="به‌روزکردن این ردیف"
                        >
                          <RefreshCw className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="flex justify-center gap-3 mt-4">
        <button
          className="btn btn-sm btn-outline"
          disabled={page <= 1 || isFetching}
          onClick={() => setPage((p) => Math.max(1, p - 1))}
          aria-label="صفحه قبل"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
        <span className="btn btn-sm btn-disabled">{`صفحه ${page}`}</span>
        <button
          className="btn btn-sm btn-outline"
          disabled={page >= maxPage || isFetching}
          onClick={() => setPage((p) => Math.min(maxPage, p + 1))}
          aria-label="صفحه بعد"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
