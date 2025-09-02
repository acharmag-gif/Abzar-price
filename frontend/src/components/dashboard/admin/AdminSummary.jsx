// -*- coding: utf-8 -*-
// src/components/admin/AdminSummary.jsx
import React, { useMemo, useCallback, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import axios from "../../../utils/axiosInstance";
import toast from "react-hot-toast";
import {
  ok as okFn,
  err as errFn,
} from "../../../components/partner-inventory/helpers";
import {
  Check,
  X,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  User2,
  Search,
  Filter,
} from "lucide-react";
import { clearDraft } from "./modals/pendingDraftStore";
import ApprovePendingModal from "../admin/modals/ApprovePendingModal";
import RejectPendingModal from "../admin/modals/RejectPendingModal";

const ok = okFn(toast);
const err = errFn(toast);
const PAGE_SIZE = 20;

/* ---------- helpers (kept here for table & list) ---------- */
function pickText(...cands) {
  for (const c of cands) {
    if (c == null) continue;
    if (typeof c === "object") {
      if (c.name) return String(c.name);
      if (c.title) return String(c.title);
      if (c.username) return String(c.username);
      if (c.email) return String(c.email);
      if (typeof c.id !== "undefined") return `#${c.id}`;
      try {
        return JSON.stringify(c);
      } catch {}
    } else {
      const s = String(c).trim();
      if (s) return s;
    }
  }
  return "-";
}
function pickVendorName(r) {
  return pickText(
    r.vendor_name,
    r.vendor?.name,
    r.partner?.name,
    r.source_owner_name,
    r.source_owner?.name,
    r.source_owner?.username,
    r.source_list?.owner?.name,
    r.source_list?.owner?.username,
    r.requester?.name,
    r.requester?.username,
    r.owner?.name,
    r.owner?.username
  );
}
const nf = (n) => {
  if (n === null || n === undefined || n === "") return "-";
  const num = Number(n);
  if (!Number.isFinite(num)) return String(n);
  try {
    return num.toLocaleString("fa-IR");
  } catch {
    try {
      return num.toLocaleString("fa");
    } catch {
      return num.toLocaleString();
    }
  }
};
function asNumberOrNull(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/** previous price */
function pickPrevPrice(r) {
  const cands = [
    r.price_from,
    r.final_price_from,
    r.old_price,
    r.prev_price,
    r.previous_price,
    r.previous_final_price,
    r.reference?.last_applied_price,
    r.reference?.final_price,
    r.reference?.price,
  ];
  for (const v of cands) {
    const n = Number(v);
    if (Number.isFinite(n) && n >= 0) return n;
  }
  return null;
}
/** candidate new price */
function pickCandidateNewPrice(r) {
  const cands = [r.price, r.final_price, r.sale_price, r.regular_price];
  for (const v of cands) {
    const n = Number(v);
    if (Number.isFinite(n) && n >= 0) return n;
  }
  return null;
}

function FinalPriceBadges({ from, to }) {
  const hasFrom = asNumberOrNull(from) !== null;
  const hasTo = asNumberOrNull(to) !== null;
  if (!hasFrom && !hasTo)
    return <span className="text-xs text-base-content/60">-</span>;
  return (
    <div className="flex items-center gap-2">
      {hasFrom && (
        <span className="inline-flex items-center px-2.5 py-1 rounded-full border text-sm bg-red-50 border-red-200 text-red-700">
          <span className="line-through">
            <span dir="ltr">{nf(from)}</span>&nbsp;تومان
          </span>
        </span>
      )}
      {hasTo && (
        <span className="inline-flex items-center px-2.5 py-1 rounded-full border-2 text-sm bg-green-100 border-green-300 text-green-800">
          <span className="font-bold">
            <span dir="ltr">{nf(to)}</span>&nbsp;تومان
          </span>
        </span>
      )}
    </div>
  );
}

/* ---------- component ---------- */
export default function AdminSummary() {
  const queryClient = useQueryClient();
  const [page, setPage] = React.useState(1);
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [ordering, setOrdering] = React.useState("-detected_at");
  const [search, setSearch] = React.useState("");
  const [actingPendingId, setActingPendingId] = React.useState(null);

  // modals
  const [approveRow, setApproveRow] = React.useState(null);
  const [rejectRow, setRejectRow] = React.useState(null);

  useEffect(() => {
    setPage(1);
  }, [statusFilter, ordering]);

  const buildUrl = useCallback(() => {
    const p = new URLSearchParams();
    p.set("page_size", String(PAGE_SIZE));
    p.set("page", String(page));
    if (statusFilter !== "all") p.set("status", statusFilter);
    if (ordering) p.set("ordering", ordering);
    return `/mirror/pendings/?${p.toString()}`;
  }, [page, statusFilter, ordering]);

  const pendingsQ = useQuery({
    queryKey: ["mirror-pendings", { page, statusFilter, ordering }],
    queryFn: async () => (await axios.get(buildUrl())).data,
    keepPreviousData: true,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    onError: () => err("دریافت پندینگ‌ها با خطا مواجه شد"),
  });

  const { data, isLoading, isError, refetch, isFetching } = pendingsQ;

  const pendingCountQ = useQuery({
    queryKey: ["mirror-pendings-count"],
    queryFn: async () => {
      const resp = await axios.get("/mirror/pendings/", {
        params: { status: "pending", page_size: 1, page: 1 },
      });
      const c = Number(resp?.data?.count ?? 0);
      return { pending_count: Number.isFinite(c) ? c : 0 };
    },
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });

  const rows = Array.isArray(data?.results)
    ? data.results
    : Array.isArray(data)
    ? data
    : [];
  const total = Number.isFinite(data?.count) ? data.count : rows.length;
  const maxPage = Math.max(1, Math.ceil((total || 0) / PAGE_SIZE));

  const visibleRows = useMemo(() => {
    if (!search.trim()) return rows;
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      const refName = pickText(
        r.reference?.name,
        r.reference?.title,
        r.reference
      ).toLowerCase();
      const vendor = pickVendorName(r).toLowerCase();
      return refName.includes(q) || vendor.includes(q);
    });
  }, [rows, search]);

  const optimisticFlip = (pending_id, nextStatus) => {
    const key = ["mirror-pendings", { page, statusFilter, ordering }];
    const prev = queryClient.getQueryData(key);
    queryClient.setQueryData(key, (old) => {
      if (!old) return old;
      const mapItem = (r) => {
        const pid = r.id ?? r.pk;
        if (pid === pending_id) return { ...r, status: nextStatus };
        return r;
      };
      if (Array.isArray(old?.results))
        return { ...old, results: old.results.map(mapItem) };
      if (Array.isArray(old)) return old.map(mapItem);
      return old;
    });
    queryClient.setQueryData(["mirror-pendings-count"], (old) => {
      if (!old) return old;
      return nextStatus !== "pending"
        ? { ...old, pending_count: Math.max(0, (old.pending_count ?? 0) - 1) }
        : old;
    });
    return () => queryClient.setQueryData(key, prev);
  };

  const approve = useMutation({
    mutationFn: async ({ pending_id, body }) =>
      (await axios.post(`/mirror/pendings/${pending_id}/approve/`, body)).data,
    onMutate: ({ pending_id }) => {
      setActingPendingId(pending_id);
      return { rollback: optimisticFlip(pending_id, "approved") };
    },
    onError: (_e, _vars, ctx) => {
      ctx?.rollback?.();
    },
    onSettled: async () => {
      setActingPendingId(null);
      await queryClient.invalidateQueries({ queryKey: ["mirror-pendings"] });
      await queryClient.invalidateQueries({
        queryKey: ["mirror-pendings-count"],
      });
    },
  });

  const reject = useMutation({
    mutationFn: async ({ pending_id, body }) =>
      (await axios.post(`/mirror/pendings/${pending_id}/reject/`, body)).data,
    onMutate: ({ pending_id }) => {
      setActingPendingId(pending_id);
      return { rollback: optimisticFlip(pending_id, "rejected") };
    },
    onError: (_e, _vars, ctx) => {
      ctx?.rollback?.();
    },
    onSettled: async () => {
      setActingPendingId(null);
      await queryClient.invalidateQueries({ queryKey: ["mirror-pendings"] });
      await queryClient.invalidateQueries({
        queryKey: ["mirror-pendings-count"],
      });
    },
  });

  const handleApproveConfirm = async (row, body) => {
    const pending_id = row.id ?? row.pk;
    await toast.promise(
      approve.mutateAsync({ pending_id, body }),
      {
        loading: "در حال تأیید...",
        success: "آیتم تأیید و اعمال شد.",
        error: "خطا در تأیید آیتم.",
      },
      { id: `approve-${pending_id}` }
    );
    clearDraft(pending_id); // پاکسازی درفت بعد از موفقیت
    setApproveRow(null);
  };

  const handleRejectConfirm = async (row, body) => {
    const pending_id = row.id ?? row.pk;
    await toast.promise(
      reject.mutateAsync({ pending_id, body }),
      {
        loading: "در حال رد...",
        success: "آیتم رد شد.",
        error: "خطا در رد آیتم.",
      },
      { id: `reject-${pending_id}` }
    );
    clearDraft(pending_id); // پاکسازی درفت بعد از موفقیت
    setRejectRow(null);
  };

  const isActing = approve.isPending || reject.isPending;

  const MobileCard = ({ r, idx }) => {
    const refName = pickText(
      r.reference?.name,
      r.reference?.title,
      r.reference
    );
    const vendorName = pickVendorName(r);
    const status = String(r.status || "").toLowerCase() || "pending";
    const pending_id = r.id ?? r.pk;
    const actingThis = isActing && actingPendingId === pending_id;
    const isPending = status === "pending";

    const priceFrom = pickPrevPrice(r);
    const priceTo = pickCandidateNewPrice(r);

    return (
      <div className="rounded-2xl border p-3 bg-white shadow-sm">
        <div className="flex items-center justify-between mb-2">
          <div className="text-sm text-base-content/60 whitespace-nowrap">
            #{(page - 1) * PAGE_SIZE + idx + 1}
          </div>
          <span
            className={`badge badge-sm ${
              isPending
                ? "badge-warning"
                : status === "approved"
                ? "badge-success"
                : status === "rejected"
                ? "badge-error"
                : "badge-ghost"
            }`}
          >
            {isPending
              ? "در انتظار"
              : status === "approved"
              ? "تأیید شده"
              : status === "rejected"
              ? "رد شده"
              : status}
          </span>
        </div>

        <div className="space-y-2">
          <div className="text-sm">
            <span
              className="font-medium break-words"
              style={{
                display: "-webkit-box",
                WebkitLineClamp: 2,
                WebkitBoxOrient: "vertical",
                overflow: "hidden",
              }}
              title={refName}
            >
              {refName}
            </span>
          </div>

          <div className="text-sm">
            <span
              className="inline-flex items-center gap-1 whitespace-nowrap overflow-x-auto align-bottom"
              title={vendorName}
            >
              <User2 className="w-4 h-4 opacity-70" />
              {vendorName}
            </span>
          </div>

          <FinalPriceBadges from={priceFrom} to={priceTo} />
        </div>

        <div className="mt-3 flex gap-2">
          <button
            className={`btn btn-success btn-xs flex-1 ${
              actingThis || !isPending ? "btn-disabled" : ""
            }`}
            onClick={() => setApproveRow(r)}
            disabled={actingThis || !isPending}
            title="تأیید"
          >
            {actingThis ? (
              <span className="loading loading-spinner loading-xs" />
            ) : (
              <Check className="w-3.5 h-3.5" />
            )}
            تأیید
          </button>
          <button
            className={`btn btn-error btn-xs flex-1 ${
              actingThis || !isPending ? "btn-disabled" : ""
            }`}
            onClick={() => setRejectRow(r)}
            disabled={actingThis || !isPending}
            title="رد"
          >
            {actingThis ? (
              <span className="loading loading-spinner loading-xs" />
            ) : (
              <X className="w-3.5 h-3.5" />
            )}
            رد
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="p-6" dir="rtl">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h1 className="text-2xl font-bold text-gray-800">
            مدیریت تغییرات قیمت‌ها
          </h1>
          <div className="flex items-center gap-2">
            <div className="hidden sm:flex items-center gap-1 bg-gray-100 rounded-2xl p-1">
              {[
                { key: "all", label: "همه" },
                {
                  key: "pending",
                  label: "در انتظار",
                  badge: pendingCountQ.data?.pending_count,
                },
                { key: "approved", label: "تأیید شده" },
                { key: "rejected", label: "رد شده" },
              ].map((t) => (
                <button
                  key={t.key}
                  className={`px-3 py-1 rounded-xl text-sm ${
                    statusFilter === t.key
                      ? "bg-white shadow border"
                      : "text-gray-600"
                  }`}
                  onClick={() => setStatusFilter(t.key)}
                >
                  {t.label}
                  {t.badge ? (
                    <span className="badge badge-xs badge-primary mr-1 ml-2">
                      {t.badge}
                    </span>
                  ) : null}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <label className="input input-bordered input-sm flex items-center gap-2">
                <Search className="w-4 h-4 opacity-60" />
                <input
                  type="text"
                  className="grow"
                  placeholder="جستجو در نام/همکار (این صفحه)"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </label>

              <div className="dropdown dropdown-end">
                <label tabIndex={0} className="btn btn-sm btn-outline gap-1">
                  <Filter className="w-4 h-4" /> مرتب‌سازی
                </label>
                <ul
                  tabIndex={0}
                  className="dropdown-content menu p-2 shadow bg-base-100 rounded-box w-48 text-sm"
                >
                  <li>
                    <button
                      onClick={() => setOrdering("-detected_at")}
                      className={ordering === "-detected_at" ? "active" : ""}
                    >
                      جدیدترین
                    </button>
                  </li>
                  <li>
                    <button
                      onClick={() => setOrdering("detected_at")}
                      className={ordering === "detected_at" ? "active" : ""}
                    >
                      قدیمی‌ترین
                    </button>
                  </li>
                </ul>
              </div>

              <button
                className="btn btn-primary btn-sm"
                onClick={() => refetch()}
                disabled={isFetching || isActing}
                title="بازخوانی"
              >
                <RefreshCw
                  className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`}
                />
                به‌روزسازی
              </button>
            </div>
          </div>
        </div>

        {/* Desktop table */}
        <div className="bg-white rounded-2xl shadow border border-gray-200 hidden md:block">
          {isLoading ? (
            <div className="p-4">
              {[...Array(6)].map((_, i) => (
                <div
                  key={i}
                  className="animate-pulse flex items_center gap-3 py-3 border-b last:border-b-0"
                >
                  <div className="h-4 w-8 bg-gray-200 rounded" />
                  <div className="h-4 w-64 bg-gray-200 rounded" />
                  <div className="h-4 w-40 bg-gray-200 rounded" />
                  <div className="h-6 w-64 bg-gray-200 rounded-full" />
                  <div className="h-5 w-16 bg-gray-200 rounded" />
                  <div className="h-7 w-24 bg-gray-200 rounded" />
                </div>
              ))}
            </div>
          ) : isError ? (
            <div className="p-8 text-center text-error">خطا در دریافت داده</div>
          ) : !visibleRows.length ? (
            <div className="p-12 text-center text-base-content/60">
              چیزی مطابق فیلتر/جستجو پیدا نشد.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="table table-zebra w-full text-sm">
                <thead className="bg-gray-50 sticky top-0 z-10">
                  <tr>
                    <th className="text-right px-3 py-2 whitespace-nowrap">
                      #
                    </th>
                    <th className="text-right px-3 py-2">نام</th>
                    <th className="text-right px-3 py-2 whitespace-nowrap">
                      همکار
                    </th>
                    <th className="text-right px-3 py-2 whitespace-nowrap">
                      قیمت‌ها
                    </th>
                    <th className="text-right px-3 py-2 w-20 whitespace-nowrap">
                      وضعیت
                    </th>
                    <th className="text-center px-3 py-2 whitespace-nowrap">
                      اقدام
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.map((r, idx) => {
                    const id = r.id ?? r.pk ?? `${idx}`;
                    const refName = pickText(
                      r.reference?.name,
                      r.reference?.title,
                      r.reference
                    );
                    const vendorName = pickVendorName(r);
                    const status =
                      String(r.status || "").toLowerCase() || "pending";
                    const pending_id = r.id ?? r.pk;
                    const actingThis =
                      isActing && actingPendingId === pending_id;
                    const isPending = status === "pending";

                    const priceFrom = pickPrevPrice(r);
                    const priceTo = pickCandidateNewPrice(r);

                    return (
                      <tr key={id} className="align-middle hover:bg-gray-50/60">
                        <td className="px-3 py-2 whitespace-nowrap">
                          {(page - 1) * PAGE_SIZE + idx + 1}
                        </td>
                        <td className="px-3 py-2" title={refName}>
                          <div
                            className="max-w-[520px] break-words leading-snug"
                            style={{
                              display: "-webkit-box",
                              WebkitLineClamp: 2,
                              WebkitBoxOrient: "vertical",
                              overflow: "hidden",
                            }}
                          >
                            {refName}
                          </div>
                        </td>
                        <td
                          className="px-3 py-2 whitespace-nowrap"
                          title={vendorName}
                        >
                          <span className="inline-flex items-center gap-1">
                            <User2 className="w-4 h-4 opacity-70" />
                            {vendorName}
                          </span>
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          <FinalPriceBadges from={priceFrom} to={priceTo} />
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          <span
                            className={`badge badge-sm ${
                              isPending
                                ? "badge-warning"
                                : status === "approved"
                                ? "badge-success"
                                : status === "rejected"
                                ? "badge-error"
                                : "badge-ghost"
                            }`}
                          >
                            {isPending
                              ? "در انتظار"
                              : status === "approved"
                              ? "تأیید شده"
                              : "رد شده"}
                          </span>
                        </td>
                        <td className="text-center px-3 py-2 whitespace-nowrap">
                          <div className="inline-flex gap-1.5">
                            <button
                              className={`btn btn-success btn-xs min-h-0 h-7 px-2 ${
                                actingThis || !isPending ? "btn-disabled" : ""
                              }`}
                              onClick={() => setApproveRow(r)}
                              disabled={actingThis || !isPending}
                              title="تأیید"
                            >
                              {actingThis ? (
                                <span className="loading loading-spinner loading-xs" />
                              ) : (
                                <Check className="w-3.5 h-3.5" />
                              )}
                              تأیید
                            </button>
                            <button
                              className={`btn btn-error btn-xs min-h-0 h-7 px-2 ${
                                actingThis || !isPending ? "btn-disabled" : ""
                              }`}
                              onClick={() => setRejectRow(r)}
                              disabled={actingThis || !isPending}
                              title="رد"
                            >
                              {actingThis ? (
                                <span className="loading loading-spinner loading-xs" />
                              ) : (
                                <X className="w-3.5 h-3.5" />
                              )}
                              رد
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Mobile Cards */}
        <div className="grid gap-3 md:hidden">
          {isLoading ? (
            <div className="flex justify-center items-center h-40">
              <span className="loading loading-spinner loading-md text-primary" />
            </div>
          ) : isError ? (
            <div className="p-4 text-center text-error">خطا در دریافت داده</div>
          ) : !visibleRows.length ? (
            <div className="p-4 text-center text-base-content/60">
              چیزی پیدا نشد
            </div>
          ) : (
            visibleRows.map((r, idx) => {
              const priceFrom = pickPrevPrice(r);
              const priceTo = pickCandidateNewPrice(r);
              return (
                <div
                  key={r.id ?? idx}
                  className="rounded-2xl border p-3 bg-white shadow-sm"
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="text-sm text-base-content/60 whitespace-nowrap">
                      #{(page - 1) * PAGE_SIZE + idx + 1}
                    </div>
                    <span
                      className={`badge badge-sm ${
                        (r.status || "pending") === "pending"
                          ? "badge-warning"
                          : (r.status || "") === "approved"
                          ? "badge-success"
                          : (r.status || "") === "rejected"
                          ? "badge-error"
                          : "badge-ghost"
                      }`}
                    >
                      {(r.status || "pending") === "pending"
                        ? "در انتظار"
                        : (r.status || "") === "approved"
                        ? "تأیید شده"
                        : (r.status || "") === "rejected"
                        ? "رد شده"
                        : r.status}
                    </span>
                  </div>
                  <div className="space-y-2">
                    <div className="text-sm font-medium break-words">
                      {pickText(
                        r.reference?.name,
                        r.reference?.title,
                        r.reference
                      )}
                    </div>
                    <div className="text-sm inline-flex items-center gap-1">
                      <User2 className="w-4 h-4 opacity-70" />
                      {pickVendorName(r)}
                    </div>
                    <FinalPriceBadges from={priceFrom} to={priceTo} />
                  </div>
                  <div className="mt-3 flex gap-2">
                    <button
                      className="btn btn-success btn-xs flex-1"
                      onClick={() => setApproveRow(r)}
                      title="تأیید"
                    >
                      <Check className="w-3.5 h-3.5" /> تأیید
                    </button>
                    <button
                      className="btn btn-error btn-xs flex-1"
                      onClick={() => setRejectRow(r)}
                      title="رد"
                    >
                      <X className="w-3.5 h-3.5" /> رد
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer / Pagination */}
        <div className="flex.flex-wrap items-center justify_between gap-2 mt-3">
          <div className="text-xs text-base-content/60">
            {rows?.length || 0 ? (page - 1) * PAGE_SIZE + 1 : 0}
            {"–"}
            {(page - 1) * PAGE_SIZE + (visibleRows?.length || 0)}
            {" از "}
            {total}
          </div>
          <div className="flex items-center gap-2">
            <button
              className="btn btn-xs btn-outline"
              disabled={page <= 1 || isFetching}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              aria-label="صفحه قبل"
            >
              <ChevronRight className="w-3 h-3" />
            </button>
            <span className="btn btn-xs btn-disabled text-xs">{`صفحه ${page}`}</span>
            <button
              className="btn btn-xs btn-outline"
              disabled={page >= maxPage || isFetching}
              onClick={() => setPage((p) => p + 1)}
              aria-label="صفحه بعد"
            >
              <ChevronLeft className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>

      {/* Modals */}
      {approveRow && (
        <ApprovePendingModal
          row={approveRow}
          onClose={() => setApproveRow(null)}
          onConfirm={(body) => handleApproveConfirm(approveRow, body)}
        />
      )}
      {rejectRow && (
        <RejectPendingModal
          row={rejectRow}
          onClose={() => setRejectRow(null)}
          onConfirm={(body) => handleRejectConfirm(rejectRow, body)}
        />
      )}
    </div>
  );
}
