// src/components/vendor/BuildPriceList.jsx
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "../../utils/axiosInstance";

const parseNum = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
};

export default function BuildPriceList({ vendorId, isAdmin, onBack }) {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState("");

  const expiresAtRef = useRef(null);

  // کلید localStorage بر اساس vendor
  const LS_KEY = useMemo(() => {
    const tag =
      isAdmin && vendorId !== "self" && Number.isFinite(Number(vendorId))
        ? `vendor_${Number(vendorId)}`
        : "self";
    return `pricelist_edits_${tag}`;
  }, [vendorId, isAdmin]);

  const [edits, setEdits] = useState(() => {
    try {
      const raw = localStorage.getItem(LS_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    localStorage.setItem(LS_KEY, JSON.stringify(edits));
  }, [edits, LS_KEY]);

  // بارگیری محصولات انتخاب‌شده برای این vendor
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        if (isAdmin && (vendorId === null || vendorId === undefined)) {
          setProducts([]);
          return;
        }
        const vQuery =
          vendorId === "self"
            ? ""
            : isAdmin && Number.isFinite(Number(vendorId))
            ? `?vendor_id=${Number(vendorId)}`
            : "";
        const { data } = await axios.get(`/vendor-selected-products/${vQuery}`);
        if (cancelled) return;
        const refs = (Array.isArray(data) ? data : [])
          .map((r) => r.reference_product)
          .filter(Boolean);
        setProducts(refs);

        // اگر چیزی انتخاب نشده بود، برگرد مرحله قبل
        if (refs.length === 0 && onBack) onBack();
      } catch (e) {
        console.error(e);
        setProducts([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [vendorId, isAdmin, onBack]);

  // هرس edits وقتی لیست عوض شد
  useEffect(() => {
    const ids = new Set((products || []).map((p) => Number(p.id)));
    setEdits((prev) => {
      const next = {};
      for (const [id, val] of Object.entries(prev)) {
        if (ids.has(Number(id))) next[id] = val;
      }
      localStorage.setItem(LS_KEY, JSON.stringify(next));
      return next;
    });
  }, [products, LS_KEY]);

  const setField = useCallback((productId, field, value) => {
    setEdits((prev) => ({
      ...prev,
      [productId]: {
        ...prev[productId],
        [field]: value,
      },
    }));
  }, []);

  const filtered = products; // اگر خواستی فیلتر اضافه کن
  const PAGE_SIZE = 10;
  const [page, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  useEffect(() => {
    if (page > totalPages) setPage(1);
  }, [totalPages, page]);
  const pageSlice = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  const handleSubmit = useCallback(async () => {
    const allowed = new Set((products || []).map((p) => Number(p.id)));
    const items = Object.entries(edits)
      .filter(([id]) => allowed.has(Number(id)))
      .map(([id, v]) => ({
        reference_product_id: Number(id),
        price: parseNum(v?.price),
        discount_percent: parseNum(v?.discount),
      }))
      .filter((it) => it.price > 0);

    if (!items.length) {
      alert("حداقل برای یک محصول قیمت معتبر وارد کن");
      return;
    }

    const expires_at = (() => {
      const raw = expiresAtRef.current?.value?.trim();
      return raw && raw.length > 0
        ? raw
        : new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    })();

    const payload = {
      title,
      expires_at,
      items,
      ...(isAdmin &&
      vendorId !== "self" &&
      Number.isFinite(Number(vendorId))
        ? { vendor_id: Number(vendorId) }
        : {}),
    };

    try {
      // مسیر هماهنگ با بک‌اند
      await axios.post("/pricelistsvendor/", payload);
      alert("لیست قیمت ثبت شد");
      setTitle("");
      if (expiresAtRef.current) expiresAtRef.current.value = "";
      setEdits({});
      localStorage.removeItem(LS_KEY);
    } catch (e) {
      const msg =
        typeof e?.response?.data === "object"
          ? JSON.stringify(e.response.data)
          : e?.response?.data || e.message;
      alert(msg || "ثبت لیست ناموفق بود");
    }
  }, [products, edits, title, isAdmin, vendorId, LS_KEY]);

  const resetAll = useCallback(() => {
    setEdits({});
    localStorage.removeItem(LS_KEY);
  }, [LS_KEY]);

  return (
    <section className="space-y-5">
      <div className="rounded-2xl border bg-gradient-to-tr from-white to-base-100 p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex-1">
            <h2 className="text-lg font-bold">
              ساخت لیست قیمت{" "}
              {isAdmin && vendorId !== "self" ? (
                <span className="opacity-70 text-sm">(vendor #{vendorId})</span>
              ) : null}
            </h2>
            <p className="text-sm opacity-70">
              قیمت‌گذاری فقط روی محصولاتی که انتخاب شده‌اند
            </p>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={onBack}>
            ویرایش محصولات
          </button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="card bg-white border shadow-sm">
          <div className="card-body">
            <label className="label">
              <span className="label-text">عنوان</span>
            </label>
            <input
              className="input input-bordered w-full"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثلا لیست شهریور"
            />
          </div>
        </div>
        <div className="card bg-white border shadow-sm">
          <div className="card-body">
            <label className="label">
              <span className="label-text">تاریخ انقضا (ISO)</span>
            </label>
            <input
              ref={expiresAtRef}
              className="input input-bordered w-full"
              placeholder="2025-12-31T23:59:59Z"
            />
          </div>
        </div>
        <div className="card bg-white border shadow-sm">
          <div className="card-body">
            <label className="label">
              <span className="label-text">راهنما</span>
            </label>
            <div className="text-sm opacity-70">
              قیمت را وارد کن، درصد تخفیف اختیاری است. قیمت نهایی خودکار
              محاسبه می‌شود.
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-2xl bg-white shadow-lg border overflow-hidden">
        {loading ? (
          <div className="p-10 text-center">در حال بارگذاری...</div>
        ) : products.length === 0 ? (
          <div className="p-10 text-center opacity-70">
            محصولی برای قیمت‌گذاری پیدا نشد
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="table table-zebra">
              <thead className="sticky top-0 bg-white/95 backdrop-blur z-10">
                <tr className="text-sm">
                  <th className="w-[72px]">عکس</th>
                  <th className="w-[90px] text-right">ID</th>
                  <th className="w-[160px] text-right">SKU</th>
                  <th>نام محصول</th>
                  <th className="w-[160px] text-right">قیمت</th>
                  <th className="w-[130px] text-right">تخفیف ٪</th>
                  <th className="w-[120px] text-right">نهایی</th>
                  <th className="w-[60px]"></th>
                </tr>
              </thead>
              <tbody>
                {pageSlice.map((p) => {
                  const price = parseNum(edits[p.id]?.price);
                  const disc = Math.min(
                    100,
                    Math.max(0, parseNum(edits[p.id]?.discount))
                  );
                  const final =
                    price > 0 ? Math.max(0, price - (disc / 100) * price) : 0;
                  return (
                    <tr key={p.id} className="align-middle hover">
                      <td>
                        {p.image_url ? (
                          <img
                            src={p.image_url}
                            alt={p.name}
                            className="w-12 h-12 rounded-xl object-cover"
                          />
                        ) : (
                          <div className="w-12 h-12 bg-base-200 rounded-xl" />
                        )}
                      </td>
                      <td className="text-right">{p.id}</td>
                      <td className="text-right select-all">{p.sku || "—"}</td>
                      <td>
                        <div className="flex flex-col">
                          <span className="font-medium">
                            {p.name || "بدون عنوان"}
                          </span>
                          <span className="text-xs opacity-60">
                            {p.brand || p.category || ""}
                          </span>
                        </div>
                      </td>
                      <td>
                        <input
                          type="number"
                          min="0"
                          className="input input-bordered input-sm w-full text-right"
                          value={edits[p.id]?.price ?? ""}
                          onChange={(e) =>
                            setField(p.id, "price", e.target.value)
                          }
                          placeholder="0"
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          className="input input-bordered input-sm w-full text-right"
                          value={edits[p.id]?.discount ?? ""}
                          onChange={(e) =>
                            setField(p.id, "discount", e.target.value)
                          }
                          placeholder="0"
                        />
                      </td>
                      <td className="text-right font-bold tabular-nums">
                        {price > 0 ? final.toFixed(2) : "—"}
                      </td>
                      <td className="text-right">
                        {(edits[p.id]?.price || edits[p.id]?.discount) && (
                          <button
                            className="btn btn-ghost btn-xs"
                            onClick={() =>
                              setEdits((prev) => ({ ...prev, [p.id]: {} }))
                            }
                          >
                            پاک
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {products.length > 0 && (
          <div className="flex items-center justify-center gap-2 p-3 border-t bg-base-50">
            <button
              className="btn btn-sm"
              disabled={page === 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              قبلی
            </button>
            <div className="text-sm opacity-70">
              صفحه {page} از {totalPages}
            </div>
            <button
              className="btn btn-sm"
              disabled={page === totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              بعدی
            </button>
          </div>
        )}
      </div>

      <div className="flex gap-2">
        <button className="btn btn-success" onClick={handleSubmit}>
          ثبت لیست قیمت
        </button>
        <button className="btn btn-ghost" onClick={resetAll}>
          پاک کردن همه
        </button>
      </div>
    </section>
  );
}
