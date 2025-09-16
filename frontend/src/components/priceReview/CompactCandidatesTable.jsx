// src/components/priceReview/CompactCandidatesTable.jsx
import SourcePill from "./SourcePill";
import SmallBadge from "./SmallBadge";
import { AlertCircle, CheckCircle2, XCircle } from "lucide-react";

export default function CompactCandidatesTable({
  ordered,
  candidates,
  onApprove,
  onApproveWithDiscount,
  onClearApproval,
  dimmed,
  approvedCandidate,
  processingId,
}) {
  return (
    <div
      className={`w-full rounded-xl border border-gray-200 bg-white shadow-lg transition-all duration-300 ${
        dimmed ? "opacity-50 pointer-events-none" : ""  // بهبود: disable interactions when dimmed
      }`}
    >
      <table className="w-full text-sm table-auto">
        <thead>
          <tr className="text-xs text-gray-600 bg-gray-50 border-b border-gray-200">
            <th className="px-4 py-3 text-left font-semibold">منبع</th>
            <th className="px-4 py-3 text-left font-semibold">قیمت</th>
            <th className="px-4 py-3 text-right font-semibold">اقدام</th>
          </tr>
        </thead>
        <tbody>
          {ordered.map((idx) => {
            const c = candidates[idx];
            if (!c || !c.final_price || Number(c.final_price) <= 0) return null;

            const isInvalid = c.review_status === "invalid";
            const isSelected =
              approvedCandidate &&
              approvedCandidate.source === c.source &&
              approvedCandidate.source_ref === c.source_ref;

            const isProcessing = processingId === (c.source_ref || c.source);
            const hasSelector = c.extra?.has_selector;

            return (
              <tr
                key={idx}
                className={`border-t last:border-b transition-colors duration-200 ${
                  isSelected
                    ? "bg-emerald-50 hover:bg-emerald-100"
                    : hasSelector
                    ? "bg-blue-50/50 hover:bg-blue-100/50"
                    : isInvalid
                    ? "bg-rose-50 hover:bg-rose-100"
                    : "bg-white hover:bg-gray-50"
                }`}
              >
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3 flex-wrap">
                    <SourcePill
                      source={c.source}
                      isOurSite={c.extra?.is_our_site}
                      className="text-xs"
                    />
                    <div
                      className="truncate max-w-[200px] md:max-w-[300px]"
                      title={
                        c.extra?.shop || c.extra?.list_title || c.source_label
                      }
                    >
                      <div className="font-medium text-sm text-gray-800">
                        {c.extra?.shop || c.extra?.list_title || c.source_label}
                      </div>
                    </div>
                    {isSelected && (
                      <SmallBadge className="border-emerald-300 bg-emerald-100 text-emerald-700 flex items-center gap-1 text-xs px-2 py-0.5 rounded">
                        <CheckCircle2 className="w-3 h-3" />
                        تأیید شده
                      </SmallBadge>
                    )}
                    {c.price_changed && (
                      <SmallBadge className="border-yellow-300 bg-yellow-100 text-yellow-700 flex items-center gap-1 text-xs px-2 py-0.5 rounded">
                        <AlertCircle className="w-3 h-3" />
                        قیمت تغییر کرده
                      </SmallBadge>
                    )}
                    {hasSelector && (
                      <SmallBadge className="border-blue-300 bg-blue-100 text-blue-700 flex items-center gap-1 text-xs px-2 py-0.5 rounded">
                        <svg
                          className="w-3 h-3"
                          fill="currentColor"
                          viewBox="0 0 20 20"
                        >
                          <path d="M10 2a8 8 0 100 16 8 8 0 000-16zm0 14a6 6 0 110-12 6 6 0 010 12zm0-10a1 1 0 00-1 1v3a1 1 0 002 0V7a1 1 0 00-1-1z" />
                        </svg>
                        مهم (سلکتور)
                      </SmallBadge>
                    )}
                  </div>
                </td>
                <td className="px-4 py-3 font-medium text-gray-900">
                  {Number(c.final_price).toLocaleString("fa-IR")}{" "}
                  <span className="text-xs text-gray-500">تومان</span>
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="flex justify-end gap-2">
                    {isSelected ? (
                      <button
                        disabled={isProcessing}
                        onClick={() => onClearApproval(c)}
                        className={`px-3 py-1 rounded-lg text-xs border border-rose-300 text-rose-600 hover:bg-rose-100 hover:border-rose-400 transition-colors duration-200 flex items-center gap-1 ${
                          isProcessing ? "opacity-50 cursor-wait" : ""
                        }`}
                        title="لغو تأیید"
                      >
                        <XCircle className="w-4 h-4" />
                        {isProcessing ? "در حال پردازش…" : "لغو تأیید"}
                      </button>
                    ) : (
                      <>
                        <button
                          disabled={isProcessing}
                          onClick={() => onApprove(c)}
                          className={`px-3 py-1 rounded-lg text-xs bg-emerald-600 text-white hover:bg-emerald-700 transition-colors duration-200 flex items-center gap-1 ${
                            isProcessing ? "opacity-50 cursor-wait" : ""
                          }`}
                          title="تأیید کاندید"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          {isProcessing ? "…" : "تأیید"}
                        </button>
                        <button
                          disabled={isProcessing}
                          onClick={() => onApproveWithDiscount(c)}
                          className={`px-3 py-1 rounded-lg text-xs border border-gray-300 text-gray-600 hover:bg-blue-50 hover:border-blue-500 hover:text-blue-600 transition-colors duration-200 ${
                            isProcessing ? "opacity-50 cursor-wait" : ""
                          }`}
                          title="تأیید با درصد تخفیف"
                        >
                          درصد
                        </button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}