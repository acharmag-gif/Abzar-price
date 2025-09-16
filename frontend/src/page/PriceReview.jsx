// src/pages/PriceReviewPage.jsx
import React, { useMemo, useState } from "react";
import { RotateCw, ChevronRight, ChevronLeft } from "lucide-react";
import FilterBar from "../components/priceReview/FilterBar";
import Tabs from "../components/priceReview/Tabs";
import ProductRow from "../components/priceReview/ProductRow";
import { usePriceReviewList } from "../hooks/usePriceReviewQueries";

// بهبود: اضافه کردن debounce برای جستجو
import { debounce } from "lodash";

export default function PriceReviewPage() {
  const [q, setQ] = useState("");
  const [statusTab, setStatusTab] = useState("pending");
  const [brandId, setBrandId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [coworkerUserId, setCoworkerUserId] = useState("");
  const [siteId, setSiteId] = useState("");
  const [openFilters, setOpenFilters] = useState(true);

  const [page, setPage] = useState(1);
  const limit = 10; // صفحه‌ای ۱۰ تا

  const activeProfileKey = "balanced";

  const query = usePriceReviewList({
    q,
    profile: activeProfileKey,
    limit,
    page,
    status: statusTab,
    brand_id: brandId || undefined,
    category_id: categoryId || undefined,
    coworker_user_id: coworkerUserId || undefined,
    site_id: siteId || undefined,
  });

  const { data: rawData, isLoading, refetch, isFetching, isError } = query;

  const data =
    rawData && typeof rawData === "object"
      ? rawData
      : { results: [], count: 0, page, limit };

  const results = Array.isArray(data.results) ? data.results : [];
  const total = Number(data.count || 0);
  const totalPages = useMemo(
    () => (total > 0 ? Math.ceil(total / limit) : 1),
    [total]
  );

  const canPrev = page > 1;
  const canNext = page < totalPages;

  // بهبود: debounce جستجو برای جلوگیری از کال‌های مکرر
  const debouncedSearch = debounce(() => {
    setPage(1);
    refetch();
  }, 300);

  const handleSearch = () => debouncedSearch();

  // بهبود: هندل ارور کلی صفحه
  if (isError) {
    return (
      <div className="p-4 text-red-600 flex flex-col items-center gap-4">
        <AlertCircle className="w-8 h-8" />
        خطا در بارگذاری لیست - لطفاً صفحه را رفرش کنید.
        <button onClick={refetch} className="px-4 py-2 bg-blue-600 text-white rounded">retry</button>
      </div>
    );
  }

  return (
    <div className="p-4 max-w-6xl mx-auto bg-gray-50 rounded-xl shadow-md">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-bold text-gray-800">مرور قیمت‌ها</h1>
        <div className="flex items-center gap-3">
          <button
            className="px-3 py-1.5 rounded-lg border border-gray-300 text-sm hover:bg-gray-100 transition-colors"
            onClick={() => setOpenFilters((v) => !v)}
          >
            {openFilters ? "بستن فیلترها" : "فیلترها"}
          </button>
          <button
            className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-sm hover:bg-blue-700 flex items-center gap-2 transition-colors"
            onClick={() => refetch()}
            title="بروزرسانی"
          >
            <RotateCw className={`w-4 h-4 ${isFetching ? "animate-spin" : ""}`} />
            بروزرسانی
          </button>
        </div>
      </div>

      <Tabs statusTab={statusTab} setStatusTab={(v) => { setStatusTab(v); setPage(1); }} />

      {openFilters && (
        <div className="mb-4 p-4 bg-white rounded-lg shadow animate-fade-in">
          <FilterBar
            q={q}
            setQ={setQ}
            brandId={brandId}
            setBrandId={(v) => { setBrandId(v); setPage(1); }}
            categoryId={categoryId}
            setCategoryId={(v) => { setCategoryId(v); setPage(1); }}
            coworkerUserId={coworkerUserId}
            setCoworkerUserId={(v) => { setCoworkerUserId(v); setPage(1); }}
            siteId={siteId}
            setSiteId={(v) => { setSiteId(v); setPage(1); }}
            openFilters={openFilters}
          />
        </div>
      )}

      <div className="mb-4 flex items-center gap-3">
        <button
          onClick={handleSearch}
          className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm hover:bg-blue-700 transition-colors"
        >
          جستجو
        </button>
        <span className="text-xs text-gray-500">
          جستجو سرور-ساید روی همه‌ی محصولات دارای پیشنهاد
        </span>
      </div>

      {isLoading ? (
        <div className="text-gray-600 flex items-center justify-center gap-2 py-8">
          <div className="w-6 h-6 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
          در حال بارگذاری لیست محصولات…
        </div>
      ) : results.length === 0 ? (
        <div className="text-gray-500 text-center py-8 text-sm bg-white rounded-lg shadow">موردی یافت نشد. فیلترها را بررسی کنید.</div>
      ) : (
        <div className="space-y-4">
          {results.map((item) => (
            <ProductRow
              key={item.product.id}
              item={item}
              refetch={refetch}
              activeProfileKey={activeProfileKey}
            />
          ))}
        </div>
      )}

      <div className="mt-6 flex items-center justify-between bg-white p-4 rounded-lg shadow">
        <div className="text-sm text-gray-600">
          {total > 0
            ? `کل: ${total.toLocaleString("fa-IR")} – صفحه ${page} از ${totalPages}`
            : "—"}
        </div>
        <div className="flex items-center gap-3">
          <button
            disabled={!canPrev}
            onClick={() => canPrev && setPage((p) => p - 1)}
            className={`px-4 py-2 rounded-lg border text-sm flex items-center gap-2 transition-colors ${
              canPrev
                ? "border-gray-300 text-gray-700 hover:bg-gray-100"
                : "border-gray-200 text-gray-400 cursor-not-allowed"
            }`}
          >
            <ChevronRight className="w-5 h-5" />
            قبلی
          </button>
          <button
            disabled={!canNext}
            onClick={() => canNext && setPage((p) => p + 1)}
            className={`px-4 py-2 rounded-lg border text-sm flex items-center gap-2 transition-colors ${
              canNext
                ? "border-gray-300 text-gray-700 hover:bg-gray-100"
                : "border-gray-200 text-gray-400 cursor-not-allowed"
            }`}
          >
            بعدی
            <ChevronLeft className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="mt-4 text-xs text-gray-400 text-center">
        پیشنهادها ۱۴ روز اعتبار دارند. برای جزئیات بیشتر، روی نام محصول کلیک کنید.
      </div>
    </div>
  );
}