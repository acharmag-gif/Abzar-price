// -*- coding: utf-8 -*-
// src/pages/PriceReview.jsx
import React, { useMemo, useState, useEffect } from "react";
import axios from "../utils/axiosInstance";
import { useQuery, useMutation } from "@tanstack/react-query";
import {
  Loader2,
  AlertTriangle,
  Check,
  RotateCw,
  Bot,
  UserRound,
  Percent,
  XCircle,
  Filter,
  ChevronDown,
} from "lucide-react";
import toast from "react-hot-toast";

/* ----------------------------- React Query ----------------------------- */
function usePriceReviewList(params) {
  return useQuery({
    queryKey: ["price-review", params],
    queryFn: async () => {
      const { data } = await axios.get("/price-review/products/", { params });
      return data;
    },
    staleTime: 15_000,
    keepPreviousData: true,
  });
}
function useBrands() {
  return useQuery({
    queryKey: ["brands"],
    queryFn: async () => (await axios.get("/brands/")).data || [],
    staleTime: 5 * 60_000,
  });
}
function useCategories() {
  return useQuery({
    queryKey: ["categories"],
    queryFn: async () => (await axios.get("/categories/")).data || [],
    staleTime: 5 * 60_000,
  });
}
function useCoworkerOwners() {
  return useQuery({
    queryKey: ["price-review-coworker-owners"],
    queryFn: async () => (await axios.get("/price-review/coworkers/", { params: { distinct: 1 } })).data || [],
    staleTime: 5 * 60_000,
  });
}
function useSitesForFilter() {
  return useQuery({
    queryKey: ["price-review-sites"],
    queryFn: async () => (await axios.get("/price-review/sites/")).data || [],
    staleTime: 5 * 60_000,
  });
}

