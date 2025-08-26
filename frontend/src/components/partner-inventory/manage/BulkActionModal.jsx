// -*- coding: utf-8 -*-
import React from "react";
import { Percent } from "lucide-react";

export default function BulkActionModal({
  open, action, onClose, onConfirm,
  selectedCount, bulkDiscount, setBulkDiscount,
  isSubmitting
}) {
  if (!open) return null;
  return (
    <div className="modal modal-open">
      <div className="modal-box">
        <h3 className="font-bold text-lg mb-2">تأیید عملیات گروهی</h3>
        <p className="mb-3 text-sm">
          {selectedCount.toLocaleString("fa-IR")} ردیف انتخاب شده‌اند.
        </p>

        {action === "apply_company" && (
          <div className="mb-4">
            <label className="label p-0 pb-1"><span className="label-text">درصد تخفیف کلی (اختیاری)</span></label>
            <div className="relative">
              <input
                type="number" inputMode="numeric" placeholder="مثلاً 10"
                className="input input-bordered w-48 pr-10"
                value={bulkDiscount}
                onChange={(e) => setBulkDiscount(e.target.value)}
              />
              <Percent className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-base-content/60" />
            </div>
            <div className="text-xs text-base-content/60 mt-2">
              ردیف‌هایی که قیمت شرکت ندارند نادیده گرفته می‌شوند.
            </div>
          </div>
        )}

        <div className="modal-action">
          <button className="btn" onClick={onClose}>انصراف</button>
          <button className="btn btn-primary" onClick={onConfirm} disabled={selectedCount < 2 || isSubmitting}>تأیید</button>
        </div>
      </div>
    </div>
  );
}
