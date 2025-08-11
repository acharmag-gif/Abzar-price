// src/components/vendor/SelectProducts.jsx
import React, { useEffect, useMemo, useRef, useState, useCallback } from "react";
import axios from "../../utils/axiosInstance";
import ProductTable from "../ProductTable";

export default function SelectProducts({ vendorId, isAdmin, onContinue }) {
  // سرچ و صفحه
  const [searchText, setSearchText] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const debounceRef = useRef(null);

  // داده‌ها
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [products, setProducts] = useState([]); // خروجی products-reference
  const [count, setCount] = useState(0);

  // انتخاب‌ها
  const [initialPicked, setInitialPicked] = useState(new Set()); // از سرور
  const [picked, setPicked] = useState(new Set()); // داخل UI
  const [idToVsp, setIdToVsp] = useState(new Map()); // reference_product_id -> vsp_id (فقط برای مواردی که قبلاً انتخاب شده بودند)

  const canToggle = !isAdmin || (isAdmin && Number.isFinite(Number(vendorId))); // ادمین باید vendor انتخاب کند

  // دیبونس سرچ
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setQuery(searchText.trim());
      setPage(1);
    }, 500);
    return () => clearTimeout(debounceRef.current);
  }, [searchText]);

  // دریافت محصولات مرجع (با صفحه‌بندی)
  const fetchRefs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set("page", String(page));
      if (query.length >= 2) params.set("search", query);

      const { data } = await axios.get(`/products-reference/?${params.toString()}`);
      // پشتیبانی از هر دو حالت (paginated یا array)
      const results = Array.isArray(data?.results) ? data.results : Array.isArray(data) ? data : [];
      setProducts(results);
      if (data?.count != null) {
        setCount(Number(data.count));
        setTotalPages(Math.max(1, Math.ceil(Number(data.count) / (results.length || 10))));
      } else {
        setCount(results.length);
        setTotalPages(1);
      }
    } catch (e) {
      setError("خطا در دریافت محصولات مرجع");
      setProducts([]);
      setCount(0);
      setTotalPages(1);
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [page, query]);

  useEffect(() => {
    fetchRefs();
  }, [fetchRefs]);

  // دریافت انتخاب‌های فعلی وندور (فقط وقتی vendor معلوم است یا وندور خودش)
  const fetchSelected = useCallback(async () => {
    try {
      if (isAdmin && !Number.isFinite(Number(vendorId))) {
        // ادمین است ولی هنوز vendor انتخاب نشده
        setInitialPicked(new Set());
        setPicked(new Set());
        setIdToVsp(new Map());
        return;
      }
      const vQuery =
        isAdmin && Number.isFinite(Number(vendorId)) ? `?vendor_id=${Number(vendorId)}` : "";

      const { data } = await axios.get(`/vendor-selected-products/${vQuery}`);
      const arr = Array.isArray(data) ? data : [];
      const nextPicked = new Set();
      const nextMap = new Map();
      for (const row of arr) {
        const rp = row.reference_product || {};
        if (rp?.id) {
          nextPicked.add(Number(rp.id));
          nextMap.set(Number(rp.id), Number(row.id)); // vsp_id
        }
      }
      setInitialPicked(nextPicked);
      setPicked(new Set(nextPicked)); // UI مطابق سرور
      setIdToVsp(nextMap);
    } catch (e) {
      console.error("خطا در دریافت انتخاب‌ها:", e);
      setInitialPicked(new Set());
      setPicked(new Set());
      setIdToVsp(new Map());
    }
  }, [isAdmin, vendorId]);

  useEffect(() => {
    fetchSelected();
  }, [fetchSelected]);

  // تغییر تکی
  const toggleOne = useCallback((rpId) => {
    if (!canToggle) return;
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(rpId)) next.delete(rpId);
      else next.add(rpId);
      return next;
    });
  }, [canToggle]);

  // Select All / Unselect All روی صفحه‌ی فعلی
  const allOnPageIds = useMemo(() => products.map((p) => Number(p.id)).filter(Boolean), [products]);
  const allOnPageSelected = useMemo(() => allOnPageIds.every((id) => picked.has(id)) && allOnPageIds.length > 0, [allOnPageIds, picked]);

  const toggleAllOnPage = useCallback(() => {
    if (!canToggle) return;
    setPicked((prev) => {
      const next = new Set(prev);
      if (allOnPageSelected) {
        // برداشتن انتخاب همه‌ی صفحه
        allOnPageIds.forEach((id) => next.delete(id));
      } else {
        // انتخاب همه‌ی صفحه
        allOnPageIds.forEach((id) => next.add(id));
      }
      return next;
    });
  }, [canToggle, allOnPageSelected, allOnPageIds]);

  // ذخیره تغییرات (diff با سرور)
  const saveChanges = useCallback(async () => {
    if (!canToggle) {
      alert("ابتدا همکار را انتخاب کن");
      return;
    }
    const toAdd = [...picked].filter((id) => !initialPicked.has(id));
    const toRemove = [...initialPicked].filter((id) => !picked.has(id));

    if (toAdd.length === 0 && toRemove.length === 0) {
      alert("تغییری برای ذخیره وجود ندارد");
      return;
    }

    try {
      // POST همه‌ی افزوده‌ها
      const addBodies = toAdd.map((rpId) => ({
        reference_product_id: rpId,
        ...(isAdmin && Number.isFinite(Number(vendorId)) ? { vendor_id: Number(vendorId) } : {}),
      }));
      const postPromises = addBodies.map((body) =>
        axios.post("/vendor-selected-products/", body).then((res) => res.data).catch((e) => ({ __error: e }))
      );

      // DELETE همه‌ی حذف‌شده‌ها
      const deletePromises = toRemove.map((rpId) => {
        const vspId = idToVsp.get(rpId);
        if (!vspId) return Promise.resolve({ __skipped: true });
        return axios.delete(`/vendor-selected-products/${vspId}/`).then(() => ({ ok: true })).catch((e) => ({ __error: e }));
      });

      const [addResults, delResults] = await Promise.all([
        Promise.all(postPromises),
        Promise.all(deletePromises),
      ]);

      // جمع‌بندی خطاها
      const addErrors = addResults.filter((r) => r?.__error);
      const delErrors = delResults.filter((r) => r?.__error);

      if (addErrors.length || delErrors.length) {
        console.error("Add errors:", addErrors, "Del errors:", delErrors);
        alert("بعضی تغییرات ذخیره نشد. لاگ کنسول را ببین.");
      } else {
        alert("انتخاب‌ها با موفقیت ذخیره شد");
      }

      // هم‌ترازی با سرور مجدد
      await fetchSelected();
    } catch (e) {
      console.error(e);
      alert("ذخیره تغییرات با خطا مواجه شد");
    }
  }, [canToggle, picked, initialPicked, idToVsp, isAdmin, vendorId, fetchSelected]);

  // ستون‌های جدول با ProductTable خودت
  const columns = useMemo(() => [
    {
      header: (
        <input
          type="checkbox"
          className="checkbox"
          checked={allOnPageSelected}
          onChange={toggleAllOnPage}
          title="انتخاب/لغو همه در این صفحه"
          disabled={!canToggle}
        />
      ),
      className: "w-10 text-center",
      render: (p) => (
        <input
          type="checkbox"
          className="checkbox"
          checked={picked.has(Number(p.id))}
          onChange={() => toggleOne(Number(p.id))}
          disabled={!canToggle}
          title={!canToggle ? "ابتدا همکار را انتخاب کن" : ""}
        />
      ),
    },
    {
      header: "",
      accessor: "image_url",
      className: "w-20 text-center",
      render: (p) =>
        p.image_url ? (
          <img
            src={p.image_url}
            alt={p.name}
            className="object-contain w-16 h-16 mx-auto rounded-xl"
            loading="lazy"
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.src = "/fallback-image.png";
            }}
          />
        ) : (
          <div className="w-16 h-16 mx-auto bg-gray-100 rounded-xl" />
        ),
    },
    {
      header: "نام محصول",
      accessor: "name",
      className: "text-right px-2",
      render: (p) => (
        <span className="text-sm truncate block max-w-xs" title={p.name}>
          {p.name || "—"}
        </span>
      ),
    },
    {
      header: "SKU",
      accessor: "sku",
      className: "text-right px-2 w-40 select-all",
      render: (p) => p.sku || "—",
    },
    {
      header: "ID",
      accessor: "id",
      className: "text-right px-2 w-20",
      render: (p) => p.id,
    },
  ], [picked, toggleOne, allOnPageSelected, toggleAllOnPage, canToggle]);

  return (
    <div className="space-y-4">
      {/* هدر و سرچ */}
      <div className="bg-white rounded-2xl border shadow-sm p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="font-bold">انتخاب محصولات از سایت مرجع</div>
        <input
          className="input input-bordered w-full sm:w-80"
          placeholder="جستجو (نام / SKU / ID) — حداقل ۲ کاراکتر"
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
        />
      </div>

      {/* جدول */}
      <div className="bg-white rounded-2xl border shadow overflow-hidden">
        {loading ? (
          <div className="p-8 text-center">در حال بارگذاری...</div>
        ) : error ? (
          <div className="p-8 text-center text-error">{error}</div>
        ) : products.length === 0 ? (
          <div className="p-8 text-center opacity-70">محصولی یافت نشد</div>
        ) : (
          <ProductTable products={products} columns={columns} />
        )}

        {/* صفحه‌بندی */}
        <div className="flex items-center justify-center gap-3 p-3 border-t bg-base-50">
          <button
            className="btn btn-sm btn-outline"
            disabled={page === 1 || loading}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            aria-label="صفحه قبل"
          >
            «
          </button>
          <button className="btn btn-sm btn-disabled cursor-default">{`صفحه ${page}`}</button>
          <button
            className="btn btn-sm btn-outline"
            disabled={page === totalPages || loading}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            aria-label="صفحه بعد"
          >
            »
          </button>
          <div className="text-xs opacity-70">{count ? `${count} مورد` : ""}</div>
        </div>
      </div>

      {/* اکشن‌ها */}
      <div className="flex flex-col sm:flex-row gap-2 sm:gap-3 justify-end">
        <button className="btn btn-outline" onClick={saveChanges} disabled={!canToggle}>
          ذخیره انتخاب‌ها
        </button>
        <button className="btn btn-primary" onClick={onContinue}>
          ادامه
        </button>
      </div>

      {/* نکته برای ادمین */}
      {isAdmin && !canToggle && (
        <div className="text-xs text-amber-600">
          برای فعال شدن تیک‌ها و ذخیره، ابتدا یک همکار انتخاب کن.
        </div>
      )}
    </div>
  );
}
