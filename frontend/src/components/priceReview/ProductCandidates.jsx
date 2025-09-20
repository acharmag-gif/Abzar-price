import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  approveCandidate,
  invalidateCandidate,
  validateCandidate,
  clearApproval,
} from "./api";
import CandidateCard from "./CandidateCard";

export default function ProductCandidates({ productId, candidates }) {
  const queryClient = useQueryClient();

  const approve = useMutation({
    mutationFn: approveCandidate,
    onSuccess: () => queryClient.invalidateQueries(["products"]),
  });

  const invalidate = useMutation({
    mutationFn: invalidateCandidate,
    onSuccess: () => queryClient.invalidateQueries(["products"]),
  });

  const validate = useMutation({
    mutationFn: validateCandidate,
    onSuccess: () => queryClient.invalidateQueries(["products"]),
  });

  const clear = useMutation({
    mutationFn: () => clearApproval(productId),
    onSuccess: () => queryClient.invalidateQueries(["products"]),
  });

  if (!candidates || candidates.length === 0) {
    return <p className="text-sm text-gray-500">هیچ پیشنهادی موجود نیست.</p>;
  }

  return (
    <div className="space-y-3">
      <div className="flex justify-between items-center">
        <h4 className="font-bold">پیشنهادها</h4>
        <button
          onClick={() => clear.mutate()}
          className="text-xs bg-gray-200 px-2 py-1 rounded"
        >
          پاک کردن تایید
        </button>
      </div>

      {candidates.map((cand, idx) => (
        <CandidateCard
          key={idx}
          candidate={cand}
          onApprove={() => approve.mutate(cand.id)}
          onInvalidate={() => invalidate.mutate(cand.id)}
          onValidate={() => validate.mutate(cand.id)}
        />
      ))}
    </div>
  );
}
