import React, { useEffect, useMemo, useState, useCallback } from "react";
import { motion } from "framer-motion";

function isExpired(expires_at) {
  if (!expires_at) return false;
  const t = new Date(expires_at).getTime();
  return Number.isFinite(t) ? t < Date.now() : false;
}

const btnHover = { whileHover: { y: -1, scale: 1.02 }, whileTap: { scale: 0.98 } };
const rowVariants = {
  hidden: { opacity: 0, y: 6 },
  show: (i) => ({ opacity: 1, y: 0, transition: { delay: i * 0.015, duration: 0.25 } }),
  exit: { opacity: 0, y: -6, transition: { duration: 0.2 } },
};

export default function ViewPriceList({ vendorId, isAdmin, pricelist, onEdit, onGoSelect }) {
  const expired = useMemo(() => isExpired(pricelist?.expires_at), [pricelist]);

  // صفحه‌بندی محلی
  const [page, setPage] = useState(1);
  const pageSize = 20;
  const items = Array.isArray(pricelist?.items) ? pricelist.items : [];
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const pageItems = useMemo(() => items.slice((page - 1) * pageSize, page * pageSize), [items, page]);

  useEffect(() => { setPage(1); }, [pricelist?.id]);

  return (
    <motion.section key="view-price-list" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -14 }} transition={{ duration: 0.35 }} className="space-y-4">
      {/* نوار اطلاعات و اکشن‌ها */}
      <div className={`rounded-xl border p-4 shadow-md ${expired ? "bg-amber-50 border-amber-200" : "bg-white"}`}>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="text-sm opacity-70 flex flex-wrap gap-x-4 gap-y-1">
            <span>تعداد اقلام: {items.length}</span>
            {pricelist?.expires_at && <span>انقضا: {new Date(pricelist.expires_at).toLocaleString("fa-IR")}</span>}
            {isAdmin && vendorId !== "self" ? <span className="opacity-60">vendor #{vendorId}</span> : null}
          </div>
          <div className="flex gap-2">
            <motion.button {...btnHover} className="btn btn-primary btn-sm" onClick={onEdit}>ویرایش</motion.button>
            <motion.button {...btnHover} className="btn btn-outline btn-sm" onClick={onGoSelect}>انتخاب محصولات</motion.button>
          </div>
        </div>
      </div>

      {/* جدول با صفحه‌بندی */}
      <div className="rounded-xl border bg-white shadow-md overflow-x-auto">
        <table className="table table-zebra">
          <thead className="sticky top-0 bg-white/95 backdrop-blur z-10">
            <tr className="text-sm text-primary">
              <th className="text-right">نام محصول</th>
              <th className="w-28 text-right">قیمت</th>
              <th className="w-24 text-right">تخفیف ٪</th>
              <th className="w-28 text-right">نهایی</th>
            </tr>
          </thead>
          <tbody>
            {pageItems.map((it, index) => (
              <motion.tr key={it.id} custom={index} variants={rowVariants} initial="hidden" animate="show" exit="exit" className="align-middle hover:bg-primary/5" layout>
                <td className="text-right font-medium">{it.reference_product?.name || "—"}</td>
                <td className="text-right tabular-nums">{it.price ?? "—"}</td>
                <td className="text-right tabular-nums">{it.discount_percent ?? 0}</td>
                <td className="text-right font-bold tabular-nums text-primary">{it.final_price ?? "—"}</td>
              </motion.tr>
            ))}
            {items.length === 0 && (
              <tr>
                <td colSpan={4} className="p-6 text-center opacity-70">آیتمی ثبت نشده</td>
              </tr>
            )}
          </tbody>
        </table>

        {items.length > 0 && (
          <div className="flex items-center justify-center gap-3 p-3 border-t bg-base-50">
            <button className="btn btn-sm btn-outline btn-primary" disabled={page === 1} onClick={() => setPage((p) => Math.max(1, p - 1))} aria-label="قبلی">«</button>
            <button className="btn btn-sm btn-disabled cursor-default">{`صفحه ${page} از ${totalPages}`}</button>
            <button className="btn btn-sm btn-outline btn-primary" disabled={page === totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} aria-label="بعدی">»</button>
          </div>
        )}
      </div>
    </motion.section>
  );
}
