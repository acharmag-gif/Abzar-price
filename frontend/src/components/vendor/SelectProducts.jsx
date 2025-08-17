// components/vendor/SelectProducts.jsx
import React, { useEffect, useMemo, useRef, useState, useCallback } from "react";
import axios from "../../utils/axiosInstance";
import ProductTable from "../ProductTable";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-hot-toast";
import { motion } from "framer-motion";

const qk = {
  refs: (page, query) => ["products-reference", { page, query }],
  selected: (vendorId) => ["vendor-selected-products", vendorId ?? "self"],
};

const btnHover = { whileHover: { y: -1, scale: 1.02 }, whileTap: { scale: 0.98 } };

const isValidId = (v) => {
  if (typeof v === "number") return Number.isInteger(v) && v > 0;
  if (typeof v === "string") return /^\d+$/.test(v) && Number(v) > 0;
  return false;
};

// استخراج آی‌دی مرجع از شکل‌های مختلف
function getRefId(p) {
  const candidates = [
    p?.id,
    p?.reference_id,
    p?.referenceProductId,
    p?.reference_product_id,
    p?.reference?.id,
    p?.reference_product?.id,
    p?.rp_id,
    p?.ref_id,
  ];
  for (const c of candidates) {
    const s = String(c ?? "").trim();
    if (/^\d+$/.test(s) && Number(s) > 0) return Number(s);
  }
  return null;
}

function normalizeRefsPayload(data) {
  const results = Array.isArray(data?.results) ? data.results : Array.isArray(data) ? data : [];
  const count = data?.count != null ? Number(data.count) : results.length;
  let pageSize = Number(data?.page_size);
  if (!pageSize || Number.isNaN(pageSize)) pageSize = results.length || 10;
  const totalPages = Math.max(1, Math.ceil(count / (pageSize || 1)));
  return { results, count, totalPages };
}

async function fetchRefs(page, query, { signal } = {}) {
  const params = new URLSearchParams();
  params.set("page", String(Math.max(1, Number(page) || 1)));
  if ((query || "").trim().length >= 2) params.set("search", query.trim());
  const { data } = await axios.get(`/products-reference/?${params.toString()}`, { signal });
  return normalizeRefsPayload(data);
}

async function fetchSelected(vendorId, isAdmin, { signal } = {}) {
  if (isAdmin && !isValidId(vendorId)) return [];
  const params = new URLSearchParams();
  if (isAdmin) params.set("vendor_id", String(Number(vendorId)));
  const url = params.toString()
    ? `/vendor-selected-products/?${params.toString()}`
    : `/vendor-selected-products/`;
  const { data } = await axios.get(url, { signal });
  return Array.isArray(data) ? data : [];
}

