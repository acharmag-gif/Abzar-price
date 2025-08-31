// -*- coding: utf-8 -*-
// src/components/admin/AdminSummary.jsx
import React, { useMemo, useCallback, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import axios from "../../utils/axiosInstance";
import toast from "react-hot-toast";
import { ok as okFn, err as errFn } from "../partner-inventory/helpers";
import {
  Check, X, RefreshCw, ChevronLeft, ChevronRight, User2,
  Search, Filter
} from "lucide-react";

const ok = okFn(toast);
const err = errFn(toast);
const PAGE_SIZE = 20;

/* ---------- helpers ---------- */
function pickText(...cands) {
  for (const c of cands) {
    if (c == null) continue;
    if (typeof c === "object") {
      if (c.name) return String(c.name);
      if (c.title) return String(c.title);
      if (c.username) return String(c.username);
      if (c.email) return String(c.email);
      if (typeof c.id !== "undefined") return `#${c.id}`;
      try { return JSON.stringify(c); } catch {}
    } else {
      const s = String(c).trim();
      if (s) return s;
    }
  }
  return "-";
}
function pickVendorName(r) {
  return pickText(
    r.vendor_name, r.vendor?.name, r.partner?.name,
    r.source_owner_name, r.source_owner?.name, r.source_owner?.username,
    r.source_list?.owner?.name, r.source_list?.owner?.username,
    r.requester?.name, r.requester?.username, r.owner?.name, r.owner?.username
  );
}
const nf = (n) => {
  if (n === null || n === undefined || n === "") return "-";
  const num = Number(n);
  if (!Number.isFinite(num)) return String(n);
  try { return num.toLocaleString("fa-IR"); }
  catch { try { return num.toLocaleString("fa"); }
  catch { return num.toLocaleString(); } }
};
function asNumberOrNull(v){ const n=Number(v); return Number.isFinite(n)?n:null; }

/* ---------- Final Price Badges ---------- */
function FinalPriceBadges({ from, to }) {
  const hasFrom = asNumberOrNull(from) !== null;
  const hasTo   = asNumberOrNull(to)   !== null;
  if (!hasFrom && !hasTo) return <span className="text-xs text-base-content/60">-</span>;

  return (
    <div className="flex items-center gap-2">
      {hasFrom && (
        <span
          className="inline-flex items-center px-2.5 py-1 rounded-full border text-sm
                     bg-red-50 border-red-200 text-red-700"
          title={`قیمت قبلی: ${nf(from)} تومان`}
        >
          <span className="line-through">
            <span dir="ltr">{nf(from)}</span>&nbsp;تومان
          </span>
        </span>
      )}
      {hasTo && (
        <span
          className="inline-flex items-center px-2.5 py-1 rounded-full border-2 text-sm
                     bg-green-100 border-green-300 text-green-800"
          title={`قیمت جدید: ${nf(to)} تومان`}
        >
          <span className="font-bold">
            <span dir="ltr">{nf(to)}</span>&nbsp;تومان
          </span>
        </span>
      )}
    </div>
  );
}

/* ---------- component ---------- */
export default function AdminSummary(){
  const queryClient = useQueryClient();
  const [page,setPage]=React.useState(1);
  const [statusFilter, setStatusFilter] = React.useState("all"); // all|pending|approved|rejected
  const [ordering, setOrdering] = React.useState("-detected_at");
  const [search, setSearch] = React.useState("");
  const [actingRefId, setActingRefId] = React.useState(null);

  useEffect(()=>{ setPage(1); }, [statusFilter, ordering]);

  const buildUrl = useCallback(()=>{
    const p = new URLSearchParams();
    p.set("limit", String(PAGE_SIZE));
    p.set("offset", String((page-1)*PAGE_SIZE));
    if (statusFilter !== "all") p.set("status", statusFilter);
    if (ordering) p.set("ordering", ordering);
    return `/mirror/pendings/?${p.toString()}`;
  },[page, statusFilter, ordering]);

  const pendingsQ = useQuery({
    queryKey:["mirror-pendings", {page, statusFilter, ordering}],
    queryFn: async()=> (await axios.get(buildUrl())).data,
    keepPreviousData:true, staleTime:60_000, refetchOnWindowFocus:false,
    onError: ()=>err("دریافت پندینگ‌ها با خطا مواجه شد"),
  });

  const { data, isLoading, isError, refetch, isFetching } = pendingsQ;

  const pendingCountQ = useQuery({
    queryKey:["mirror-pendings-count"],
    queryFn: async ()=> (await axios.get("/mirror/pendings/admin_count/")).data,
    staleTime: 30_000, refetchOnWindowFocus:false,
  });

  const rows = Array.isArray(data?.results)?data.results:(Array.isArray(data)?data:[]);
  const total = Number.isFinite(data?.count)?data.count:rows.length;
  const maxPage = Math.max(1, Math.ceil((total||0)/PAGE_SIZE));

  const visibleRows = useMemo(()=>{
    if (!search.trim()) return rows;
    const q = search.trim().toLowerCase();
    return rows.filter(r=>{
      const refName = pickText(r.reference_name, r.reference?.name, r.reference?.title, r.reference).toLowerCase();
      const vendor = pickVendorName(r).toLowerCase();
      return refName.includes(q) || vendor.includes(q);
    });
  },[rows, search]);

  const optimisticFlip = (reference_id, nextStatus) => {
    const key = ["mirror-pendings", {page, statusFilter, ordering}];
    const prev = queryClient.getQueryData(key);
    queryClient.setQueryData(key, old=>{
      if (!old) return old;
      const mapItem = (r)=> {
        const rid = r.reference_id ?? r.reference?.id;
        if (rid === reference_id) return { ...r, status: nextStatus };
        return r;
      };
      if (Array.isArray(old?.results)) return { ...old, results: old.results.map(mapItem) };
      if (Array.isArray(old)) return old.map(mapItem);
      return old;
    });
    queryClient.setQueryData(["mirror-pendings-count"], old => {
      if (!old) return old;
      return nextStatus !== "pending"
        ? { ...old, pending_count: Math.max(0, (old.pending_count ?? 0) - 1) }
        : old;
    });
    return () => queryClient.setQueryData(key, prev);
  };

  const approve = useMutation({
    mutationFn: async (reference_id)=> (await axios.post(`/mirror/pendings/approve/`, { reference_id })).data,
    onMutate: (reference_id)=> {
      setActingRefId(reference_id);
      return { rollback: optimisticFlip(reference_id, "approved") };
    },
    onError: (_e, _refId, ctx)=> { ctx?.rollback?.(); },
    onSettled: async ()=> {
      setActingRefId(null);
      await queryClient.invalidateQueries({queryKey:["mirror-pendings"]});
      await queryClient.invalidateQueries({queryKey:["mirror-pendings-count"]});
    },
  });

  const reject = useMutation({
    // بک‌اند شما پارامتر را با نام note می‌خوانَد
    mutationFn: async ({reference_id, note})=> (await axios.post(`/mirror/pendings/reject/`, { reference_id, note })).data,
    onMutate: ({reference_id})=> {
      setActingRefId(reference_id);
      return { rollback: optimisticFlip(reference_id, "rejected") };
    },
    onError: (_e, _vars, ctx)=> { ctx?.rollback?.(); },
    onSettled: async ()=> {
      setActingRefId(null);
      await queryClient.invalidateQueries({queryKey:["mirror-pendings"]});
      await queryClient.invalidateQueries({queryKey:["mirror-pendings-count"]});
    },
  });

  const handleApprove = async (reference_id) => {
    if (!reference_id) return toast.error("reference_id نامعتبر است");
    await toast.promise(
      approve.mutateAsync(reference_id),
      { loading: "در حال تأیید...", success: "آیتم تأیید شد.", error: "خطا در تأیید آیتم." },
      { id: `approve-${reference_id}` }
    );
  };

  // بدون سوال/پرومپت
  const handleReject = async (reference_id) => {
    if (!reference_id) return toast.error("reference_id نامعتبر است");
    await toast.promise(
      reject.mutateAsync({reference_id, note: ""}),
      { loading: "در حال رد...", success: "آیتم رد شد.", error: "خطا در رد آیتم." },
      { id: `reject-${reference_id}` }
    );
  };

  const isActing = approve.isPending || reject.isPending;

  const MobileCard = ({r, idx})=>{
    const refName = pickText(r.reference_name, r.reference?.name, r.reference?.title, r.reference);
    const vendorName = pickVendorName(r);
    const statusRaw = r.status ?? (r.is_pending ? "pending" : r.approved ? "approved" : "unknown");
    const status = typeof statusRaw==="string"?statusRaw:pickText(statusRaw);
    const reference_id = r.reference_id ?? r.reference?.id;
    const actingThis = isActing && actingRefId === reference_id;
    const isPending = status === "pending";

    const priceFrom =
      r.price_from ?? r.final_price_from ?? r.old_price ?? r.prev_price ?? r.previous_price;
    const priceTo =
      r.price ?? r.final_price ?? r.new_price ?? r.current_price;

    return (
      <div className="rounded-2xl border p-3 bg-white shadow-sm">
        <div className="flex items-center justify-between mb-2">
          <div className="text-sm text-base-content/60 whitespace-nowrap">#{(page-1)*PAGE_SIZE+idx+1}</div>
          <span className={`badge badge-sm ${
            isPending ? "badge-warning" : status==="approved" ? "badge-success" :
            status==="rejected" ? "badge-error" : "badge-ghost"}`}>
            {isPending ? "در انتظار" : status==="approved" ? "تأیید شده" : status==="rejected" ? "رد شده" : status}
          </span>
        </div>

        <div className="space-y-2">
          <div className="text-sm">
            <span
              className="font-medium break-words"
              style={{ display:"-webkit-box", WebkitLineClamp:2, WebkitBoxOrient:"vertical", overflow:"hidden" }}
              title={refName}
            >
              {refName}
            </span>
          </div>

          <div className="text-sm">
            <span className="inline-flex items-center gap-1 whitespace-nowrap overflow-x-auto align-bottom" title={vendorName}>
              <User2 className="w-4 h-4 opacity-70"/>{vendorName}
            </span>
          </div>

          <FinalPriceBadges from={priceFrom} to={priceTo} />
        </div>

        <div className="mt-3 flex gap-2">
          <button
            className={`btn btn-success btn-xs flex-1 ${actingThis||!isPending?"btn-disabled":""}`}
            onClick={()=> handleApprove(reference_id)}
            disabled={actingThis || !reference_id || !isPending}
            title="تأیید"
          >
            {actingThis ? <span className="loading loading-spinner loading-xs" /> : <Check className="w-3.5 h-3.5"/>}
            تأیید
          </button>
          <button
            className={`btn btn-error btn-xs flex-1 ${actingThis||!isPending?"btn-disabled":""}`}
            onClick={()=> handleReject(reference_id)}
            disabled={actingThis || !reference_id || !isPending}
            title="رد"
          >
            {actingThis ? <span className="loading loading-spinner loading-xs" /> : <X className="w-3.5 h-3.5"/>}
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
          <h1 className="text-2xl font-bold text-gray-800">مدیریت تغییرات قیمت‌ها</h1>
          <div className="flex items-center gap-2">
            <div className="hidden sm:flex items-center gap-1 bg-gray-100 rounded-2xl p-1">
              {[
                {key:"all", label:"همه"},
                {key:"pending", label:"در انتظار", badge: pendingCountQ.data?.pending_count},
                {key:"approved", label:"تأیید شده"},
                {key:"rejected", label:"رد شده"},
              ].map(t=>(
                <button
                  key={t.key}
                  className={`px-3 py-1 rounded-xl text-sm ${statusFilter===t.key? "bg-white shadow border" : "text-gray-600"}`}
                  onClick={()=> setStatusFilter(t.key)}
                >
                  {t.label}
                  {t.badge ? <span className="badge badge-xs badge-primary mr-1 ml-2">{t.badge}</span> : null}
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
                  onChange={(e)=> setSearch(e.target.value)}
                />
              </label>

              <div className="dropdown dropdown-end">
                <label tabIndex={0} className="btn btn-sm btn-outline gap-1">
                  <Filter className="w-4 h-4" /> مرتب‌سازی
                </label>
                <ul tabIndex={0} className="dropdown-content menu p-2 shadow bg-base-100 rounded-box w-48 text-sm">
                  <li><button onClick={()=> setOrdering("-detected_at")} className={ordering==="-detected_at" ? "active" : ""}>جدیدترین</button></li>
                  <li><button onClick={()=> setOrdering("detected_at")} className={ordering==="detected_at" ? "active" : ""}>قدیمی‌ترین</button></li>
                </ul>
              </div>

              <button className="btn btn-primary btn-sm"
                onClick={()=>refetch()} disabled={isFetching || isActing} title="بازخوانی">
                <RefreshCw className={`h-4 w-4 ${isFetching?"animate-spin":""}`} />
                به‌روزسازی
              </button>
            </div>
          </div>
        </div>

        {/* جدول دسکتاپ */}
        <div className="bg-white rounded-2xl shadow border border-gray-200 hidden md:block">
          {isLoading ? (
            <div className="p-4">
              {[...Array(6)].map((_,i)=>(
                <div key={i} className="animate-pulse flex items-center gap-3 py-3 border-b last:border-b-0">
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
                    <th className="text-right px-3 py-2 whitespace-nowrap">#</th>
                    <th className="text-right px-3 py-2">نام</th>
                    <th className="text-right px-3 py-2 whitespace-nowrap">همکار</th>
                    <th className="text-right px-3 py-2 whitespace-nowrap">تغیرات قیمت</th>
                    <th className="text-right px-3 py-2 w-20 whitespace-nowrap">وضعیت</th>
                    <th className="text-center px-3 py-2 whitespace-nowrap">اقدام</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.map((r,idx)=>{
                    const id = r.id ?? r.pk ?? r._id ?? `${idx}`;
                    const refName = pickText(r.reference_name, r.reference?.name, r.reference?.title, r.reference);
                    const vendorName = pickVendorName(r);
                    const statusRaw = r.status ?? (r.is_pending?"pending":(r.approved?"approved":"unknown"));
                    const status = typeof statusRaw==="string"?statusRaw:pickText(statusRaw);
                    const reference_id = r.reference_id ?? r.reference?.id;
                    const actingThis = isActing && actingRefId === reference_id;
                    const isPending = status === "pending";

                    const priceFrom =
                      r.price_from ?? r.final_price_from ?? r.old_price ?? r.prev_price ?? r.previous_price;
                    const priceTo =
                      r.price ?? r.final_price ?? r.new_price ?? r.current_price;

                    return (
                      <tr key={id} className="align-middle hover:bg-gray-50/60">
                        <td className="px-3 py-2 whitespace-nowrap">{(page-1)*PAGE_SIZE+idx+1}</td>
                        <td className="px-3 py-2" title={refName}>
                          <div
                            className="max-w-[520px] break-words leading-snug"
                            style={{ display:"-webkit-box", WebkitLineClamp:2, WebkitBoxOrient:"vertical", overflow:"hidden" }}
                          >
                            {refName}
                          </div>
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap" title={vendorName}>
                          <span className="inline-flex items-center gap-1">
                            <User2 className="w-4 h-4 opacity-70"/>{vendorName}
                          </span>
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          <FinalPriceBadges from={priceFrom} to={priceTo} />
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          <span className={`badge badge-sm ${
                            isPending?"badge-warning":status==="approved"?"badge-success":
                            status==="rejected"?"badge-error":"badge-ghost"}`}>
                            {isPending?"در انتظار":status==="approved"?"تأیید شده":"رد شده"}
                          </span>
                        </td>
                        <td className="text-center px-3 py-2 whitespace-nowrap">
                          <div className="inline-flex gap-1.5">
                            <button
                              className={`btn btn-success btn-xs min-h-0 h-7 px-2 ${actingThis||!isPending?"btn-disabled":""}`}
                              onClick={()=> handleApprove(reference_id)}
                              disabled={actingThis || !reference_id || !isPending}
                              title="تأیید"
                            >
                              {actingThis ? <span className="loading loading-spinner loading-xs" /> : <Check className="w-3.5 h-3.5"/>}
                            </button>
                            <button
                              className={`btn btn-error btn-xs min-h-0 h-7 px-2 ${actingThis||!isPending?"btn-disabled":""}`}
                              onClick={()=> handleReject(reference_id)}
                              disabled={actingThis || !reference_id || !isPending}
                              title="رد"
                            >
                              {actingThis ? <span className="loading loading-spinner loading-xs" /> : <X className="w-3.5 h-3.5"/>}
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
            <div className="p-4 text-center text-base-content/60">چیزی پیدا نشد</div>
          ) : (
            visibleRows.map((r,idx)=> <MobileCard key={r.id ?? idx} r={r} idx={idx} />)
          )}
        </div>

        {/* Footer / Pagination */}
        <div className="flex flex-wrap items-center justify-between gap-2 mt-3">
          <div className="text-xs text-base-content/60">
            {(rows?.length || 0) ? (page-1)*PAGE_SIZE + 1 : 0}
            {"–"}
            {(page-1)*PAGE_SIZE + visibleRows.length}
            {" از "}
            {total}
          </div>
          <div className="flex items-center gap-2">
            <button className="btn btn-xs btn-outline"
              disabled={page<=1 || isFetching}
              onClick={()=>setPage(p=>Math.max(1,p-1))}
              aria-label="صفحه قبل">
              <ChevronRight className="w-3 h-3"/>
            </button>
            <span className="btn btn-xs btn-disabled text-xs">{`صفحه ${page}`}</span>
            <button className="btn btn-xs btn-outline"
              disabled={page>=maxPage || isFetching}
              onClick={()=>setPage(p=>p+1)}
              aria-label="صفحه بعد">
              <ChevronLeft className="w-3 h-3"/>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
