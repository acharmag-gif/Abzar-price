import React, { useEffect, useMemo, useRef, useState, useCallback } from "react";
import axios from "../../utils/axiosInstance";
import ProductTable from "../ProductTable";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-hot-toast";
import { motion } from "framer-motion";
import { Search } from "lucide-react";

const qk = {
  refs: (page, query) => ["products-reference", { page, query }],
  selected: (vendorId) => ["vendor-selected-products", vendorId],
};

async function fetchRefs(page, query) {
  const params = new URLSearchParams();
  params.set("page", String(page));
  if ((query || "").trim().length >= 2) params.set("search", query.trim());
  const url = `/products-reference/?${params.toString()}`;
  const { data } = await axios.get(url);
  const results = Array.isArray(data?.results) ? data.results : Array.isArray(data) ? data : [];
  const count = data?.count != null ? Number(data.count) : results.length;
  const pageSize = results.length || 10;
  const totalPages = Math.max(1, Math.ceil(count / pageSize));
  return { results, count, totalPages };
}

async function fetchSelected(vendorId, isAdmin) {
  if (isAdmin && !Number.isFinite(Number(vendorId))) return [];
  const params = new URLSearchParams();
  if (isAdmin && Number.isFinite(Number(vendorId))) {
    params.set("vendor_id", String(Number(vendorId)));
  }
  const url = params.toString()
    ? `/vendor-selected-products/?${params.toString()}`
    : `/vendor-selected-products/`;
  const { data } = await axios.get(url);
  return Array.isArray(data) ? data : [];
}

