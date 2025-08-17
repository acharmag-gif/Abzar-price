import React, { useCallback, useEffect, useMemo, useState } from "react";
import axios from "../../utils/axiosInstance";
import { Toaster, toast } from "react-hot-toast";
import DatePicker from "react-multi-date-picker";
import TimePicker from "react-multi-date-picker/plugins/time_picker";
import persian from "react-date-object/calendars/persian";
import persian_fa from "react-date-object/locales/persian_fa";
import DateObject from "react-date-object";
import { motion } from "framer-motion";
import { Calendar, Save, Search } from "lucide-react";

const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };
const btnHover = { whileHover: { y: -1, scale: 1.02 }, whileTap: { scale: 0.98 } };
const rowVariants = { hidden: { opacity: 0, y: 6 }, show: (i) => ({ opacity: 1, y: 0, transition: { delay: i * 0.015 } }) };

function toIsoUtc(value) {
  if (!value) return "";
  let js;
  if (value instanceof DateObject) js = value.toDate();
  else if (value instanceof Date) js = value;
  else return "";
  return new Date(Date.UTC(js.getFullYear(), js.getMonth(), js.getDate(), js.getHours(), js.getMinutes(), 0)).toISOString();
}
function formatJalaliFromIso(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  const obj = new DateObject({ date: d, calendar: persian, locale: persian_fa });
  return obj.format("YYYY/MM/DD HH:mm");
}
function clearAllPricelistEdits() {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k && k.startsWith("pricelist_edits_")) localStorage.removeItem(k);
    }
  } catch {}
}

