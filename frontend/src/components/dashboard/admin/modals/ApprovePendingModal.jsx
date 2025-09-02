// -*- coding: utf-8 -*-
// src/components/dashboard/admin/modals/ApprovePendingModal.jsx
import React, { useEffect, useMemo, useState, useCallback } from "react";
import { X, Percent, Tag } from "lucide-react";
import { getDraft, setDraft, subscribeDraft } from "./pendingDraftStore";
// مسیر زیر را با ساختار پروژه خودت هماهنگ کن:
import InputField from "../../../microComponnet/InputField";

/* ----------------------------- helpers ----------------------------- */
const unformatPrice = (str) => str?.toString().replace(/[,٬]/g, "") || "";

const toInt = (val) => {
  const n = parseFloat(unformatPrice(val));
  if (isNaN(n)) return 0;
  return Math.round(n);
};

const clampPercent = (v) => {
  const n = parseFloat(v);
  if (isNaN(n) || n < 0) return 0;
  if (n > 100) return 100;
  return n;
};

const calcDiscountPercent = (regular, sale) => {
  const reg = toInt(regular);
  const sal = toInt(sale);
  if (!reg || isNaN(reg) || isNaN(sal)) return "0";
  const percent = ((reg - sal) / reg) * 100;
  const s = percent.toFixed(2).replace(/\.00$/, "");
  return isFinite(percent) ? s : "0";
};

/* ------------------------------------------------------------------- */