const btnHover = { whileHover: { y: -1, scale: 1.02 }, whileTap: { scale: 0.98 } };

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

  const { data: refData, isLoading: refsLoading, isError: refsError } = useQuery({
    queryKey: qk.refs(page, query),
    queryFn: () => fetchRefs(page, query),
    keepPreviousData: true,
    staleTime: 60_000,
  });

  const { data: selectedRows = [], isLoading: selLoading } = useQuery({
    queryKey: qk.selected(vendorId),
    queryFn: () => fetchSelected(vendorId, isAdmin),
    enabled: !isAdmin || Number.isFinite(Number(vendorId)),
    staleTime: 60_000,
  });

  const initialPicked = useMemo(() => {
    const s = new Set();
    for (const row of selectedRows) {
      const rp = row.reference_product || {};
      if (rp?.id) s.add(Number(rp.id));
    }
    return s;
  }, [selectedRows]);

  const [picked, setPicked] = useState(new Set());
  useEffect(() => { setPicked(new Set(initialPicked)); }, [initialPicked]);

  const idToVsp = useMemo(() => {
    const m = new Map();
    for (const row of selectedRows) {
      const rp = row.reference_product || {};
      if (rp?.id && row.id) m.set(Number(rp.id), Number(row.id));
    }
    return m;
  }, [selectedRows]);

  const canToggle = !isAdmin || (isAdmin && Number.isFinite(Number(vendorId)));

  const toggleOne = useCallback((rpId) => {
    if (!canToggle) return;
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(rpId)) next.delete(rpId); else next.add(rpId);
      return next;
    });
  }, [canToggle]);

  const allOnPageIds = useMemo(() => (refData?.results || []).map((p) => Number(p.id)).filter(Boolean), [refData]);
  const allOnPageSelected = useMemo(() => allOnPageIds.every((id) => picked.has(id)) && allOnPageIds.length > 0, [allOnPageIds, picked]);

  const toggleAllOnPage = useCallback(() => {
    if (!canToggle) return;
    setPicked((prev) => {
      const next = new Set(prev);
      if (allOnPageSelected) allOnPageIds.forEach((id) => next.delete(id));
      else allOnPageIds.forEach((id) => next.add(id));
      return next;
    });
  }, [canToggle, allOnPageSelected, allOnPageIds]);

  const addOne = (rpId) => {
    if (isAdmin && !Number.isFinite(Number(vendorId))) {
      return Promise.reject(new Error("Vendor انتخاب نشده"));
    }
    return axios.post("/vendor-selected-products/", {
      reference_product_id: rpId,
      ...(isAdmin && Number.isFinite(Number(vendorId)) ? { vendor_id: Number(vendorId) } : {}),
    });
  };
  const delOne = (vspId) => axios.delete(`/vendor-selected-products/${vspId}/`);

  const saveMutation = useMutation({
    mutationFn: async ({ toAdd, toRemove }) => {
      const postPromises = toAdd.map(addOne);
      const delPromises = toRemove.map((rpId) => {
        const vspId = idToVsp.get(rpId);
        if (!vspId) return Promise.resolve();
        return delOne(vspId);
      });
      await Promise.all([...postPromises, ...delPromises]);
    },
    onSuccess: () => {
      qc.invalidateQueries();
      toast.success("انتخاب ها ذخیره شد");
    },
    onError: (e) => {
      const msg = typeof e?.response?.data === "object" ? JSON.stringify(e.response.data) : e?.response?.data || e.message;
      toast.error(msg || "خطا در ذخیره");
    },
  });

  const saveChanges = useCallback(() => {
    if (!canToggle) { toast("اول همکار را انتخاب کن", { icon: "ℹ️" }); return; }
    const toAdd = [...picked].filter((id) => !initialPicked.has(id));
    const toRemove = [...initialPicked].filter((id) => !picked.has(id));
    if (toAdd.length === 0 && toRemove.length === 0) { toast("تغییری برای ذخیره نیست", { icon: "ℹ️" }); return; }
    saveMutation.mutate({ toAdd, toRemove });
  }, [canToggle, picked, initialPicked, saveMutation]);

  const columns = useMemo(() => [
    {
      header: (
        <input type="checkbox" className="checkbox checkbox-primary" checked={allOnPageSelected} onChange={toggleAllOnPage} title="انتخاب همه در این صفحه" disabled={!canToggle} />
      ),
      className: "w-10 text-center",
      render: (p) => (
        <input type="checkbox" className="checkbox checkbox-primary" checked={picked.has(Number(p.id))} onChange={() => toggleOne(Number(p.id))} disabled={!canToggle} title={!canToggle ? "اول همکار را انتخاب کن" : ""} />
      ),
    },
    {
      header: "نام محصول",
      accessor: "name",
      className: "text-right px-2",
      render: (p) => <span className="text-sm truncate block max-w-xs font-medium" title={p.name}>{p.name || "—"}</span>,
    },
    {
      header: "ID",
      accessor: "id",
      className: "text-right px-2 w-20",
      render: (p) => <span className="badge badge-outline">{p.id}</span>,
    },
  ], [picked, toggleOne, allOnPageSelected, toggleAllOnPage, canToggle]);

  const count = refData?.count || 0;
  const totalPages = refData?.totalPages || 1;

  return (
    <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }} className="space-y-4">
      <div className="relative">
        <input className="input input-bordered input-primary w-full sm:w-96 pl-10" placeholder="جستجو نام یا شناسه (حداقل 2 حرف)" value={searchText} onChange={(e) => setSearchText(e.target.value)} />
      </div>

      <motion.div initial={{ opacity: 0.9 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }} className="bg-white rounded-xl border shadow-md overflow-hidden">
        {refsLoading || selLoading ? (
          <div className="p-8 text-center animate-pulse">در حال بارگذاری...</div>
        ) : refsError ? (
          <div className="p-8 text-center text-error">خطا در دریافت داده</div>
        ) : (refData?.results || []).length === 0 ? (
          <div className="p-8 text-center opacity-70">چیزی پیدا نشد</div>
        ) : (
          <ProductTable products={refData.results} columns={columns} />
        )}

        <div className="flex items-center justify-center gap-3 p-3 border-t bg-base-50">
          <button className="btn btn-sm btn-outline btn-primary" disabled={page === 1 || refsLoading} onClick={() => setPage((p) => Math.max(1, p - 1))} aria-label="قبلی">«</button>
          <button className="btn btn-sm btn-disabled cursor-default">{`صفحه ${page}`}</button>
          <button className="btn btn-sm btn-outline btn-primary" disabled={page === totalPages || refsLoading} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} aria-label="بعدی">»</button>
          <div className="text-xs opacity-70">{count ? `${count} مورد` : ""}</div>
        </div>
      </motion.div>

      <div className="flex gap-2 justify-end">
        <motion.button {...btnHover} className={`btn btn-outline btn-primary ${saveMutation.isPending ? "btn-disabled" : ""}`} onClick={saveChanges}>
          {saveMutation.isPending ? "در حال ذخیره..." : "ذخیره انتخاب ها"}
        </motion.button>
        <motion.button {...btnHover} className="btn btn-primary" onClick={onContinue}>ادامه</motion.button>
      </div>
    </motion.div>
  );
}
