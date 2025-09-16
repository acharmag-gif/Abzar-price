// src/components/priceReview/ProductRow.jsx
import React, { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import axios from "../../utils/axiosInstance";
import toast from "react-hot-toast";
import { AlertCircle, CheckCircle2, XCircle } from "lucide-react";

import CompactCandidatesTable from "./CompactCandidatesTable";
import DiscountModal from "./DiscountModal";

// هوک داخلی با بهبود: fallback خودکار و هندل خالی بدون ارور
function useCandidates(productId, fallbackCandidates = []) {
  return useQuery({
    queryKey: ["candidates", productId],
    queryFn: async () => {
      if (!productId) return { proposals: fallbackCandidates, approved_candidate: null, isFallback: true };
      const { data } = await axios.get(
        `/price-review/product/${productId}/coworker-candidates/`,
        { params: { order: "newest", include_stats: 1 } }
      );
      if (data.proposals.length === 0 && fallbackCandidates.length > 0) {
        return { ...data, proposals: fallbackCandidates, isFallback: true };
      }
      return data;
    },
    enabled: Boolean(productId),
    staleTime: 30_000,
    retry: 1,
    placeholderData: { proposals: [], approved_candidate: null },
    onError: () => toast.error("خطا در بارگذاری پیشنهادها"),
  });
}

export default function ProductRow({ item }) {
  const product = item.product;
  const fallbackCandidates = item.candidates || [];
  const [modalOpen, setModalOpen] = useState(false);
  const [modalCandidate, setModalCandidate] = useState(null);
  const [processingId, setProcessingId] = useState(null);
  const [sourceFilter, setSourceFilter] = useState("all");  // بهبود: فیلتر محلی منبع

  const { data, isLoading, refetch, isError } = useCandidates(product.id, fallbackCandidates);

  let candidates = data?.proposals || [];
  const approvedCandidate = data?.approved_candidate || null;
  const isFallback = data?.isFallback || false;

  // فیلتر محلی بر اساس منبع
  if (sourceFilter !== "all") {
    candidates = candidates.filter(c => c.source.toLowerCase() === sourceFilter);
  }

  const ordered = candidates.map((_, i) => i);

  // --- mutations ---
  const approveMutation = useMutation({
    mutationFn: async ({ candidate, extra_percent }) => {
      setProcessingId(candidate.source_ref || candidate.source);
      const payload = extra_percent ? { extra_percent } : {};
      const { data } = await axios.post(
        `/price-review/candidates/${candidate.id}/approve/`,
        payload
      );
      return data;
    },
    onSuccess: async () => {
      toast.success("تأیید شد.");
      setProcessingId(null);
      await refetch();
    },
    onError: () => {
      toast.error("خطا در ثبت تأیید");
      setProcessingId(null);
    },
  });

  const clearApprovalMutation = useMutation({
    mutationFn: async ({ product_id }) => {
      setProcessingId(product_id);
      const { data } = await axios.post(
        `/price-review/products/${product_id}/clear-approval/`
      );
      return data;
    },
    onSuccess: async () => {
      toast.success("تأیید لغو شد.");
      setProcessingId(null);
      await refetch();
    },
    onError: () => {
      toast.error("خطا در لغو تأیید");
      setProcessingId(null);
    },
  });

  // --- رندر با بهبود: فیلتر منبع و پیام fallback ---
  if (isError) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 shadow mb-4 p-4 text-sm text-red-600 flex items-center gap-2 animate-fade-in">
        <AlertCircle className="w-5 h-5" />
        خطا در بارگذاری پیشنهادها - دوباره امتحان کنید.
        <button
          onClick={refetch}
          className="text-blue-600 underline ml-auto hover:text-blue-800"
        >
          retry
        </button>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="rounded-xl border border-gray-200 bg-white shadow mb-4 p-4 text-sm text-gray-500 flex items-center gap-2 animate-pulse">
        <div className="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
        در حال بارگذاری پیشنهادها…
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-gray-200 bg-white shadow-lg mb-4 transition-all duration-300 hover:shadow-xl hover:scale-[1.01]">
      {/* هدر محصول */}
      <div className="p-4 flex items-center justify-between gap-3 md:flex-row flex-col">
        <div className="flex items-center gap-3 min-w-0 w-full">
          <div className="w-12 h-12 rounded-lg bg-gray-100 overflow-hidden flex-shrink-0">
            {product.image_url && (
              <img
                src={product.image_url}
                alt={product.name}
                className="w-full h-full object-cover transition-transform duration-300 hover:scale-105"
              />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div
              className="text-base font-semibold text-gray-800 truncate cursor-pointer hover:text-blue-600 transition-colors"
              title={product.name}
              onClick={() => console.log("Open product detail:", product.id)}
            >
              {product.name}
            </div>
            <div className="text-sm text-gray-500 flex items-center gap-2">
              <span>{product.site_name}</span>
              {product.important_for_us && (
                <span className="text-blue-600 text-xs font-medium px-2 py-0.5 bg-blue-100 rounded">
                  سایت مهم
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="text-right md:mt-0 mt-2">
          <div className="text-sm text-gray-600">قیمت فعلی</div>
          <div className="font-semibold text-gray-900">
            {product.price != null
              ? `${Number(product.price).toLocaleString("fa-IR")} تومان`
              : "بدون قیمت"}
          </div>
        </div>
      </div>

      {/* بخش فیلتر منبع */}
      <div className="px-4 py-2 border-t border-gray-200 flex items-center gap-2 text-xs">
        <span className="text-gray-600">نمایش:</span>
        <button
          onClick={() => setSourceFilter("all")}
          className={`px-3 py-1 rounded-full ${sourceFilter === "all" ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}
        >
          همه
        </button>
        <button
          onClick={() => setSourceFilter("coworker")}
          className={`px-3 py-1 rounded-full ${sourceFilter === "coworker" ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}
        >
          همکار
        </button>
        <button
          onClick={() => setSourceFilter("torob")}
          className={`px-3 py-1 rounded-full ${sourceFilter === "torob" ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}
        >
          ترب
        </button>
        <button
          onClick={() => setSourceFilter("scraper")}
          className={`px-3 py-1 rounded-full ${sourceFilter === "scraper" ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}
        >
          اسکرپر
        </button>
      </div>

      {/* جدول پیشنهادها */}
      <div className="px-4 pb-4">
        {candidates.length === 0 ? (
          <div className="text-center text-gray-500 text-sm py-4 border-t border-gray-200">
            هیچ پیشنهادی برای این محصول یافت نشد.
          </div>
        ) : (
          <>
            {isFallback && (
              <div className="text-center text-yellow-600 text-xs py-2 bg-yellow-50 rounded-t-md">
                پیشنهاد همکار موجود نیست - نمایش پیشنهادهای دیگر
              </div>
            )}
            <CompactCandidatesTable
              ordered={ordered}
              candidates={candidates}
              dimmed={Boolean(processingId)}
              approvedCandidate={approvedCandidate}
              processingId={processingId}
              onApprove={(cand) =>
                approveMutation.mutate({
                  candidate: cand,
                })
              }
              onApproveWithDiscount={(cand) => {
                setModalCandidate(cand);
                setModalOpen(true);
              }}
              onClearApproval={(cand) => {
                clearApprovalMutation.mutate({ product_id: product.id });
              }}
            />
          </>
        )}
      </div>

      {/* مودال تخفیف */}
      <DiscountModal
        open={modalOpen}
        basePrice={modalCandidate?.base_price || modalCandidate?.final_price}
        candidate={modalCandidate}
        onClose={() => setModalOpen(false)}
        onConfirm={({ extra_percent }) => {
          if (!modalCandidate) return;
          approveMutation.mutate({
            candidate: { ...modalCandidate },
            extra_percent,
          });
          setModalOpen(false);
        }}
      />
    </div>
  );
}