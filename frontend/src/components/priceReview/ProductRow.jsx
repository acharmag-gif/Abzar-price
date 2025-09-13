// src/components/priceReview/ProductRow.jsx
import React, { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import axios from "../../utils/axiosInstance";
import toast from "react-hot-toast";
import CompactCandidatesTable from "./CompactCandidatesTable";
import DiscountModal from "./DiscountModal";

export default function ProductRow({ item, refetch }) {
  const [modalOpen, setModalOpen] = useState(false);
  const [modalCandidate, setModalCandidate] = useState(null);
  const [processingId, setProcessingId] = useState(null);

  const approveMutation = useMutation({
    mutationFn: async ({ product_id, candidate, extra_percent }) => {
      setProcessingId(candidate.source_ref || candidate.source);
      const body = {
        candidate,
        extra_percent,
        sync_to_site: true, // <- حتماً sync بفرست
      };
      const { data } = await axios.post(
        `/price-review/products/${product_id}/approve/`,
        body
      );
      return data;
    },
    onSuccess: async () => {
      toast.success("تأیید شد.");
      setProcessingId(null);
      await refetch();
    },
    onError: () => {
      toast.error("خطا در ثبت/ارسال");
      setProcessingId(null);
    },
  });

  const rejectMutation = useMutation({
    mutationFn: async ({ product_id, source, source_ref }) => {
      setProcessingId(source_ref || source);
      const { data } = await axios.post(
        `/price-review/products/${product_id}/reject/`,
        { source, source_ref }
      );
      return data;
    },
    onSuccess: async () => {
      toast.success("مورد رد شد.");
      setProcessingId(null);
      await refetch();
    },
    onError: () => {
      toast.error("خطا در رد کردن");
      setProcessingId(null);
    },
  });

  const product = item.product;
  const candidates = item.candidates || [];
  const ordered = [...(item.suggested_order || [])].sort((a, b) => {
    const priceA = Number(candidates[a]?.final_price || 0);
    const priceB = Number(candidates[b]?.final_price || 0);
    return priceB - priceA;
  });
  const approvedCandidate = item.approved_candidate || null;

  const borderByStatus = {
    approved: "border-emerald-200",
    rejected: "border-rose-200",
    pending: "border-gray-200",
  }[item.review_status || "pending"];

  return (
    <div
      className={`rounded-xl ${borderByStatus} bg-white shadow-lg mb-4 transition-all duration-300 hover:shadow-xl`}
    >
      <div className="p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-12 h-12 rounded-lg bg-gray-100 overflow-hidden flex-shrink-0">
            {product.image_url && (
              <img
                src={product.image_url}
                alt={product.name}
                className="w-full h-full object-cover"
              />
            )}
          </div>
          <div className="min-w-0">
            <div
              className="text-base font-semibold text-gray-800 truncate"
              title={product.name}
            >
              {product.name}
            </div>
            <div className="text-sm text-gray-500 flex items-center gap-2">
              <span>{product.site_name}</span>
              {product.important_for_us && (
                <span className="text-blue-600 text-xs font-medium">
                  سایت مهم
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="text-right">
          <div className="text-sm text-gray-600">قیمت فعلی</div>
          <div className="font-semibold text-gray-900">
            {product.price != null
              ? `${Number(product.price).toLocaleString("fa-IR")} تومان`
              : "بدون قیمت"}
          </div>
        </div>
      </div>
      <div className="px-4 pb-4">
        <CompactCandidatesTable
          ordered={ordered}
          candidates={candidates}
          dimmed={Boolean(processingId)}
          approvedCandidate={approvedCandidate}
          processingId={processingId}
          onApprove={(cand) =>
            approveMutation.mutate({
              product_id: product.id,
              candidate: cand,
              extra_percent: 0,
            })
          }
          onApproveWithDiscount={(cand) => {
            setModalCandidate(cand);
            setModalOpen(true);
          }}
          onReject={(cand) =>
            rejectMutation.mutate({
              product_id: product.id,
              source: cand.source,
              source_ref: cand.source_ref || null,
            })
          }
        />
      </div>
      <DiscountModal
        open={modalOpen}
        basePrice={modalCandidate?.base_price || modalCandidate?.final_price}
        candidate={modalCandidate}
        onClose={() => setModalOpen(false)}
        onConfirm={({ extra_percent, source, source_ref }) => {
          if (!modalCandidate) return;
          approveMutation.mutate({
            product_id: product.id,
            candidate: { ...modalCandidate, source, source_ref },
            extra_percent,
            sync_to_site: true, // <- و اینجا هم حتماً sync بفرست
          });
          setModalOpen(false);
        }}
      />
    </div>
  );
}