export default function BuildPriceList({ vendorId, isAdmin, onBack, onSaved }) {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  const [searchText, setSearchText] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  const [edits, setEdits] = useState({});
  const [existingByRef, setExistingByRef] = useState({});

  const filteredProducts = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) =>
      [p.name || "", p.brand || "", String(p.id || ""), p.category || ""]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [products, searchText]);

  const totalPages = useMemo(
    () => Math.max(1, Math.ceil((filteredProducts.length || 0) / pageSize)),
    [filteredProducts.length, pageSize]
  );
  const pageItems = useMemo(
    () => filteredProducts.slice((page - 1) * pageSize, (page - 1) * pageSize + pageSize),
    [filteredProducts, page, pageSize]
  );

  useEffect(() => { setPage(1); }, [searchText, vendorId, isAdmin]);
  useEffect(() => { if (page > totalPages) setPage(totalPages); }, [page, totalPages]);

  const LS_KEY = useMemo(() => {
    const tag = isAdmin && vendorId !== "self" && Number.isFinite(Number(vendorId)) ? `vendor_${Number(vendorId)}` : "self";
    return `pricelist_edits_${tag}`;
  }, [vendorId, isAdmin]);

  useEffect(() => { localStorage.setItem(LS_KEY, JSON.stringify(edits)); }, [edits, LS_KEY]);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (isAdmin && Number.isFinite(Number(vendorId)) && vendorId !== "self") {
        params.set("vendor_id", String(Number(vendorId)));
      }
      const url = params.toString()
        ? `/vendor-selected-products/?${params.toString()}`
        : `/vendor-selected-products/`;
      const { data: sel } = await axios.get(url);
      const refs = (Array.isArray(sel) ? sel : Array.isArray(sel?.results) ? sel.results : [])
        .map((r) => r.reference_product)
        .filter(Boolean);

      setProducts(refs);

      const plParams = new URLSearchParams();
      if (isAdmin && Number.isFinite(Number(vendorId)) && vendorId !== "self") {
        plParams.set("vendor_id", String(Number(vendorId)));
      }
      const { data: plData } = await axios.get(
        plParams.toString() ? `/pricelistsvendor/?${plParams.toString()}` : `/pricelistsvendor/`
      );

      const map = {};
      const items = Array.isArray(plData?.items) ? plData.items : [];
      for (const it of items) {
        const refId = it?.reference_product?.id;
        if (!refId) continue;
        map[refId] = it;
      }
      setExistingByRef(map);

      let prev = {};
      try {
        const raw = localStorage.getItem(LS_KEY);
        if (raw) prev = JSON.parse(raw) || {};
      } catch {}
      const next = { ...prev };
      for (const p of refs) {
        const refId = p.id;
        const ex = map[refId] || {};
        next[refId] = {
          price: prev?.[refId]?.price ?? ex.price ?? "",
          discount: prev?.[refId]?.discount ?? ex.discount_percent ?? "",
          finalPriceManual: prev?.[refId]?.finalPriceManual ?? (ex.final_price ?? ""),
          isActive: prev?.[refId]?.isActive ?? (ex.is_active ?? true),
          expiresIso: prev?.[refId]?.expiresIso ?? (ex.expires_at || ""),
        };
      }
      setEdits(next);
    } catch (e) {
      console.error(e);
      toast.error("دریافت اطلاعات ناموفق بود");
      setProducts([]);
    } finally {
      setLoading(false);
    }
  }, [vendorId, isAdmin, LS_KEY]);

  useEffect(() => { fetchAll(); }, [fetchAll]);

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
    setEdits((prev) => ({ ...prev, [id]: { ...(prev[id] || {}), [field]: value } }));
  }, []);
  const setExpireFor = useCallback((id, dateOrNull) => {
    const iso = dateOrNull ? toIsoUtc(dateOrNull) : "";
    setField(id, "expiresIso", iso);
  }, [setField]);

  const saveAll = useCallback(async () => {
    const items = [];
    for (const p of products) {
      const refId = Number(p.id);
      const e = edits[refId] || {};
      const ex = existingByRef[refId];

      const hasUserInput =
        (e.price != null && String(e.price).trim() !== "") ||
        (e.discount != null && String(e.discount).trim() !== "") ||
        (e.finalPriceManual != null && String(e.finalPriceManual).trim() !== "") ||
        (e.expiresIso && String(e.expiresIso).trim() !== "") ||
        e.isActive === false;

      if (ex || hasUserInput) {
        items.push({
          reference_product_id: refId,
          price: num(e?.price),
          discount_percent: num(e?.discount),
          final_price:
            e?.finalPriceManual === "" || e?.finalPriceManual == null
              ? null
              : num(e?.finalPriceManual),
          is_active: e?.isActive ?? true,
          expires_at: e?.expiresIso || "",
        });
      }
    }

    if (!items.length) {
      toast("چیزی برای ذخیره نیست", { icon: "ℹ️" });
      return;
    }

    try {
      const extra =
        isAdmin && vendorId !== "self" && Number.isFinite(Number(vendorId))
          ? { vendor_id: Number(vendorId) }
          : {};
      await axios.post(`/pricelistsvendor/`, { items, ...extra });
      toast.success("ذخیره شد");
      clearAllPricelistEdits();
      if (typeof onSaved === "function") {
        await onSaved();
      } else {
        await fetchAll();
      }
    } catch (err) {
      const msg = err?.response?.data ? JSON.stringify(err.response.data) : err.message;
      toast.error(msg || "ثبت ناموفق بود");
    }
  }, [products, edits, existingByRef, isAdmin, vendorId, fetchAll, onSaved]);

  return (
    <div className="p-6">
      <Toaster position="bottom-right" />
      <div className="max-w-7xl mx-auto">
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-2xl font-bold text-gray-900">لیست قیمت همکار</h1>
          <div className="flex gap-2">
            <motion.button
              {...btnHover}
              onClick={saveAll}
              className="btn btn-primary flex items-center gap-2"
            >
              <Save className="h-5 w-5" />
              ذخیره همه
            </motion.button>

            {onBack && (
              <motion.button {...btnHover} className="btn btn-outline" onClick={onBack}>
                بازگشت
              </motion.button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 mb-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 opacity-60" />
            <input
              className="input input-bordered input-primary input-sm pl-9 w-64"
              placeholder="جستجو محصول"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
            />
          </div>

          <select
            className="select select-bordered select-primary select-sm"
            value={pageSize}
            onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}
            title="تعداد آیتم در هر صفحه"
          >
            <option value={10}>10/صفحه</option>
            <option value={20}>20/صفحه</option>
            <option value={50}>50/صفحه</option>
          </select>
        </div>

        <div className="bg-white rounded-2xl shadow-lg overflow-hidden border">
          {loading ? (
            <div className="flex justify-center items-center h-64">
              <span className="loading loading-spinner loading-lg text-primary"></span>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="p-10 text-center opacity-70">محصولی برای قیمت‌گذاری نیست</div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="table">
                  <thead className="sticky top-0 bg-white/95 backdrop-blur z-20">
                    <tr className="text-sm text-primary">
                      <th className="text-right">نام محصول</th>
                      <th className="w-28 text-right">فعال</th>
                      <th className="w-32 text-right">قیمت</th>
                      <th className="w-28 text-right">تخفیف ٪</th>
                      <th className="w-40 text-right">انقضا</th>
                      <th className="w-32 text-right">نهایی</th>
                      <th className="w-16"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageItems.map((p, index) => {
                      const e = edits[p.id] || {};
                      const price = num(e.price);
                      const disc = Math.min(100, Math.max(0, num(e.discount)));
                      const calcFinal = price > 0 ? Math.max(0, price - (disc / 100) * price) : 0;

                      const finalShown =
                        e.finalPriceManual !== "" && e.finalPriceManual != null
                          ? e.finalPriceManual
                          : (price > 0 ? calcFinal.toFixed(2) : "");

                      const hasDate = !!e.expiresIso;

                      return (
                        <motion.tr
                          key={p.id}
                          custom={index}
                          variants={rowVariants}
                          initial="hidden"
                          animate="show"
                          className="align-middle hover:bg-primary/5"
                          layout
                        >
                          <td className="text-right">
                            <div className="flex flex-col">
                              <span className="font-medium">{p.name || "بدون عنوان"}</span>
                              <span className="text-xs opacity-60">{p.brand || p.category || ""}</span>
                            </div>
                          </td>

                          <td className="text-right">
                            <input
                              type="checkbox"
                              className="toggle toggle-primary toggle-sm"
                              checked={e.isActive ?? true}
                              onChange={(ev) => setField(p.id, "isActive", ev.target.checked)}
                            />
                          </td>

                          <td>
                            <input
                              type="number"
                              min="0"
                              className="input input-bordered input-sm input-primary w-full text-right"
                              value={e.price ?? ""}
                              onChange={(ev) => setField(p.id, "price", ev.target.value)}
                              placeholder="0"
                            />
                          </td>

                          <td>
                            <input
                              type="number"
                              min="0"
                              max="100"
                              className="input input-bordered input-sm input-primary w-full text-right"
                              value={e.discount ?? ""}
                              onChange={(ev) => setField(p.id, "discount", ev.target.value)}
                              placeholder="0"
                            />
                          </td>

                          <td className="text-right">
                            <DatePicker
                              value={e.expiresIso ? new Date(e.expiresIso) : null}
                              onChange={(val) => setExpireFor(p.id, val)}
                              calendar={persian}
                              locale={persian_fa}
                              format="YYYY/MM/DD HH:mm"
                              calendarPosition="bottom-right"
                              plugins={[<TimePicker key="tp" position="bottom" hideSeconds />]}
                              editable={false}
                              portal
                              render={(value, openCalendar) => (
                                <button
                                  className={`btn btn-outline btn-primary btn-xs w-full flex justify-between ${!hasDate ? "opacity-80" : ""}`}
                                  onClick={openCalendar}
                                  type="button"
                                  title="انتخاب تاریخ انقضا"
                                >
                                  {e.expiresIso ? formatJalaliFromIso(e.expiresIso) : "تاریخ"}
                                  <Calendar className="h-4 w-4" />
                                </button>
                              )}
                            />
                          </td>

                          <td>
                            <input
                              type="number"
                              min="0"
                              className="input input-bordered input-sm w-full text-right"
                              value={finalShown}
                              onChange={(ev) => setField(p.id, "finalPriceManual", ev.target.value)}
                              placeholder={price > 0 ? calcFinal.toFixed(2) : "—"}
                            />
                          </td>

                          <td className="text-right">
                            {(e.price || e.discount || e.expiresIso || e.finalPriceManual !== undefined) && (
                              <button
                                className="btn btn-ghost btn-xs text-error"
                                onClick={() => setEdits((prev) => ({ ...prev, [p.id]: {} }))}
                              >
                                پاک
                              </button>
                            )}
                          </td>
                        </motion.tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-center gap-3 p-3 border-t bg-base-50">
                <button
                  className="btn btn-sm btn-outline btn-primary"
                  disabled={page === 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  aria-label="قبلی"
                >
                  «
                </button>
                <button className="btn btn-sm btn-disabled cursor-default">{`صفحه ${page} از ${totalPages}`}</button>
                <button
                  className="btn btn-sm btn-outline btn-primary"
                  disabled={page === totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  aria-label="بعدی"
                >
                  »
                </button>
                <div className="text-xs opacity-70">{filteredProducts.length ? `${filteredProducts.length} مورد` : ""}</div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