/* ------------------------------- UI bits ------------------------------- */
function Badge({ children, className = "" }) {
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs border ${className}`}>
      {children}
    </span>
  );
}
function StatusBadge({ status }) {
  if (status === "approved")
    return (
      <Badge className="border-emerald-200 bg-emerald-50 text-emerald-700">
        <Check className="w-3.5 h-3.5" />
        <span>تأیید شده</span>
      </Badge>
    );
  if (status === "rejected")
    return (
      <Badge className="border-rose-200 bg-rose-50 text-rose-700">
        <XCircle className="w-3.5 h-3.5" />
        <span>رد شده</span>
      </Badge>
    );
  return (
    <Badge className="border-amber-200 bg-amber-50 text-amber-700">
      <Loader2 className="w-3.5 h-3.5 animate-spin-slow" />
      <span>در انتظار</span>
    </Badge>
  );
}
function SourcePill({ source, label }) {
  if (source === "scraper") {
    return (
      <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
        <Bot className="w-3.5 h-3.5" />
        <span>ربات</span>
        <span className="opacity-75">· {label?.replace(/^ربات:\s*/, "")}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
      <UserRound className="w-3.5 h-3.5" />
      <span>همکار</span>
      <span className="opacity-75">· {label?.replace(/^همکار:\s*/, "")}</span>
    </span>
  );
}

/* ---------------------------- Discount Modal --------------------------- */
function DiscountModal({ open, onClose, onConfirm, basePrice }) {
  const [percent, setPercent] = useState(-5);
  const safeBase = Number(basePrice || 0);
  const final = useMemo(() => {
    const p = Number(percent) || 0;
    const f = Math.round(safeBase * (1 + p / 100));
    return f > 0 ? f : 0;
  }, [percent, safeBase]);

  useEffect(() => {
    if (open) setPercent(-5);
  }, [open]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-sm rounded-2xl bg-white shadow-xl border border-gray-200">
        <div className="p-4 border-b">
          <div className="font-semibold">تأیید با درصد تخفیف/افزایش</div>
          <div className="text-xs text-gray-500 mt-1">مثبت = افزایش، منفی = تخفیف.</div>
        </div>
        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between text-sm">
            <span className="text-gray-600">قیمت مبنا</span>
            <span className="font-bold">{safeBase.toLocaleString()} تومان</span>
          </div>
          <label className="block">
            <span className="text-sm text-gray-700 flex items-center gap-1">
              درصد <Percent className="w-4 h-4" />
            </span>
            <input
              type="number"
              step="0.1"
              min={-50}
              max={50}
              value={percent}
              onChange={(e) => setPercent(e.target.value)}
              className="mt-1 w-full px-3 py-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-gray-800 outline-none text-left"
            />
            <span className="block mt-1 text-[11px] text-gray-500">-50% تا +50%</span>
          </label>
          <div className="flex items-center justify-between text-sm">
            <span className="text-gray-600">قیمت نهایی</span>
            <span className="font-bold">{final.toLocaleString()} تومان</span>
          </div>
        </div>
        <div className="p-4 flex items-center justify-end gap-2 border-t">
          <button onClick={onClose} className="px-3 py-1.5 rounded-lg border text-sm">انصراف</button>
          <button onClick={() => onConfirm(Number(percent))} className="px-3 py-1.5 rounded-lg bg-gray-900 text-white text-sm">
            تأیید و ثبت
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------- Candidates Table ---------------------------- */
function CandidatesTable({ ordered, candidates, onApprove, onApproveWithDiscount, onReject, dimmed }) {
  return (
    <div className={`overflow-hidden rounded-xl border ${dimmed ? "opacity-50 pointer-events-none" : ""}`}>
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50">
            <tr className="text-gray-600">
              <th className="px-3 py-2 text-right font-medium">منبع</th>
              <th className="px-3 py-2 text-right font-medium">برچسب</th>
              <th className="px-3 py-2 text-right font-medium">قیمت</th>
              <th className="px-3 py-2 text-right font-medium">هشدار</th>
              <th className="px-3 py-2 text-left font-medium">اقدام</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 bg-white">
            {ordered.map((idx) => {
              const c = candidates[idx];
              if (!c || !c.final_price || Number(c.final_price) <= 0) return null;
              const isScraper = c.source === "scraper";
              return (
                <tr key={idx} className="align-middle">
                  <td className="px-3 py-2 whitespace-nowrap">
                    <SourcePill source={c.source} label={c.source_label} />
                  </td>
                  <td className="px-3 py-2 text-[11px] text-gray-600">
                    {!isScraper && c.extra?.list_title ? `لیست: ${c.extra.list_title}` : "—"}
                  </td>
                  <td className="px-3 py-2 font-bold whitespace-nowrap">
                    {Number(c.final_price).toLocaleString()} <span className="text-xs text-gray-500">تومان</span>
                  </td>
                  <td className="px-3 py-2">
                    {c.is_outlier ? (
                      <span className="inline-flex items-center gap-1 text-rose-600 text-xs">
                        <AlertTriangle className="w-4 h-4" /> مشکوک
                      </span>
                    ) : (
                      <span className="text-xs text-gray-400">—</span>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => onApprove(c)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs hover:bg-emerald-700"
                      >
                        تأیید و انتشار
                      </button>
                      <button
                        onClick={() => onApproveWithDiscount(c)}
                        className="px-3 py-1.5 rounded-lg bg-amber-500/90 text-white text-xs hover:bg-amber-600"
                      >
                        تأیید با درصد
                      </button>
                      <button
                        onClick={() => onReject(c)}
                        className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs hover:bg-rose-700"
                      >
                        رد کردن
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ------------------------------ Product row ---------------------------- */
function ProductRow({ item, refetch, activeProfileKey }) {
  const [modalOpen, setModalOpen] = useState(false);
  const [modalCandidate, setModalCandidate] = useState(null);
  const [processing, setProcessing] = useState(false);

  const approveMutation = useMutation({
    mutationFn: async ({ product_id, candidate, extra_percent }) => {
      setProcessing(true);
      const body = {
        source: candidate.source,
        source_ref: candidate.source_ref || null,
        base_price: candidate.base_price || candidate.final_price,
        extra_percent: extra_percent, // منفی = تخفیف
        sync_to_site: true,
      };
      const { data } = await axios.post(`/price-review/products/${product_id}/approve/`, body);
      return data;
    },
    onSuccess: async (data) => {
      const siteName = item?.product?.site_name || "سایت";
      if (data.task_id) {
        const poll = async () => {
          try {
            const res = await axios.get("/price-review/sync-status/", { params: { task_id: data.task_id } });
            if (res.data.ready) {
              if (res.data.successful) {
                toast.success(`تأیید شد و در ${siteName} منتشر شد.`);
              } else {
                toast.error(`انتشار در ${siteName} ناموفق شد.`);
              }
              setProcessing(false);
              await refetch();
            } else {
              setTimeout(poll, 1500);
            }
          } catch {
            setTimeout(poll, 2000);
          }
        };
        poll();
      } else {
        toast.success(`تأیید شد و در ${siteName} ثبت شد.`);
        setProcessing(false);
        await refetch();
      }
    },
    onError: () => {
      setProcessing(false);
      toast.error("خطا در ثبت/ارسال");
    },
  });

  const rejectMutation = useMutation({
    mutationFn: async ({ product_id }) => {
      setProcessing(true);
      const { data } = await axios.post(`/price-review/products/${product_id}/reject/`, {});
      return data;
    },
    onSuccess: async () => {
      const siteName = item?.product?.site_name || "سایت";
      toast.success(`این مورد رد شد در ${siteName}.`);
      setProcessing(false);
      await refetch();
    },
    onError: () => {
      setProcessing(false);
      toast.error("خطا در رد کردن مورد");
    },
  });

  const product = item.product;
  const candidates = item.candidates || [];
  const ordered = item.suggested_order || [];
  const reviewStatus = item.review_status || "pending";

  const PROFILE_TAGS = {
    low_delta: "اختلاف کم",
    balanced: "متعادل",
    high_delta: "اختلاف بالا",
    scraper_only: "فقط ربات",
  };
  const profileTitle = PROFILE_TAGS[activeProfileKey] || "متعادل";

  const borderByStatus = {
    approved: "border-emerald-300",
    rejected: "border-rose-300",
    pending: "border-amber-300",
  }[reviewStatus];

  return (
    <>
      <div className={`rounded-2xl border ${borderByStatus} bg-white shadow-sm overflow-hidden`}>
        {/* Header */}
        <div className="p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-4 min-w-0">
            {product.image_url ? (
              <img src={product.image_url} alt="" className="w-12 h-12 rounded-lg object-cover flex-none" />
            ) : (
              <div className="w-12 h-12 rounded-lg bg-gray-100" />
            )}
            <div className="min-w-0">
              <div className="font-semibold text-gray-900 truncate">{product.name}</div>
              <div className="text-xs text-gray-500 mt-0.5">{product.site_name || ""}</div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Badge className="border-gray-300 bg-gray-50 text-gray-700">{profileTitle}</Badge>
            <StatusBadge status={reviewStatus} />
            <div className="text-sm text-right">
              <div className="text-gray-500">قیمت فعلی سایت</div>
              <div className="font-bold text-gray-900">
                {Number(product.price || 0).toLocaleString()} تومان
              </div>
            </div>
          </div>
        </div>

        {/* Candidates as table */}
        <div className="px-4 pb-4">
          <CandidatesTable
            ordered={ordered}
            candidates={candidates}
            dimmed={processing}
            onApprove={(cand) =>
              approveMutation.mutate({ product_id: product.id, candidate: cand, extra_percent: 0 })
            }
            onApproveWithDiscount={(cand) => {
              setModalCandidate(cand);
              setModalOpen(true);
            }}
            onReject={() => rejectMutation.mutate({ product_id: product.id })}
          />
        </div>
      </div>

      <DiscountModal
        open={modalOpen}
        basePrice={modalCandidate?.base_price || modalCandidate?.final_price}
        onClose={() => setModalOpen(false)}
        onConfirm={(pct) => {
          if (!modalCandidate) return;
          approveMutation.mutate({
            product_id: product.id,
            candidate: modalCandidate,
            extra_percent: Number(pct),
          });
          setModalOpen(false);
        }}
      />
    </>
  );
}

/* ------------------------------- Page ---------------------------------- */
export default function PriceReviewPage() {
  const [q, setQ] = useState("");
  const [statusTab, setStatusTab] = useState("pending"); // pending | approved | rejected | all
  const [brandId, setBrandId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [coworkerUserId, setCoworkerUserId] = useState("");
  const [siteId, setSiteId] = useState("");
  const [hasScraper, setHasScraper] = useState(false);
  const [hasCoworker, setHasCoworker] = useState(false);
  const [openFilters, setOpenFilters] = useState(true);

  const activeProfileKey = "balanced";

  const { data, isLoading, refetch, isFetching } = usePriceReviewList({
    q,
    profile: activeProfileKey,
    limit: 20,
    page: 1,
    status: statusTab,
    brand_id: brandId || undefined,
    category_id: categoryId || undefined,
    coworker_user_id: coworkerUserId || undefined,
    site_id: siteId || undefined,
    has_scraper: hasScraper ? 1 : undefined,
    has_coworker: hasCoworker ? 1 : undefined,
  });
  const { data: brands } = useBrands();
  const { data: categories } = useCategories();
  const { data: owners } = useCoworkerOwners();
  const { data: sites } = useSitesForFilter();

  const Tab = ({ k, label }) => (
    <button
      onClick={() => setStatusTab(k)}
      className={`px-3 py-1.5 rounded-lg text-sm border transition ${
        statusTab === k
          ? "bg-gray-900 text-white border-gray-900"
          : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50 opacity-80"
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="p-4 md:p-6 max-w-7xl mx-auto">
      <div className="flex items-center justify-between mb-4">
        <div className="text-xl font-bold">مرور و تأیید قیمت‌ها</div>
        <div className="flex items-center gap-2">
          <button
            className={`inline-flex items-center gap-2 text-sm px-3 py-1.5 rounded-lg border border-gray-300 ${openFilters ? "bg-gray-100" : "bg-white"}`}
            onClick={() => setOpenFilters((v) => !v)}
          >
            <Filter className="w-4 h-4" />
            فیلترها
            <ChevronDown className={`w-4 h-4 transition ${openFilters ? "rotate-180" : ""}`} />
          </button>
          <button
            className="inline-flex items-center gap-2 text-sm px-3 py-1.5 rounded-lg bg-gray-900 text-white"
            onClick={() => refetch()}
          >
            <RotateCw className={`w-4 h-4 ${isFetching ? "animate-spin" : ""}`} /> بروزرسانی
          </button>
        </div>
      </div>

      {/* Tabs: وضعیت‌ها */}
      <div className="mb-4 flex items-center gap-2">
        <Tab k="pending" label="در انتظار" />
        <Tab k="approved" label="تأیید شده" />
        <Tab k="rejected" label="رد شده" />
        <Tab k="all" label="همه" />
      </div>

      {/* Filters */}
      {openFilters && (
        <div className="mb-4 grid grid-cols-1 lg:grid-cols-6 gap-3">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="جستجو در نام محصول…"
            className="px-3 py-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-gray-800 outline-none"
          />
          <select
            value={brandId}
            onChange={(e) => setBrandId(e.target.value)}
            className={`px-3 py-2 rounded-lg border text-sm ${brandId ? "border-gray-900" : "border-gray-300"}`}
          >
            <option value="">همه برندها</option>
            {(brands || []).map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className={`px-3 py-2 rounded-lg border text-sm ${categoryId ? "border-gray-900" : "border-gray-300"}`}
          >
            <option value="">همه دسته‌بندی‌ها</option>
            {(categories || []).map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          <select
            value={coworkerUserId}
            onChange={(e) => setCoworkerUserId(e.target.value)}
            className={`px-3 py-2 rounded-lg border text-sm ${coworkerUserId ? "border-gray-900" : "border-gray-300"}`}
          >
            <option value="">همه همکارها</option>
            {(owners || []).map((o) => (
              <option key={o.user_id} value={o.user_id}>{o.username}</option>
            ))}
          </select>
          <select
            value={siteId}
            onChange={(e) => setSiteId(e.target.value)}
            className={`px-3 py-2 rounded-lg border text-sm ${siteId ? "border-gray-900" : "border-gray-300"}`}
          >
            <option value="">همه سایت‌ها</option>
            {(sites || []).map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>

          <div className="flex items-center gap-3 px-3 py-2 rounded-lg border border-gray-300">
            <label className="inline-flex items-center gap-2 text-sm">
              <input type="checkbox" checked={hasScraper} onChange={(e) => setHasScraper(e.target.checked)} />
              فقط با ربات
            </label>
            <label className="inline-flex items-center gap-2 text-sm">
              <input type="checkbox" checked={hasCoworker} onChange={(e) => setHasCoworker(e.target.checked)} />
              فقط با همکار
            </label>
          </div>

          <div className="lg:col-span-6 flex items-center gap-2">
            <button
              onClick={() => {
                setQ(""); setBrandId(""); setCategoryId(""); setCoworkerUserId(""); setSiteId("");
                setHasScraper(false); setHasCoworker(false);
              }}
              className="px-3 py-2 rounded-lg border border-gray-300 text-sm"
            >
              پاک‌کردن فیلترها
            </button>

            {/* نمایش فیلترهای فعال به صورت چیپ */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {statusTab !== "pending" && <span className="px-2 py-1 rounded-md bg-gray-100">وضعیت: {statusTab}</span>}
              {brandId && <span className="px-2 py-1 rounded-md bg-gray-100">برند: {brandId}</span>}
              {categoryId && <span className="px-2 py-1 rounded-md bg-gray-100">دسته: {categoryId}</span>}
              {coworkerUserId && <span className="px-2 py-1 rounded-md bg-gray-100">همکار: {coworkerUserId}</span>}
              {siteId && <span className="px-2 py-1 rounded-md bg-gray-100">سایت: {siteId}</span>}
              {hasScraper && <span className="px-2 py-1 rounded-md bg-gray-100">فقط ربات</span>}
              {hasCoworker && <span className="px-2 py-1 rounded-md bg-gray-100">فقط همکار</span>}
            </div>
          </div>
        </div>
      )}

      {isLoading && (
        <div className="flex items-center gap-2 text-gray-600">
          <Loader2 className="w-5 h-5 animate-spin" /> در حال بارگذاری…
        </div>
      )}

      {!isLoading && data?.results?.length === 0 && (
        <div className="text-gray-500">موردی یافت نشد.</div>
      )}

      <div className="space-y-4">
        {data?.results?.map((item) => (
          <ProductRow key={item.product.id} item={item} refetch={refetch} activeProfileKey={activeProfileKey} />
        ))}
      </div>

      <div className="mt-6 text-[11px] text-gray-500">
        قیمت‌های ربات/همکار حداکثر ۱۴ روز اعتبار دارند؛ بعد از آن اگر اقدامی نشود، رد سیستمی می‌شوند.
      </div>
    </div>
  );
}

// style: spinner slow
const style = document.createElement("style");
style.innerHTML = `
  .animate-spin-slow { animation: spin 2.4s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg) } }
`;
document.head.appendChild(style);
