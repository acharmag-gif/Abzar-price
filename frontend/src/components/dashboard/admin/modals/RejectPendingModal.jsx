// -*- coding: utf-8 -*-
// src/components/admin/modals/RejectPendingModal.jsx
import React from "react";
import { X } from "lucide-react";

/* ---------- local helpers ---------- */
const nf = (n) => {
  if (n == null || n === "") return "-";
  const num = Number(n);
  if (!Number.isFinite(num)) return String(n);
  try { return num.toLocaleString("fa-IR"); }
  catch { try { return num.toLocaleString("fa"); } catch { return num.toLocaleString(); } }
};
const q0 = (v) => (v == null || v === "") ? null : Math.round(Number(v));

function pickPrevPrice(r){
  const cands = [
    r.price_from, r.final_price_from, r.old_price, r.prev_price,
    r.previous_price, r.previous_final_price,
    r.reference?.last_applied_price, r.reference?.final_price, r.reference?.price,
  ];
  for (const v of cands){
    const n = Number(v);
    if (Number.isFinite(n) && n >= 0) return n;
  }
  return null;
}
function pickCandidateNewPrice(r){
  const cands = [r.price, r.final_price, r.sale_price, r.regular_price];
  for (const v of cands){
    const n = Number(v);
    if (Number.isFinite(n) && n >= 0) return n;
  }
  return null;
}