export default function SelectProducts({ vendorId, isAdmin, onContinue, onBack }) {
  const qc = useQueryClient();

  const [searchText, setSearchText] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const debounceRef = useRef(null);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setQuery(searchText.trim());
      setPage(1);
    }, 500);
    return () => clearTimeout(debounceRef.current);
  }, [searchText]);

  const {
    data: refData,
    isLoading: refsLoading,
    isError: refsError,
    error: refsErrObj,
    isFetching: refsFetching,
  } = useQuery({
    queryKey: qk.refs(page, query),
    queryFn: ({ signal, queryKey }) => {
      const [, { page: p, query: q }] = queryKey;
      return fetchRefs(p, q, { signal });
    },
    keepPreviousData: true,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  const EMPTY = useMemo(() => [], []);
  const {
    data: selectedRows = EMPTY,
    isLoading: selLoading,
    isFetching: selFetching,
  } = useQuery({
    queryKey: qk.selected(vendorId),
    queryFn: ({ signal }) => fetchSelected(vendorId, isAdmin, { signal }),
    enabled: !isAdmin || isValidId(vendorId),
    staleTime: 60_000,
    initialData: EMPTY,
    placeholderData: (prev) => prev ?? EMPTY,
    refetchOnWindowFocus: false,
  });

  // ست آی‌دی‌های مرجع منتخب از دیتابیس
  const dbPicked = useMemo(() => {
    const s = new Set();
    for (const row of selectedRows) {
      const rid = getRefId(row?.reference_product ?? row);
      if (isValidId(rid)) s.add(rid);
    }
    return s;
  }, [selectedRows]);

  // انتخاب تعاملی (هیدراته از دیتابیس)
  const [picked, setPicked] = useState(new Set());
  useEffect(() => { setPicked(new Set(dbPicked)); }, [dbPicked]);

  const canToggle = !isAdmin || (isAdmin && isValidId(vendorId));

  const toggleOne = useCallback((rpId) => {
    if (!canToggle || !isValidId(rpId)) return;
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(rpId)) next.delete(rpId);
      else next.add(rpId);
      return next;
    });
  }, [canToggle]);

  // داده‌ی جدول: همه‌ی محصولات، انتخاب‌شده‌ها بالاتر
  const resultsAll = refData?.results || [];
  const resultsAllSorted = useMemo(() => {
    const arr = [...resultsAll];
    arr.sort((a, b) => {
      const aId = getRefId(a);
      const bId = getRefId(b);
      const aSel = aId && dbPicked.has(aId) ? 1 : 0;
      const bSel = bId && dbPicked.has(bId) ? 1 : 0;
      return bSel - aSel;
    });
    return arr;
  }, [resultsAll, dbPicked]);

  const effectiveData = resultsAllSorted;
  const effectiveCount = refData?.count || 0;
  const effectiveTotalPages = refData?.totalPages || 1;

  const allOnPageIds = useMemo(
    () => effectiveData.map((p) => getRefId(p)).filter(isValidId),
    [effectiveData]
  );
  const allOnPageSelected = useMemo(
    () => allOnPageIds.length > 0 && allOnPageIds.every((id) => picked.has(id)),
    [allOnPageIds, picked]
  );

  const toggleAllOnPage = useCallback(() => {
    if (!canToggle) return;
    setPicked((prev) => {
      const next = new Set(prev);
      if (allOnPageSelected) allOnPageIds.forEach((id) => next.delete(id));
      else allOnPageIds.forEach((id) => next.add(id));
      return next;
    });
  }, [canToggle, allOnPageSelected, allOnPageIds]);

  // ---- سینک (با هندل خودکار آیدی‌های حذف‌شده)
  const syncMutation = useMutation({
    mutationFn: async (desiredIds) => {
      let ids = desiredIds.map(Number).filter(isValidId);
      const doPost = async (payloadIds) => {
        const body = { desired_reference_ids: payloadIds };
        if (isAdmin) {
          if (!isValidId(vendorId)) throw new Error("اول همکار را انتخاب کن");
          body.vendor_id = Number(vendorId);
        }
        const { data } = await axios.post("/vendor-selected-products/sync/", body);
        return data;
      };

      try {
        return await doPost(ids);
      } catch (e) {
        const d = e?.response?.data;
        const status = e?.response?.status;
        const missing = Array.isArray(d?.missing_reference_product_ids) ? d.missing_reference_product_ids : null;
        if (status === 400 && missing && missing.length) {
          // آیدی‌های از بین رفته را حذف کن و یک بار دیگر تلاش کن
          ids = ids.filter((id) => !missing.includes(id));
          setPicked(new Set(ids)); // UI را هم‌زمان اصلاح کن
          toast((t) => (
            <span>
              {`‌${missing.length} مورد از دیتابیس حذف شده بود و از انتخاب‌ها کنار گذاشته شد.`}
            </span>
          ));
          // فقط یک ری‌تری
          return await doPost(ids);
        }
        throw e;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.selected(vendorId) });
      qc.invalidateQueries({ queryKey: qk.refs(page, query) });
      toast.success("انتخاب‌ها ذخیره شد");
    },
    onError: (e) => {
      const d = e?.response?.data;
      let msg = "خطا در ذخیره";
      if (typeof d === "string") msg = d;
      else if (d?.detail) msg = String(d.detail);
      toast.error(msg);
    },
  });

  const saveAndContinue = useCallback(async () => {
    const desired = Array.from(picked.values());
    const noChange = desired.length === dbPicked.size && desired.every((id) => dbPicked.has(id));
    try {
      if (canToggle && !noChange) await syncMutation.mutateAsync(desired);
      if (typeof onContinue === "function") onContinue();
    } catch {}
  }, [picked, dbPicked, canToggle, syncMutation, onContinue]);

  const columns = useMemo(() => [
    {
      header: (
        <input
          type="checkbox"
          className="checkbox checkbox-primary"
          checked={allOnPageSelected}
          onChange={toggleAllOnPage}
          title="انتخاب همه در این صفحه"
          disabled={!canToggle || effectiveData.length === 0}
        />
      ),
      className: "w-16 text-center",
      render: (p) => {
        const id = getRefId(p);
        return (
          <input
            type="checkbox"
            className="checkbox checkbox-primary"
            checked={isValidId(id) ? picked.has(id) : false}
            onChange={() => isValidId(id) && toggleOne(id)}
            disabled={!canToggle || !isValidId(id)}
            title={!canToggle ? "اول همکار را انتخاب کن" : "تغییر انتخاب"}
          />
        );
      },
    },
    {
      header: "نام محصول",
      accessor: "name",
      className: "text-right px-2",
      render: (p) => {
        const id = getRefId(p);
        const selected = isValidId(id) && picked.has(id);
        return (
          <span
            className={`text-sm truncate block max-w-xs font-medium ${selected ? "text-blue-700" : ""}`}
            title={p?.name}
          >
            {p?.name || "—"}{selected ? " • انتخاب‌شده" : ""}
          </span>
        );
      },
    },
  ], [picked, toggleOne, allOnPageSelected, toggleAllOnPage, canToggle, effectiveData.length]);

  const isLoading = refsLoading || selLoading;
  const isError = refsError;
  const errorObj = refsErrObj;
  const isFetching = refsFetching || selFetching;

  return (
    <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }} className="space-y-4">
      <div className="flex items-center gap-4">
        <div className="relative flex-1">
          <input
            className="input input-bordered input-primary w-full sm:w-96 pl-4"
            placeholder="جستجو نام یا شناسه (حداقل 2 حرف)"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            aria-label="جستجو"
          />
          {isFetching && <span className="absolute left-2 top-1/2 -translate-y-1/2 loading loading-spinner loading-xs" />}
        </div>
      </div>

      <motion.div initial={{ opacity: 0.9 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }} className="bg-white rounded-xl border shadow-md overflow-hidden">
        {isLoading ? (
          <div className="p-8 text-center animate-pulse">در حال بارگذاری</div>
        ) : isError ? (
          <div className="p-8 text-center text-error">
            خطا در دریافت داده{errorObj?.message ? `: ${errorObj.message}` : ""}
          </div>
        ) : effectiveData.length === 0 ? (
          <div className="p-8 text-center opacity-70">موردی پیدا نشد</div>
        ) : (
          <ProductTable
            products={effectiveData}
            columns={columns}
            rowKey={(p) => getRefId(p) ?? `row-${Math.random().toString(36).slice(2)}`}
          />
        )}

        <div className="flex items-center justify-center gap-3 p-3 border-t bg-base-50">
          <button className="btn btn-sm btn-outline btn-primary" disabled={page === 1 || isLoading} onClick={() => setPage((p) => Math.max(1, p - 1))} aria-label="قبلی">«</button>
          <button className="btn btn-sm btn-disabled cursor-default">{`صفحه ${page}`}</button>
          <button className="btn btn-sm btn-outline btn-primary" disabled={page === effectiveTotalPages || isLoading} onClick={() => setPage((p) => Math.min(effectiveTotalPages, p + 1))} aria-label="بعدی">»</button>
          <div className="text-xs opacity-70">{effectiveCount ? `${effectiveCount} مورد` : ""}</div>
        </div>
      </motion.div>

      <div className="flex gap-2 justify-end">
        <motion.button {...btnHover} className={`btn btn-primary ${syncMutation.isPending ? "btn-disabled" : ""}`} onClick={saveAndContinue}>
          {syncMutation.isPending ? "در حال ذخیره" : "ذخیره و ادامه"}
        </motion.button>
        {onBack && <motion.button {...btnHover} className="btn" onClick={onBack}>بازگشت</motion.button>}
      </div>
    </motion.div>
  );
}
