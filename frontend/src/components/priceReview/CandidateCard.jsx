import clsx from "clsx";

export default function CandidateCard({ candidate, onApprove, onInvalidate, onValidate }) {
  return (
    <div
      className={clsx(
        "p-3 rounded-lg border shadow-sm",
        candidate.is_invalid && "opacity-50 line-through",
        candidate.is_from_selector && "bg-yellow-50"
      )}
    >
      <div className="flex justify-between items-center">
        <div>
          <p className="font-medium">
            {candidate.source_label} – {candidate.extra?.shop || "نامشخص"}
          </p>
          <p className="text-green-600 font-bold">
            {candidate.final_price?.toLocaleString()} تومان
          </p>
          {candidate.status === "approved" && (
            <span className="text-xs text-blue-500">✔ تایید شده</span>
          )}
        </div>
        <div className="flex gap-2">
          {onApprove && (
            <button
              onClick={() => onApprove(candidate.id)}
              className="text-xs bg-blue-500 text-white px-2 py-1 rounded"
            >
              تایید
            </button>
          )}
          {!candidate.is_invalid && onInvalidate && (
            <button
              onClick={() => onInvalidate(candidate.id)}
              className="text-xs bg-red-500 text-white px-2 py-1 rounded"
            >
              نامعتبر
            </button>
          )}
          {candidate.is_invalid && onValidate && (
            <button
              onClick={() => onValidate(candidate.id)}
              className="text-xs bg-gray-500 text-white px-2 py-1 rounded"
            >
              معتبر کن
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