export default function RejectPendingModal({ row, onClose, onConfirm }) {
  if (!row) return null;

  const prev = pickPrevPrice(row);
  const initRegular = q0(row?.regular_price) ?? q0(row?.price) ?? 0;
  const partnerBase = q0(pickCandidateNewPrice(row)) ?? 0;
  const initAvail = typeof row?.is_available === "boolean" ? row.is_available : true;

  const [manual, setManual] = React.useState(false);
  const [regular, setRegular] = React.useState(initRegular || partnerBase);
  const [discount, setDiscount] = React.useState(0); // منفی مجاز
  const [sale, setSale] = React.useState(partnerBase);
  const [inStock, setInStock] = React.useState(initAvail);
  const [saving, setSaving] = React.useState(false);

  const [confirmOOSOpen, setConfirmOOSOpen] = React.useState(false);

  const onChangeDiscount = (v) => {
    const d = Number(v);
    if (!Number.isFinite(d)) return;
    setDiscount(d);
    const r = Math.max(0, Number(regular) || 0);
    const nextSale = Math.max(0, Math.round(r * (1 - d / 100)));
    setSale(nextSale);
  };
  const onChangeSale = (v) => {
    const s = Math.max(0, Math.round(Number(v) || 0));
    setSale(s);
    const r = Math.max(0, Number(regular) || 0);
    if (r > 0) {
      const d = ((r - s) / r) * 100;
      setDiscount(Math.round(d * 100) / 100);
    } else {
      setDiscount(0);
    }
  };
  const onChangeRegular = (v) => {
    const r = Math.max(0, Math.round(Number(v) || 0));
    setRegular(r);
    const nextSale = Math.max(0, Math.round(r * (1 - (Number(discount) || 0) / 100)));
    setSale(nextSale);
  };

  const buildOverride = () => {
    const rp = Math.max(0, Number(regular) || 0);
    const sp = Math.max(0, Number(sale) || 0);
    return {
      manual_apply: true,
      regular_price: rp,
      discount_percent: Number(discount) || 0,
      price: sp,
      sale_price: sp,
      in_stock: !!inStock,
    };
  };

  const validate = () => {
    const rp = Math.max(0, Number(regular) || 0);
    const sp = Math.max(0, Number(sale) || 0);
    return Number.isFinite(rp) && Number.isFinite(sp);
  };

  const trySubmit = (e) => {
    e?.preventDefault?.();
    if (saving) return;

    if (!manual) {
      setSaving(true);
      try { onConfirm?.({}); } finally { setSaving(false); }
      return;
    }

    if (!validate()) return;

    if (!inStock) {
      setConfirmOOSOpen(true);
      return;
    }

    setSaving(true);
    try { onConfirm?.({ override: buildOverride() }); }
    finally { setSaving(false); }
  };

  const confirmOOS = () => {
    setSaving(true);
    try { onConfirm?.({ override: buildOverride() }); }
    finally {
      setSaving(false);
      setConfirmOOSOpen(false);
    }
  };

  const editAgain = () => setConfirmOOSOpen(false);

  return (
    <>
      {/* Modal: main */}
      <div
        id="reject-modal-backdrop"
        className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
        onClick={(e) => e.target.id === "reject-modal-backdrop" && onClose?.()}
      >
        <div className="bg-white rounded-2xl shadow-xl p-6 w-full max-w-lg space-y-6" dir="rtl">
          <div className="flex justify-between items-center pb-1">
            <h2 className="text-xl font-bold">رد آیتم</h2>
            <button onClick={onClose} aria-label="close">
              <X className="w-6 h-6 text-gray-500 hover:text-gray-800" />
            </button>
          </div>

          <form onSubmit={trySubmit} className="space-y-4">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                className="checkbox checkbox-sm"
                checked={manual}
                onChange={(e) => setManual(e.target.checked)}
              />
              <span className="text-sm">اعمال دستی (قیمت/وضعیت)</span>
            </label>

            <fieldset className={manual ? "grid gap-3" : "grid gap-3 opacity-50 pointer-events-none"}>
              <label className="form-control">
                <span className="label-text text-xs">قیمت (regular)</span>
                <input
                  type="number" min="0"
                  className="input input-bordered input-sm"
                  value={regular}
                  onChange={(e) => onChangeRegular(e.target.value)}
                  placeholder="مثلاً 120000"
                />
              </label>

              <label className="form-control">
                <span className="label-text text-xs">تخفیف (٪ — منفی مجاز)</span>
                <input
                  type="number" step="0.01"
                  className="input input-bordered input-sm"
                  value={discount}
                  onChange={(e) => onChangeDiscount(e.target.value)}
                  placeholder="مثلاً 10 یا -5"
                />
              </label>

              <label className="form-control">
                <span className="label-text text-xs">قیمت فروش (نهایی)</span>
                <input
                  type="number" min="0"
                  className="input input-bordered input-sm"
                  value={sale}
                  onChange={(e) => onChangeSale(e.target.value)}
                  placeholder="مثلاً 100000"
                />
              </label>

              <div className="form-control">
                <span className="label-text text-xs mb-1">وضعیت</span>
                <div className="join">
                  <button
                    type="button"
                    className={`join-item btn btn-xs ${inStock ? "btn-primary" : "btn-outline"}`}
                    onClick={() => setInStock(true)}
                  >
                    موجود
                  </button>
                  <button
                    type="button"
                    className={`join-item btn btn-xs ${!inStock ? "btn-primary" : "btn-outline"}`}
                    onClick={() => setInStock(false)}
                  >
                    ناموجود
                  </button>
                </div>
              </div>
            </fieldset>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="submit"
                className={`px-5 py-2 rounded-lg text-white ${saving ? "bg-rose-400" : "bg-rose-600 hover:bg-rose-700"}`}
                disabled={saving}
              >
                {saving ? "در حال اعمال..." : (manual ? "رد و اعمال دستی" : "رد آیتم")}
              </button>
              <button type="button" className="px-5 py-2 rounded-lg border" onClick={onClose} disabled={saving}>
                بستن
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Modal: confirm OOS */}
      {confirmOOSOpen && (
        <div
          id="reject-oos-confirm"
          className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-4"
          onClick={(e) => e.target.id === "reject-oos-confirm" && setConfirmOOSOpen(false)}
        >
          <div className="bg-white rounded-2xl shadow-xl p-6 w-full max-w-md space-y-4" dir="rtl">
            <h3 className="text-lg font-bold">تأیید ناموجود شدن</h3>
            <div className="text-sm">
              این محصول <b>ناموجود</b> می‌شود.
              {prev != null && (
                <span className="mr-2">
                  قیمت فعلی: <b dir="ltr">{nf(prev)}</b> تومان
                </span>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button className="btn btn-ghost btn-sm" onClick={editAgain}>ویرایش</button>
              <button className="btn btn-primary btn-sm" onClick={confirmOOS} disabled={saving}>
                {saving ? "در حال اعمال..." : "تأیید"}
              </button>
              <button className="btn btn-sm" onClick={() => setConfirmOOSOpen(false)} disabled={saving}>
                انصراف
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
