// -*- coding: utf-8 -*-
// src/components/dashboard/admin/modals/RejectPendingModal.jsx
import React, { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import { getDraft, setDraft, subscribeDraft } from "./pendingDraftStore";
// اگر دوست داری برای ورودی‌ها از InputField استفاده کنی:
// import InputField from "../../microComponnet/InputField";

export default function RejectPendingModal({ row, onClose, onConfirm }) {
  if (!row) return null;
  const pendingId = row.id ?? row.pk;
  const refName = row?.reference?.name ?? "-";

  const draftInit = useMemo(() => getDraft(pendingId), [pendingId]);
  const [note, setNote] = useState(draftInit?.note ?? "");

  useEffect(() => {
    return subscribeDraft(pendingId, (next) => {
      if (!next) return;
      if (Object.prototype.hasOwnProperty.call(next, "note")) {
        setNote(next.note ?? "");
      }
    });
  }, [pendingId]);

  const handleSubmit = (e) => {
    e.preventDefault();
    onConfirm?.({ note: note?.trim() || "" });
  };

  return (
    <div
      id="reject-backdrop"
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      onClick={(e) => e.target.id === "reject-backdrop" && onClose?.()}
    >
      <div className="bg-white rounded-2xl shadow-xl p-6 w-full max-w-lg space-y-6" dir="rtl">
        {/* Header */}
        <div className="flex justify-between items-center pb-3">
          <h2 className="text-xl font-bold">رد تغییر قیمت</h2>
          <button onClick={onClose} aria-label="close">
            <X className="w-6 h-6 text-gray-500 hover:text-gray-800" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="text-sm text-gray-700">
            آیا مطمئن هستید می‌خواهید تغییر مربوط به
            <span className="font-semibold"> «{refName}» </span>
            را <span className="font-bold text-red-600">رد</span> کنید؟
          </div>



          {/* Footer (buttons right) */}
          <div className="flex justify-end gap-3 pt-2">
            <button type="submit" className="px-5 py-2 rounded-lg text-white bg-red-600 hover:bg-red-700">
              رد تغییر
            </button>
            <button type="button" className="px-5 py-2 rounded-lg border" onClick={onClose}>
              انصراف
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
