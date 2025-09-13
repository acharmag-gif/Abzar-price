// src/pages/PriceReviewPage.jsx
import React, { useState } from "react";
import { RotateCw } from "lucide-react";
import FilterBar from "../components/priceReview/FilterBar";
import Tabs from "../components/priceReview/Tabs";
import ProductRow from "../components/priceReview/ProductRow";
import { usePriceReviewList } from "../hooks/usePriceReviewQueries";

export default function PriceReviewPage() {
  const [q, setQ] = useState("");
  const [statusTab, setStatusTab] = useState("pending");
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

  return (
    <div className="p-4 max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-3">
        <h1 className="text-lg font-semibold">مرور قیمت‌ها</h1>
        <div className="flex items-center gap-2">
          <button
            className="px-2 py-1 rounded-md border border-gray-200 text-sm hover:bg-gray-50"
            onClick={() => setOpenFilters((v) => !v)}
          >
            {openFilters ? "بستن فیلتر" : "فیلتر"}
          </button>
          <button
            className="px-2 py-1 rounded-md bg-blue-600 text-white text-sm hover:bg-blue-700"
            onClick={() => refetch()}
          >
            <RotateCw
              className={`w-4 h-4 ${isFetching ? "animate-spin" : ""}`}
            />
          </button>
        </div>
      </div>

      <Tabs statusTab={statusTab} setStatusTab={setStatusTab} />

      <FilterBar
        q={q}
        setQ={setQ}
        brandId={brandId}
        setBrandId={setBrandId}
        categoryId={categoryId}
        setCategoryId={setCategoryId}
        coworkerUserId={coworkerUserId}
        setCoworkerUserId={setCoworkerUserId}
        siteId={siteId}
        setSiteId={setSiteId}
        hasScraper={hasScraper}
        setHasScraper={setHasScraper}
        hasCoworker={hasCoworker}
        setHasCoworker={setHasCoworker}
        openFilters={openFilters}
      />

      {isLoading ? (
        <div className="text-gray-600 flex items-center gap-2">
          <div className="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
          در حال بارگذاری…
        </div>
      ) : (
        <>
          {data?.results?.length === 0 ? (
            <div className="text-gray-500 text-sm">موردی یافت نشد.</div>
          ) : (
            <div className="space-y-3">
              {data.results.map((item) => (
                <ProductRow
                  key={item.product.id}
                  item={item}
                  refetch={refetch}
                  activeProfileKey={activeProfileKey}
                />
              ))}
            </div>
          )}
        </>
      )}

      <div className="mt-4 text-xs text-gray-400">
        پیشنهادها ۱۴ روز اعتبار دارند.
      </div>
    </div>
  );
}