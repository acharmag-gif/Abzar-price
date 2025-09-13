import React, { useMemo, useState, useEffect } from "react";
import { Percent, X } from "lucide-react";

export default function DiscountModal({ open, onClose, onConfirm, basePrice, candidate }) {
  const [percent, setPercent] = useState(0);
  const [changeType, setChangeType] = useState("decrease");
  const [error, setError] = useState("");
  const safeBase = Number(basePrice || 0);

  const final = useMemo(() => {
    const p = Number(percent) || 0;
    const effectivePercent = changeType === "decrease" ? -p : p;
    const f = Math.round(safeBase * (1 + effectivePercent / 100));
    return f > 0 ? f : 0;
  }, [percent, changeType, safeBase]);

  useEffect(() => {
    if (open) {
      setPercent(0);
      setChangeType("decrease");
      setError("");
    }
  }, [open]);

  const handlePercentChange = (e) => {
    const value = e.target.value;
    if (/^\d*\.?\d*$/.test(value)) setPercent(value);
  };

  const handleConfirm = () => {
    if (final <= 0) {
      setError("قیمت نهایی باید مثبت باشد");
      return;
    }
    onConfirm({
      extra_percent: changeType === "decrease" ? -Number(percent) : Number(percent),
      source: candidate?.source || "manual",
      source_ref: candidate?.source_ref || null,
    });
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={(e) => e.target.className.includes("fixed") && onClose()}
    >
      <div className="bg-white rounded-2xl shadow-xl p-6 w-full max-w-md md:max-w-lg space-y-6">
        <div className="flex justify-between items-center">
          <h2 className="text-lg md:text-xl font-bold">تأیید با درصد</h2>
          <button onClick={onClose} aria-label="close">
            <X className="w-5 h-5 md:w-6 md:h-6 text-gray-500 hover:text-gray-800" />
          </button>
        </div>
        <div className="space-y-4">
          <div className="p-4 rounded-lg bg-gray-50 space-y-4">
            <div className="flex justify-between text-sm md:text-base">
              <span className="text-gray-500">قیمت مبنا</span>
              <span className="font-medium">{safeBase.toLocaleString()} تومان</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="text-sm text-gray-700">نوع تغییر</span>
                <select
                  value={changeType}
                  onChange={(e) => setChangeType(e.target.value)}
                  className="w-full px-3 py-2 mt-1 text-sm border border-gray-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-200"
                >
                  <option value="decrease">کاهش</option>
                  <option value="increase">افزایش</option>
                </select>
              </label>
              <label className="block">
                <span className="flex items-center gap-1 text-sm text-gray-700">
                  درصد تغییر <Percent size={16} />
                </span>
                <input
                  type="number"
                  step="0.1"
                  value={percent}
                  onChange={handlePercentChange}
                  className="w-full px-3 py-2 mt-1 text-sm border border-gray-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-200"
                  placeholder="مثلا 10"
                  min="0"
                />
              </label>
            </div>
            <div className="flex justify-between text-sm md:text-base">
              <span className="text-gray-500">قیمت نهایی</span>
              <span className="font-medium">{final.toLocaleString()} تومان</span>
            </div>
            <p className="text-xs text-gray-400">
              درصد را به‌صورت عدد مثبت وارد کنید (مثلا 10 برای{" "}
              {changeType === "decrease" ? "کاهش 10%" : "افزایش 10%"} )
            </p>
          </div>
          {error && (
            <div className="text-red-700 p-3 rounded border border-red-200 bg-red-50 text-sm">
              {error}
            </div>
          )}
          <div className="flex justify-end gap-3">
            <button
              onClick={onClose}
              className="px-5 py-2 rounded-lg border border-gray-200 text-sm hover:bg-gray-50"
            >
              انصراف
            </button>
            <button
              onClick={handleConfirm}
              className="px-5 py-2 rounded-lg bg-blue-600 text-white text-sm hover:bg-blue-700"
            >
              تأیید
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

