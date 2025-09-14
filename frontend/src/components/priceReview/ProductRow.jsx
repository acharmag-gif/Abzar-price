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
    mutationFn: async ({ candidate }) => {
      setProcessingId(candidate.source_ref || candidate.source);
      const { data } = await axios.post(
        `/price-review/candidates/${candidate.id}/approve/`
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

  const product = item.product;
  const candidates = item.candidates || [];
  const ordered = (
    item.suggested_order && item.suggested_order.length > 0
      ? [...item.suggested_order]
      : candidates.map((_, i) => i)
  ).sort((a, b) => {
    const priceA = Number(candidates[a]?.final_price || 0);
    const priceB = Number(candidates[b]?.final_price || 0);
    return priceB - priceA;
  });

  const approvedCandidate = item.approved_candidate || null;

  return (
    <div className="rounded-xl border border-gray-200 bg-white shadow-lg mb-4 transition-all duration-300 hover:shadow-xl">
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
              candidate: cand,
            })
          }
          onApproveWithDiscount={(cand) => {
            setModalCandidate(cand);
            setModalOpen(true);
          }}
          onClearApproval={(cand) =>
            clearApprovalMutation.mutate({ product_id: product.id })
          }
        />
      </div>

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
