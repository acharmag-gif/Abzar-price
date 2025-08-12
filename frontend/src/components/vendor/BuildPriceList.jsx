import React, { useCallback, useEffect, useMemo, useState } from "react";
import axios from "../../utils/axiosInstance";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import DatePicker from "react-multi-date-picker";
import TimePicker from "react-multi-date-picker/plugins/time_picker";
import persian from "react-date-object/calendars/persian";
import persian_fa from "react-date-object/locales/persian_fa";
import { toast } from "react-hot-toast";
import { Calendar, Search } from "lucide-react";
import { motion } from "framer-motion";

const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };
const btnHover = { whileHover: { y: -1, scale: 1.02 }, whileTap: { scale: 0.98 } };
const rowVariants = { hidden: { opacity: 0, y: 6 }, show: (i) => ({ opacity: 1, y: 0, transition: { delay: i * 0.015 } }) };

function clearAllPricelistEdits() {
  try {
    // حذف همه کلیدهای مرتبط با ویرایش‌های لیست قیمت
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k && k.startsWith("pricelist_edits_")) {
        localStorage.removeItem(k);
      }
    }
  } catch {}
}

export default function BuildPriceList({ vendorId, isAdmin, pricelist, onBack, onSaved }) {
  const qc = useQueryClient();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expireJalali, setExpireJalali] = useState(null);
  const [searchText, setSearchText] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  const filteredProducts = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) =>
      [p.name || "", p.brand || "", String(p.id || ""), p.category || ""].join(" ").toLowerCase().includes(q)
    );
  }, [products, searchText]);

  const totalPages = useMemo(() => Math.max(1, Math.ceil((filteredProducts.length || 0) / pageSize)), [filteredProducts.length, pageSize]);
  const pageItems = useMemo(() => filteredProducts.slice((page - 1) * pageSize, (page - 1) * pageSize + pageSize), [filteredProducts, page, pageSize]);

  useEffect(() => { setPage(1); }, [searchText, vendorId, isAdmin]);
  useEffect(() => { if (page > totalPages) setPage(totalPages); }, [page, totalPages]);

  const LS_KEY = useMemo(() => {
    const tag = isAdmin && vendorId !== "self" && Number.isFinite(Number(vendorId)) ? `vendor_${Number(vendorId)}` : "self";
    const suffix = pricelist?.id ? `_pl_${pricelist.id}` : `_pl_new`;
    return `pricelist_edits_${tag}${suffix}`;
  }, [vendorId, isAdmin, pricelist?.id]);

  const [edits, setEdits] = useState(() => {
    try { const raw = localStorage.getItem(LS_KEY); if (raw) return JSON.parse(raw); } catch {}
    const seed = {};
    if (pricelist?.items?.length) {
      for (const it of pricelist.items) {
        const rpId = it.reference_product?.id;
        if (rpId) seed[rpId] = { price: it.price ?? "", discount: it.discount_percent ?? "" };
      }
    }
    return seed;
  });

  useEffect(() => { localStorage.setItem(LS_KEY, JSON.stringify(edits)); }, [edits, LS_KEY]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        if (isAdmin && !Number.isFinite(Number(vendorId)) && vendorId !== "self") {
          setProducts([]);
          return;
        }
        const params = new URLSearchParams();
        if (isAdmin && Number.isFinite(Number(vendorId)) && vendorId !== "self") {
          params.set("vendor_id", String(Number(vendorId)));
        }
        const url = params.toString() ? `/vendor-selected-products/?${params.toString()}` : `/vendor-selected-products/`;

        const { data } = await axios.get(url);
        if (cancelled) return;
        const refs = (Array.isArray(data) ? data : []).map((r) => r.reference_product).filter(Boolean);
        setProducts(refs);
        if (refs.length === 0 && onBack) onBack();
      } catch {
        setProducts([]);
        toast.error("دریافت محصولات انتخاب شده ناموفق بود");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [vendorId, isAdmin, onBack]);

  useEffect(() => {
    const ids = new Set((products || []).map((p) => Number(p.id)));
    setEdits((prev) => {
      const next = {};
      for (const [id, val] of Object.entries(prev)) if (ids.has(Number(id))) next[id] = val;
      localStorage.setItem(LS_KEY, JSON.stringify(next));
      return next;
    });
  }, [products, LS_KEY]);

  const setField = useCallback((id, field, value) => {
    setEdits((prev) => ({ ...prev, [id]: { ...prev[id], [field]: value } }));
  }, []);

  const mutation = useMutation({
    mutationFn: async (payload) => {
      if (pricelist?.id) return axios.put(`/pricelistsvendor/${pricelist.id}/`, payload);
      return axios.post("/pricelistsvendor/", payload);
    },
    onSuccess: () => {
      qc.invalidateQueries();
      toast.success(pricelist?.id ? "لیست ویرایش شد" : "لیست ساخته شد");
      onSaved && onSaved();               // PriceListFlow بعدش میره view
      setExpireJalali(null);
      setEdits({});
      // پاکسازی کامل localStorage مرتبط
      try { localStorage.removeItem(LS_KEY); } catch {}
      clearAllPricelistEdits();
    },
    onError: (e) => {
      const msg = typeof e?.response?.data === "object" ? JSON.stringify(e.response.data) : e?.response?.data || e.message;
      toast.error(msg || "ثبت ناموفق بود");
    },
  });

  const handleSubmit = useCallback(() => {
    const allowed = new Set((products || []).map((p) => Number(p.id)));
    const items = Object.entries(edits)
      .filter(([id]) => allowed.has(Number(id)))
      .map(([id, v]) => ({ reference_product_id: Number(id), price: num(v?.price), discount_percent: num(v?.discount) }))
      .filter((it) => it.price > 0);

    if (!items.length) { toast("برای حداقل یک محصول قیمت وارد کن", { icon: "ℹ️" }); return; }
    if (!expireJalali) { toast("تاریخ انقضا را انتخاب کن", { icon: "🗓️" }); return; }

    const js = expireJalali.toDate();
    const isoUtc = new Date(Date.UTC(js.getFullYear(), js.getMonth(), js.getDate(), js.getHours(), js.getMinutes(), 0)).toISOString();

    const payload = {
      expires_at: isoUtc,
      items,
      ...(isAdmin && vendorId !== "self" && Number.isFinite(Number(vendorId)) ? { vendor_id: Number(vendorId) } : {}),
    };
    mutation.mutate(payload);
  }, [products, edits, expireJalali, isAdmin, vendorId, mutation]);

  return (
    <motion.section initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }} className="space-y-5">
      {/* کنترل‌ها: جستجو + تاریخ + اندازه صفحه */}
      <div className="flex flex-col sm:flex-row gap-2 sm:gap-3 sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 opacity-60" />
            <input className="input input-bordered input-primary input-sm pl-9 w-64" placeholder="جستجو محصول" value={searchText} onChange={(e) => setSearchText(e.target.value)} />
          </div>

          <select className="select select-bordered select-primary select-sm" value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }} title="تعداد آیتم در هر صفحه">
            <option value={10}>10/صفحه</option>
            <option value={20}>20/صفحه</option>
            <option value={50}>50/صفحه</option>
          </select>
        </div>

        <DatePicker
          value={expireJalali}
          onChange={(date) => setExpireJalali(date)}
          calendar={persian}
          locale={persian_fa}
          format="YYYY/MM/DD HH:mm"
          calendarPosition="bottom-right"
          plugins={[<TimePicker key="tp" position="bottom" hideSeconds />]}
          editable={false}
          portal
          render={(value, openCalendar) => (
            <button className="btn btn-outline btn-primary btn-sm w-64 flex justify-between" onClick={openCalendar} type="button" title="انتخاب تاریخ انقضا">
              {expireJalali ? expireJalali.format("YYYY/MM/DD HH:mm") : "تاریخ انقضا"}
              <Calendar className="h-4 w-4" />
            </button>
          )}
        />
      </div>

      <div className="rounded-xl bg-white shadow-md border overflow-hidden">
        {loading ? (
          <div className="p-10 text-center animate-pulse">در حال بارگذاری...</div>
        ) : filteredProducts.length === 0 ? (
          <div className="p-10 text-center opacity-70">محصولی برای قیمت گذاری نیست</div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="table table-zebra">
                <thead className="sticky top-0 bg-white/95 backdrop-blur z-20">
                  <tr className="text-sm text-primary">
                    <th className="w-20 text-right">ID</th>
                    <th className="text-right">نام محصول</th>
                    <th className="w-40 text-right">قیمت</th>
                    <th className="w-32 text-right">تخفیف ٪</th>
                    <th className="w-36 text-right">نهایی</th>
                    <th className="w-16"></th>
                  </tr>
                </thead>
                <tbody>
                  {pageItems.map((p, index) => {
                    const price = num(edits[p.id]?.price);
                    const disc = Math.min(100, Math.max(0, num(edits[p.id]?.discount)));
                    const final = price > 0 ? Math.max(0, price - (disc / 100) * price) : 0;
                    return (
                      <motion.tr key={p.id} custom={index} variants={rowVariants} initial="hidden" animate="show" className="align-middle hover:bg-primary/5" layout>
                        <td className="text-right">{p.id}</td>
                        <td className="text-right">
                          <div className="flex flex-col">
                            <span className="font-medium">{p.name || "بدون عنوان"}</span>
                            <span className="text-xs opacity-60">{p.brand || p.category || ""}</span>
                          </div>
                        </td>
                        <td>
                          <input type="number" min="0" className="input input-bordered input-sm input-primary w-full text-right" value={edits[p.id]?.price ?? ""} onChange={(e) => setField(p.id, "price", e.target.value)} placeholder="0" />
                        </td>
                        <td>
                          <input type="number" min="0" max="100" className="input input-bordered input-sm input-primary w-full text-right" value={edits[p.id]?.discount ?? ""} onChange={(e) => setField(p.id, "discount", e.target.value)} placeholder="0" />
                        </td>
                        <td className="text-right font-bold tabular-nums text-primary">{price > 0 ? final.toFixed(2) : "—"}</td>
                        <td className="text-right">
                          {(edits[p.id]?.price || edits[p.id]?.discount) && (
                            <motion.button {...btnHover} className="btn btn-ghost btn-xs text-error" onClick={() => setEdits((prev) => ({ ...prev, [p.id]: {} }))}>
                              پاک
                            </motion.button>
                          )}
                        </td>
                      </motion.tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-center gap-3 p-3 border-t bg-base-50">
              <button className="btn btn-sm btn-outline btn-primary" disabled={page === 1} onClick={() => setPage((p) => Math.max(1, p - 1))} aria-label="قبلی">«</button>
              <button className="btn btn-sm btn-disabled cursor-default">{`صفحه ${page} از ${totalPages}`}</button>
              <button className="btn btn-sm btn-outline btn-primary" disabled={page === totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} aria-label="بعدی">»</button>
              <div className="text-xs opacity-70">{filteredProducts.length ? `${filteredProducts.length} مورد` : ""}</div>
            </div>
          </>
        )}
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <motion.button {...btnHover} className={`btn btn-primary ${mutation.isPending ? "btn-disabled" : ""}`} onClick={handleSubmit}>
          {mutation.isPending ? "در حال ذخیره..." : pricelist?.id ? "ذخیره تغییرات" : "ثبت لیست"}
        </motion.button>
        <motion.button {...btnHover} className="btn btn-outline" onClick={onBack}>برگشت</motion.button>
      </div>
    </motion.section>
  );
}