export default function ApprovePendingModal({ row, onClose, onConfirm }) {
  if (!row) return null;
  const pendingId = row.id ?? row.pk;
  const refName = row?.reference?.name ?? "-";

  const draftInit = useMemo(() => getDraft(pendingId), [pendingId]);

  const [regularPriceRaw, setRegularPriceRaw] = useState(
    draftInit?.regular_price ?? (row.regular_price ?? "")
  );
  const [salePriceRaw, setSalePriceRaw] = useState(
    draftInit?.sale_price ?? (row.sale_price ?? "")
  );
  const [discountPercent, setDiscountPercent] = useState(
    draftInit?.discount_percent ?? (row.discount_percent ?? "0")
  );
  const [isAvailable, setIsAvailable] = useState(
    (draftInit?.is_available ?? true) === false ? false : true
  );
  const [note, setNote] = useState(draftInit?.note ?? "");

  // Sync live across modals
  useEffect(() => {
    return subscribeDraft(pendingId, (next) => {
      if (!next) return;
      if (Object.prototype.hasOwnProperty.call(next, "regular_price"))
        setRegularPriceRaw(next.regular_price ?? "");
      if (Object.prototype.hasOwnProperty.call(next, "sale_price"))
        setSalePriceRaw(next.sale_price ?? "");
      if (Object.prototype.hasOwnProperty.call(next, "discount_percent"))
        setDiscountPercent(next.discount_percent ?? "0");
      if (Object.prototype.hasOwnProperty.call(next, "is_available"))
        setIsAvailable(next.is_available ?? true);
      if (Object.prototype.hasOwnProperty.call(next, "note"))
        setNote(next.note ?? "");
    });
  }, [pendingId]);

  /* -------------------------- handlers -------------------------- */

  const handleRegularPriceChange = useCallback((e) => {
    const val = e.target.value.replace(/[,٬]/g, "");
    if (/^\d*$/.test(val)) {
      setRegularPriceRaw(val);
      setDraft(pendingId, { regular_price: val });

      // اگر تخفیف داریم، sale را هم آپدیت کن
      const dp = clampPercent(discountPercent);
      const reg = toInt(val);
      if (reg > 0) {
        const newSale = String(Math.round(reg * (1 - dp / 100)));
        setSalePriceRaw(newSale);
        setDraft(pendingId, { sale_price: newSale });
      }
    }
  }, [pendingId, discountPercent]);

  const handleSalePriceChange = useCallback((e) => {
    const val = e.target.value.replace(/[,٬]/g, "");
    if (/^\d*$/.test(val)) {
      setSalePriceRaw(val);
      setDraft(pendingId, { sale_price: val });

      // درصد تخفیف را از همخوانی reg/sale محاسبه کن
      const newDp = calcDiscountPercent(regularPriceRaw, val || "0");
      setDiscountPercent(newDp);
      setDraft(pendingId, { discount_percent: newDp });
    }
  }, [pendingId, regularPriceRaw]);

  const handleDiscountPercentChange = useCallback((e) => {
    const percentValue = e.target.value;
    const percent = clampPercent(percentValue);
    setDiscountPercent(percentValue);
    setDraft(pendingId, { discount_percent: percentValue });

    const reg = toInt(regularPriceRaw);
    if (reg > 0) {
      const newSale = String(Math.round(reg * (percent >= 0 ? (1 - percent / 100) : 1)));
      setSalePriceRaw(newSale);
      setDraft(pendingId, { sale_price: newSale });
    }
  }, [pendingId, regularPriceRaw]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const body = {
      regular_price: toInt(regularPriceRaw) || null,
      sale_price: salePriceRaw === "" ? null : toInt(salePriceRaw),
      discount_percent: discountPercent === "" ? null : clampPercent(discountPercent),
      is_available: Boolean(isAvailable),
      note: note?.trim() || undefined,
    };
    onConfirm?.(body);
  };

  /* ------------------------------- UI ------------------------------- */

  return (
    <div
      id="approve-backdrop"
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      onClick={(e) => e.target.id === "approve-backdrop" && onClose?.()}
    >
      <div className="bg-white rounded-2xl shadow-xl p-6 w-full max-w-lg space-y-6" dir="rtl">
        {/* Header */}
        <div className="flex justify-between items-center pb-3">
          <h2 className="text-xl font-bold">تأیید و اعمال قیمت</h2>
          <button onClick={onClose} aria-label="close">
            <X className="w-6 h-6 text-gray-500 hover:text-gray-800" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <InputField label="نام محصول" name="ref_name" value={row?.reference?.name || "-"} disabled />

          <div className="p-4 rounded-lg space-y-3 bg-gray-50">
            <InputField
              label="قیمت عادی"
              name="regular_price"
              value={regularPriceRaw}
              onChange={handleRegularPriceChange}
              inputMode="numeric"
              pattern="[0-9]*"
              placeholder="مثلاً 6500000"
            />

            <div className="grid grid-cols-2 gap-3">
              <InputField
                label={<span className="flex items-center gap-1">درصد تخفیف <Percent size={16} /></span>}
                name="discount_percent"
                value={discountPercent}
                onChange={handleDiscountPercentChange}
                type="number"
                min="0"
                max="100"
                step="0.01"
              />
              <InputField
                label={<span className="flex items-center gap-1">قیمت فروش <Tag size={16} /></span>}
                name="sale_price"
                value={salePriceRaw}
                onChange={handleSalePriceChange}
                inputMode="numeric"
                pattern="[0-9]*"
                placeholder="مثلاً 5900000"
              />
            </div>
          </div>

          {/* موجودی */}
          <div className="flex items-center gap-3">
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                className="sr-only peer"
                checked={isAvailable}
                onChange={(e) => {
                  setIsAvailable(e.target.checked);
                  setDraft(pendingId, { is_available: e.target.checked });
                }}
              />
              <div className="w-11 h-6 peer-checked:bg-green-500 bg-gray-300 rounded-full peer transition-all"></div>
              <span className="ml-2">{isAvailable ? "موجود" : "ناموجود"}</span>
            </label>
          </div>

          {/* Footer (buttons right) */}
          <div className="flex justify-end gap-3 pt-2">
            <button type="submit" className="px-5 py-2 rounded-lg text-white bg-green-600 hover:bg-green-700">
              اعمال و تأیید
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
