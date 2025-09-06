// -*- coding: utf-8 -*-
// src/pages/Products.jsx
import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import axios from "../utils/axiosInstance";
import { useSearchParams, Link } from "react-router-dom";
import ProductEditModal from "../components/ProductEditModal";
import ProductRowExpandable from "../components/ProductRowExpandable"; // Import the expandable row
import { Pencil, ChartSpline, ArrowUp, ArrowDown, Minus, X, Filter, CheckSquare, Square } from "lucide-react";
import { formatPrice } from "../utils/formatPrice";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

import SearchableMultiSelect from "../components/products/SearchableMultiSelect";
import BulkActions from "../components/products/BulkActions";
import SitePicker from "../components/products/SitePicker";

import { ToastContainer, toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";

const UPDATE_SYNC_URL = (id) => `/products/${id}/update-sync/`;
const BULK_URL = "/products/bulk/";
const SEARCH_LIMIT = 200;

function useDebouncedValue(value, delay = 500) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return v;
}

const cycleDir = (d) => (d === "none" ? "asc" : d === "asc" ? "desc" : "none");
const SortIcon = ({ dir }) =>
  dir === "asc" ? <ArrowUp className="w-5 h-5" /> : dir === "desc" ? <ArrowDown className="w-5 h-5" /> : <Minus className="w-5 h-5 opacity-60" />;

function SortHeader({ label, field, sorts, toggleSortField }) {
  const current = sorts.find((s) => s.field === field);
  const dir = current ? current.dir : "none";
  return (
    <button
      className={`inline-flex items-center gap-1 text-sm font-semibold ${dir !== "none" ? "text-primary" : "text-gray-700"} hover:text-primary transition-colors`}
      onClick={() => toggleSortField(field)}
      title="مرتب‌سازی چندستونه (asc→desc→none)"
    >
      <span className="truncate">{label}</span> <SortIcon dir={dir} />
    </button>
  );
}

function StatusBadge({ status }) {
  return status === "instock" ? (
    <span className="badge badge-success badge-md font-medium">موجود</span>
  ) : (
    <span className="badge badge-error badge-md font-medium">ناموجود</span>
  );
}

export default function Products() {
  const [searchParams, setSearchParams] = useSearchParams();
  const page = parseInt(searchParams.get("page") || "1", 10);
  const searchQuery = searchParams.get("search") || "";
  const isSearching = searchQuery.trim().length >= 2;

  const initialSort = useMemo(() => {
    const sort = searchParams.get("sort");
    if (sort) return sort.split(",").map((s) => { const [f, d] = s.split(":"); return { field: f, dir: d || "asc" }; });
    const sb = searchParams.get("sort_by") || "id";
    const od = searchParams.get("order") || "desc";
    return [{ field: sb, dir: od }];
  }, [searchParams]);
  const [sorts, setSorts] = useState(initialSort);
  const toggleSortField = (field) => {
    setSorts((prev) => {
      const idx = prev.findIndex((s) => s.field === field);
      if (idx === -1) return [{ field, dir: "asc" }, ...prev];
      const next = [...prev];
      const nextDir = cycleDir(prev[idx].dir);
      if (nextDir === "none") next.splice(idx, 1); else next[idx] = { field, dir: nextDir };
      return next.length ? next : [{ field: "id", dir: "desc" }];
    });
  };

  const [siteId, setSiteId] = useState(searchParams.get("site_id") || null);
  const [companyPrice, setCompanyPrice] = useState(searchParams.get("company_price") || "all");
  const [colleaguePrice, setColleaguePrice] = useState(searchParams.get("colleague_price") || "all");
  const [salePrice, setSalePrice] = useState(searchParams.get("sale_price") || "all");
  const [siteStock, setSiteStock] = useState(searchParams.get("site_stock") || "all");
  const [companyStock, setCompanyStock] = useState(searchParams.get("company_stock") || "all");

  const initialBrandIds = useMemo(() => (searchParams.get("brand_ids") || "").split(",").filter(Boolean), [searchParams]);
  const initialCategoryIds = useMemo(() => (searchParams.get("category_ids") || "").split(",").filter(Boolean), [searchParams]);
  const [brandIds, setBrandIds] = useState(initialBrandIds);
  const [categoryIds, setCategoryIds] = useState(initialCategoryIds);

  const [searchText, setSearchText] = useState(searchQuery);
  const debouncedSearchText = useDebouncedValue(searchText, 500);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [isFilterOpen, setIsFilterOpen] = useState(false);

  const [selectionMode, setSelectionMode] = useState("page");
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const headerCheckboxRef = useRef(null);

  const queryClient = useQueryClient();

  // Add user query to check if admin
  const { data: userData } = useQuery({
    queryKey: ["user"],
    queryFn: async () => (await axios.get("/user/")).data,
    staleTime: Infinity,
  });
  const isAdmin = userData?.role === "admin"; // Assume API returns { role: "admin" }

  const { data: sitesData } = useQuery({
    queryKey: ["sites"],
    queryFn: async () => (await axios.get("/sites/")).data,
    staleTime: 10 * 60 * 1000,
  });
  const sites = (sitesData?.results || sitesData || []).map((s) => ({ id: String(s.id), name: s.name, is_reference: s.is_reference }));
  const selectedSite = sites.find((s) => String(s.id) === String(siteId));
  const isReferenceSite = selectedSite ? !!selectedSite.is_reference : !!sites.find((s) => s.is_reference && String(s.id) === String(siteId || s.id));

  const [brandSearch, setBrandSearch] = useState("");
  const [catSearch, setCatSearch] = useState("");
  const { data: brandsData } = useQuery({
    queryKey: ["brands", brandSearch],
    queryFn: async () => (await axios.get(brandSearch ? `/brands/?q=${encodeURIComponent(brandSearch)}` : "/brands/")).data,
    enabled: isReferenceSite,
    staleTime: 5 * 60 * 1000,
  });
  const brands = Array.isArray(brandsData) ? brandsData : brandsData?.results || [];
  const { data: catsData } = useQuery({
    queryKey: ["categories", catSearch],
    queryFn: async () => (await axios.get(catSearch ? `/categories/?q=${encodeURIComponent(catSearch)}` : "/categories/")).data,
    enabled: isReferenceSite,
    staleTime: 5 * 60 * 1000,
  });
  const categories = Array.isArray(catsData) ? catsData : catsData?.results || [];

  const buildParams = useCallback(() => {
    const params = new URLSearchParams();
    if (siteId) params.set("site_id", siteId);
    if (companyPrice !== "all") params.set("company_price", companyPrice);
    if (colleaguePrice !== "all") params.set("colleague_price", colleaguePrice);
    if (salePrice !== "all") params.set("sale_price", salePrice);
    if (siteStock !== "all") params.set("site_stock", siteStock);
    if (companyStock !== "all") params.set("company_stock", companyStock);
    if (brandIds.length) params.set("brand_ids", brandIds.join(","));
    if (categoryIds.length) params.set("category_ids", categoryIds.join(","));
    if (sorts?.length) params.set("sort", sorts.map((x) => `${x.field}:${x.dir}`).join(","));
    const trimmed = debouncedSearchText.trim();
    if (trimmed.length >= 2) { params.set("search", trimmed); params.set("limit", String(SEARCH_LIMIT)); }
    else { params.set("page", page.toString()); }
    return params;
  }, [siteId, companyPrice, colleaguePrice, salePrice, siteStock, companyStock, brandIds, categoryIds, sorts, debouncedSearchText, page]);

  const buildUrl = useCallback(() => `filtered-products/?${buildParams().toString()}`, [buildParams]);

  const queryKey = useMemo(
    () => ["products", { mode: isSearching ? "search" : "list", q: debouncedSearchText, page, siteId, companyPrice, colleaguePrice, salePrice, siteStock, companyStock, brandIds: brandIds.join(","), categoryIds: categoryIds.join(","), sorts }],
    [isSearching, debouncedSearchText, page, siteId, companyPrice, colleaguePrice, salePrice, siteStock, companyStock, brandIds, categoryIds, sorts]
  );

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey,
    queryFn: async () => (await axios.get(buildUrl())).data,
    enabled: !!siteId || !!sites.length,
    keepPreviousData: !isSearching,
    staleTime: 5 * 60 * 1000,
    onError: () => toast.error("دریافت محصولات با خطا مواجه شد"),
  });

  useEffect(() => { setSearchParams(buildParams(), { replace: true }); }, [buildParams, setSearchParams]);

  const results = data?.results || [];
  const totalCount = data?.count ?? results.length;
  const pageAllChecked = results.length > 0 && results.every((p) => selectedIds.has(p.id));
  const pageSomeChecked = results.some((p) => selectedIds.has(p.id)) && !pageAllChecked;

  useEffect(() => {
    if (!headerCheckboxRef.current) return;
    if (selectionMode === "all") { headerCheckboxRef.current.indeterminate = false; return; }
    headerCheckboxRef.current.indeterminate = pageSomeChecked;
  }, [pageSomeChecked, selectionMode, results]);

  const selectPageToggle = (items, checked) => {
    setSelectedIds((prev) => {
      const n = new Set(prev);
      items.forEach((p) => { if (checked) n.add(p.id); else n.delete(p.id); });
      return n;
    });
  };
  const clearSelection = useCallback(() => { setSelectionMode("page"); setSelectedIds(new Set()); }, []);

  useEffect(() => {
    const handler = () => refetch();
    window.addEventListener("product-updated", handler);
    return () => window.removeEventListener("product-updated", handler);
  }, [refetch]);

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }) => axios.put(UPDATE_SYNC_URL(id), payload),
    onSuccess: () => { toast.success("محصول به‌روزرسانی شد"); queryClient.invalidateQueries({ queryKey: ["products"] }); refetch(); setSelectedProduct(null); },
    onError: (err) => {
      const msg = err?.response?.data?.error || err?.response?.data?.errors || err?.response?.data?.detail || "خطا در به‌روزرسانی";
      toast.error(typeof msg === "string" ? msg : "خطا در به‌روزرسانی محصول");
    },
  });

  const currentFiltersObject = useCallback(() => {
    const obj = Object.fromEntries(buildParams().entries());
    delete obj.page; delete obj.limit; return obj;
  }, [buildParams]);

  const bulkMutation = useMutation({
    mutationFn: async ({ operation, extra_data }) => {
      const filters = currentFiltersObject();
      const payload = { operation, extra_data: extra_data || {}, site_id: siteId ? Number(siteId) : undefined };
      if (selectionMode === "all") { payload.select_all = true; payload.filters = filters; }
      else {
        const ids = Array.from(selectedIds);
        if (!ids.length) throw new Error("هیچ محصولی انتخاب نشده");
        payload.product_ids = ids;
      }
      const res = await axios.post(BULK_URL, payload);
      return res.data;
    },
    onSuccess: () => { toast.success("عملیات گروهی ارسال شد"); clearSelection(); refetch(); }, // Keep refetch for now, as optimistic update is complex without knowing operation effects
    onError: (err) => { const msg = err?.response?.data?.error || err?.message || "خطا در عملیات گروهی"; toast.error(msg); },
  });
  const doBulk = useCallback((operation, extra_data) => bulkMutation.mutate({ operation, extra_data }), [bulkMutation]);

  const openModal = (product) => setSelectedProduct(product);
  const closeModal = () => setSelectedProduct(null);

  const blockNonReference = !!siteId && !isReferenceSite;
  const showPager = !isSearching;

  const isFilterDefault = companyPrice === "all" && colleaguePrice === "all" && salePrice === "all" && siteStock === "all" && companyStock === "all" && brandIds.length === 0 && categoryIds.length === 0 && searchText === "";

  // Columns without company_stock
  const columns = useMemo(
    () => [
      {
        header: (
          <input
            ref={headerCheckboxRef}
            type="checkbox"
            className="checkbox checkbox-primary checkbox-sm"
            aria-label="انتخاب همه"
            checked={selectionMode === "all" ? true : pageAllChecked}
            onChange={(e) => {
              const checked = e.target.checked;
              if (selectionMode === "all") { setSelectionMode("page"); setSelectedIds(new Set()); return; }
              selectPageToggle(results, checked);
            }}
          />
        ),
        accessor: null,
        className: "text-center w-12 px-2",
        render: (p) => (
          <input
            type="checkbox"
            className="checkbox checkbox-primary checkbox-sm"
            checked={selectionMode === "all" ? true : selectedIds.has(p.id)}
            onChange={() => {
              if (selectionMode === "all") return;
              setSelectedIds((prev) => {
                const n = new Set(prev);
                if (n.has(p.id)) n.delete(p.id); else n.add(p.id);
                return n;
              });
            }}
            aria-label={`انتخاب ${p.name}`}
          />
        ),
      },
      {
        header: "",
        accessor: "image_url",
        className: "text-center w-20 px-2",
        render: (p) =>
          p.image_url ? (
            <img
              src={p.image_url}
              alt={p.name}
              className="object-contain w-16 h-16 mx-auto rounded-lg shadow-sm"
              loading="lazy"
              onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = "/fallback-image.png"; }}
            />
          ) : (
            <div className="w-16 h-16 mx-auto bg-gray-100 rounded-lg" />
          ),
      },
      {
        header: <SortHeader label="نام محصول" field="name" sorts={sorts} toggleSortField={toggleSortField} />,
        accessor: "name",
        className: "text-right px-3 w-auto",
        render: (p) => <span className="text-sm font-medium line-clamp-2" title={p.name}>{p.name}</span>,
      },
      {
        header: <SortHeader label="سایت" field="site" sorts={sorts} toggleSortField={toggleSortField} />,
        accessor: "site_name",
        className: "text-right px-3 w-32",
        render: (p) => <span className="text-sm font-medium truncate">{p.site_name || "-"}</span>,
      },
      {
        header: <SortHeader label="قیمت شرکت" field="company_price" sorts={sorts} toggleSortField={toggleSortField} />,
        accessor: "latest_company_price",
        className: "text-right px-3 w-36",
        render: (p) => p.latest_company_price != null ? <span className="text-sm font-medium whitespace-nowrap">{formatPrice(p.latest_company_price)} تومان</span> : <span className="text-sm">-</span>,
      },
      {
        header: <SortHeader label="قیمت عادی" field="regular_price" sorts={sorts} toggleSortField={toggleSortField} />,
        accessor: "regular_price",
        className: "text-right px-3 w-36",
        render: (p) => p.regular_price != null ? <span className="text-sm font-medium whitespace-nowrap">{formatPrice(p.regular_price)} تومان</span> : <span className="text-sm">-</span>,
      },
      {
        header: <SortHeader label="قیمت فروش" field="sale_price" sorts={sorts} toggleSortField={toggleSortField} />,
        accessor: "sale_price",
        className: "text-right px-3 w-36",
        render: (p) => p.sale_price != null ? <span className="text-sm font-medium whitespace-nowrap">{formatPrice(p.sale_price)} تومان</span> : <span className="text-sm">-</span>,
      },
      {
        header: <SortHeader label="تخفیف" field="discount_percent" sorts={sorts} toggleSortField={toggleSortField} />,
        accessor: "discount_percent",
        className: "text-right px-3 w-24",
        render: (p) =>
          p.discount_percent != null && p.discount_percent !== "0"
            ? <span className="text-sm font-medium whitespace-nowrap">{Number(p.discount_percent).toFixed(2).replace(/\.00$/, "")}%</span>
            : <span className="text-sm">-</span>,
      },
      {
        header: <SortHeader label="وضعیت" field="stock_status" sorts={sorts} toggleSortField={toggleSortField} />,
        accessor: "stock_status",
        className: "text-center px-3 w-28",
        render: (p) => <StatusBadge status={p.stock_status} />,
      },
      {
        header: "",
        accessor: "edit",
        className: "w-16 px-2 text-center",
        render: (p) => (
          <button
            className={`btn btn-ghost btn-sm text-gray-600 hover:text-primary transition-colors ${!isReferenceSite ? "cursor-not-allowed opacity-50" : ""}`}
            aria-label={`ویرایش ${p.name}`}
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); if (!isReferenceSite) return; openModal(p); }}
            disabled={!isReferenceSite}
            title={!isReferenceSite ? "در سایت غیرمرجع قابل ویرایش نیست" : "ویرایش"}
          >
            <Pencil size={18} />
          </button>
        ),
      },
      {
        header: "",
        accessor: "stats",
        className: "w-16 px-2 text-center",
        render: (p) => (
          <Link
            to={isReferenceSite ? `/products/${p.id}` : "#"}
            className={`btn btn-ghost btn-sm text-gray-600 hover:text-primary transition-colors ${!isReferenceSite ? "cursor-not-allowed opacity-50" : ""}`}
            aria-label={`آمار ${p.name}`}
            onClick={(e) => { if (!isReferenceSite) e.preventDefault(); }}
            title={!isReferenceSite ? "در سایت غیرمرجع باز نمی‌شود" : "آمار"}
          >
            <ChartSpline size={18} />
          </Link>
        ),
      },
    ],
    [results, selectedIds, selectionMode, pageAllChecked, isReferenceSite, sorts, toggleSortField]
  );

  return (
    <div className="flex flex-col h-full px-6 py-6 bg-base-100 overflow-x-hidden text-base" dir="rtl">
      <ToastContainer position="top-center" rtl autoClose={2500} pauseOnHover={false} />

      {/* Mobile filter toggle */}
      <div className="md:hidden mb-4">
        <button className="btn btn-primary btn-md w-full flex items-center justify-center gap-2 rounded-xl shadow-md" onClick={() => setIsFilterOpen(!isFilterOpen)}>
          <Filter size={20} /> {isFilterOpen ? "بستن فیلترها" : "نمایش فیلترها"}
        </button>
      </div>

      {/* Filters - Improved with cards and shadows */}
      <div className={`bg-white rounded-2xl shadow-xl p-6 mb-6 transition-all duration-300 ease-in-out ${isFilterOpen ? "block opacity-100 scale-100" : "hidden md:block opacity-0 scale-95 md:opacity-100 md:scale-100"}`}>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col md:flex-row md:items-center gap-4 flex-wrap">
            {sites?.length ? (
              <SitePicker
                sites={sites}
                value={siteId || (sites.find((s) => s.is_reference)?.id ?? sites[0]?.id)}
                onChange={(v) => { setSiteId(v); clearSelection(); }}
                className="w-full md:w-52"
                disabled={!isAdmin} // Only admin can select sites
              />
            ) : null}
            <div className="flex-1 min-w-[240px]">
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="جستجوی محصول..."
                className="input input-bordered input-md w-full rounded-xl shadow-sm focus:shadow-md transition-shadow"
                spellCheck={false}
              />
            </div>
          </div>

          <div className="flex flex-col md:flex-row gap-4 flex-wrap">
            <SelectCompact label="قیمت شرکت" value={companyPrice} onChange={(v) => { setCompanyPrice(v); clearSelection(); }}
              options={[{ value: "all", label: "همه" }, { value: "with", label: "با قیمت" }, { value: "without", label: "بدون قیمت" }]} />
            <SelectCompact label="قیمت همکار" value={colleaguePrice} onChange={(v) => { setColleaguePrice(v); clearSelection(); }}
              options={[{ value: "all", label: "همه" }, { value: "with", label: "با قیمت" }, { value: "without", label: "بدون قیمت" }]} />
            <SelectCompact label="قیمت فروش" value={salePrice} onChange={(v) => { setSalePrice(v); clearSelection(); }}
              options={[{ value: "all", label: "همه" }, { value: "with", label: "با قیمت فروش" }, { value: "without", label: "بدون قیمت فروش" }]} />
            <SelectCompact label="موجودی سایت" value={siteStock} onChange={(v) => { setSiteStock(v); clearSelection(); }}
              options={[{ value: "all", label: "همه" }, { value: "in", label: "موجود" }, { value: "out", label: "ناموجود" }]} />
            <SelectCompact label="موجودی شرکت" value={companyStock} onChange={(v) => { setCompanyStock(v); clearSelection(); }}
              options={[{ value: "all", label: "همه" }, { value: "in", label: "موجود" }, { value: "out", label: "ناموجود" }]} />
          </div>

          <div className="flex flex-col md:flex-row gap-4 flex-wrap">
            <SearchableMultiSelect label="برند" items={brands} value={brandIds} onChange={(v) => { setBrandIds(v); clearSelection(); }}
              onSearch={setBrandSearch} placeholder="جستجوی برند..." className="w-full md:w-72" /> {/* Assume improved chips in this component */}
            <SearchableMultiSelect label="دسته‌بندی" items={categories} value={categoryIds} onChange={(v) => { setCategoryIds(v); clearSelection(); }}
              onSearch={setCatSearch} placeholder="جستجوی دسته..." className="w-full md:w-72" />
            <button
              className="btn btn-outline btn-md flex items-center gap-2 rounded-xl shadow-sm hover:shadow-md transition-shadow"
              onClick={() => {
                setCompanyPrice("all"); setColleaguePrice("all"); setSalePrice("all"); setSiteStock("all"); setCompanyStock("all");
                setBrandIds([]); setCategoryIds([]); setSearchText(""); setSorts([{ field: "id", dir: "desc" }]); clearSelection();
                setSearchParams(new URLSearchParams({ ...(siteId ? { site_id: siteId } : {}), page: "1" }), { replace: true });
                toast.info("فیلترها ریست شدند");
              }}
              title="ریست فیلترها"
              disabled={isFilterDefault}
            >
              <X size={18} /> ریست فیلترها
            </button>
          </div>
        </div>
      </div>

      {/* Bulk actions - Improved with larger fonts and shadows */}
      <div className="bg-white rounded-2xl shadow-xl p-6 mb-6 flex flex-col md:flex-row items-center gap-4 flex-wrap text-sm">
        <div className="text-base-content/80 font-medium">
          انتخاب‌شده: <b>{selectionMode === "all" ? totalCount : selectedIds.size}</b>
        </div>
        <BulkActions disabled={false} count={selectionMode === "all" ? totalCount : selectedIds.size} onRun={doBulk} sites={sites} currentSiteId={siteId} size="md" />
        <div className="flex-1" />
        {results.length > 0 && selectionMode !== "all" && selectedIds.size > 0 && totalCount > selectedIds.size && (
          <button className="btn btn-outline btn-md rounded-xl shadow-sm hover:shadow-md transition-shadow" onClick={() => { setSelectionMode("all"); toast.success(`تمام ${totalCount.toLocaleString("fa-IR")} مورد انتخاب شدند`); }}>
            انتخاب تمام {totalCount.toLocaleString("fa-IR")} نتیجه
          </button>
        )}
        {selectionMode === "all" && <span className="text-sm text-primary font-medium">حالت «انتخاب همه نتایج» فعال است</span>}
        <button className="btn btn-ghost btn-md rounded-xl" onClick={clearSelection} disabled={selectionMode !== "all" && !selectedIds.size}>پاک کردن انتخاب</button>
      </div>

      {/* هشدار سایت غیرمرجع */}
      {blockNonReference && (
        <div className="alert alert-warning rounded-2xl mb-6 text-sm font-medium shadow-md">
          <span>برای سایت غیرمرجع، نمایش و فیلتر محصولات غیرفعال است.</span>
        </div>
      )}

      {/* ---------- Desktop: Table (md و بالاتر) ---------- */}
      {!blockNonReference && (
        <div className="hidden md:block flex-1 overflow-x-auto">
          <div className="bg-white rounded-2xl shadow-xl w-full h-full overflow-y-auto no-scrollbar">
            {isLoading ? (
              <div className="flex justify-center items-center h-[40vh]">
                <span className="loading loading-spinner loading-lg text-primary"></span>
              </div>
            ) : isError ? (
              <div className="alert alert-error rounded-2xl m-6 text-sm font-medium">
                <span>دریافت محصولات با خطا مواجه شد</span>
              </div>
            ) : results.length === 0 ? (
              <div className="text-center py-12 text-base-content/70 text-sm font-medium">موردی یافت نشد</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="table table-fixed w-full text-sm font-medium">
                  <thead>
                    <tr className="bg-base-200 text-sm font-bold">
                      {columns.map((col, idx) => (
                        <th key={idx} className={`${col.className || ""} py-3 text-right align-middle`}>
                          <div className="truncate">{col.header}</div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="text-sm">
                    {results.map((p) => (
                      isReferenceSite ? (
                        <ProductRowExpandable
                          key={p.id}
                          product={p}
                          columns={columns}
                          expandedRow={expandedRow} // Assume you add [expandedRow, setExpandedRow] = useState(null);
                          setExpandedRow={setExpandedRow}
                          openModal={openModal}
                        />
                      ) : (
                        <tr key={p.id} className="hover:bg-base-200/50 transition-colors animate-fade-in duration-300">
                          {columns.map((col, i) => (
                            <td key={i} className={`px-3 py-3 align-middle ${col.className || ""}`}>
                              {col.render ? col.render(p) : <span className="text-sm">{String(p[col.accessor] ?? "-")}</span>}
                            </td>
                          ))}
                        </tr>
                      )
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ---------- Mobile: Cards (زیر md) ---------- */}
      {!blockNonReference && (
        <div className="md:hidden space-y-4">
          {isLoading ? (
            <div className="flex justify-center items-center h-[30vh]">
              <span className="loading loading-spinner loading-md text-primary"></span>
            </div>
          ) : isError ? (
            <div className="alert alert-error rounded-2xl m-3 text-sm font-medium">
              <span>دریافت محصولات با خطا مواجه شد</span>
            </div>
          ) : results.length === 0 ? (
            <div className="text-center py-10 text-base-content/70 text-sm font-medium">موردی یافت نشد</div>
          ) : (
            <div className="space-y-4">
              {results.map((p) => (
                <div key={p.id} className="card bg-white shadow-xl rounded-2xl p-4 animate-fade-in duration-300">
                  {/* Header Row */}
                  <div className="flex items-start gap-4">
                    <button
                      className="mt-1"
                      onClick={() => {
                        if (selectionMode === "all") return;
                        setSelectedIds((prev) => {
                          const n = new Set(prev);
                          if (n.has(p.id)) n.delete(p.id); else n.add(p.id);
                          return n;
                        });
                      }}
                      aria-label={`انتخاب ${p.name}`}
                    >
                      {selectionMode === "all" || selectedIds.has(p.id) ? <CheckSquare className="w-6 h-6 text-primary" /> : <Square className="w-6 h-6 text-base-content/60" />}
                    </button>

                    {p.image_url ? (
                      <img
                        src={p.image_url}
                        alt={p.name}
                        className="w-20 h-20 rounded-xl object-contain bg-base-200 shadow-sm"
                        onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = "/fallback-image.png"; }}
                      />
                    ) : (
                      <div className="w-20 h-20 rounded-xl bg-base-200 shadow-sm" />
                    )}

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-3">
                        <h3 className="font-bold text-base line-clamp-2" title={p.name}>{p.name}</h3>
                        <div className="flex items-center gap-2">
                          <button
                            className={`btn btn-ghost btn-sm px-3 ${isReferenceSite ? "text-gray-600 hover:text-primary" : "text-gray-300 cursor-not-allowed"} transition-colors`}
                            onClick={() => isReferenceSite && setSelectedProduct(p)}
                            disabled={!isReferenceSite}
                            aria-label="ویرایش"
                          >
                            <Pencil size={18} />
                          </button>
                          <Link
                            to={isReferenceSite ? `/products/${p.id}` : "#"}
                            className={`btn btn-ghost btn-sm px-3 ${isReferenceSite ? "text-gray-600 hover:text-primary" : "text-gray-300 cursor-not-allowed"} transition-colors`}
                            onClick={(e) => { if (!isReferenceSite) e.preventDefault(); }}
                            aria-label="آمار"
                          >
                            <ChartSpline size={18} />
                          </Link>
                        </div>
                      </div>
                      <div className="text-sm text-base-content/70 mt-1 truncate">{p.site_name || "-"}</div>
                    </div>
                  </div>

                  {/* Body Grid */}
                  <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm font-medium">
                    <Field label="قیمت شرکت" value={p.latest_company_price != null ? `${formatPrice(p.latest_company_price)} تومان` : "-"} />
                    <Field label="قیمت عادی" value={p.regular_price != null ? `${formatPrice(p.regular_price)} تومان` : "-"} />
                    <Field label="قیمت فروش" value={p.sale_price != null ? `${formatPrice(p.sale_price)} تومان` : "-"} />
                    <Field label="تخفیف" value={p.discount_percent ? `${Number(p.discount_percent).toFixed(2).replace(/\.00$/, "")}%` : "-"} />
                    <div className="flex items-center gap-3 col-span-2">
                      <span className="text-base-content/60 text-sm font-medium">وضعیت</span>
                      <StatusBadge status={p.stock_status} />
                    </div>
                  </div>

                  {/* Expandable for reference site in mobile */}
                  {isReferenceSite && (
                    <ProductRowExpandable
                      product={p}
                      columns={columns}
                      expandedRow={expandedRow}
                      setExpandedRow={setExpandedRow}
                      openModal={openModal}
                    />
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Pager */}
      {!blockNonReference && !isSearching && (
        <div className="flex justify-center gap-4 mt-6">
          <button
            className="btn btn-outline btn-md rounded-xl shadow-sm hover:shadow-md transition-shadow"
            disabled={!data?.previous || isLoading}
            onClick={() => setSearchParams((prev) => { const n = new URLSearchParams(prev); n.set("page", String(page - 1)); return n; })}
            aria-label="صفحه قبل"
          >
            «
          </button>
          <button className="btn btn-md btn-disabled cursor-default rounded-xl">صفحه {page.toLocaleString("fa-IR")}</button>
          <button
            className="btn btn-outline btn-md rounded-xl shadow-sm hover:shadow-md transition-shadow"
            disabled={!data?.next || isLoading}
            onClick={() => setSearchParams((prev) => { const n = new URLSearchParams(prev); n.set("page", String(page + 1)); return n; })}
            aria-label="صفحه بعد"
          >
            »
          </button>
        </div>
      )}

      {/* Modal */}
      {selectedProduct && (
        <ProductEditModal
          product={selectedProduct}
          onClose={closeModal}
          onUpdateSuccess={() => { queryClient.invalidateQueries({ queryKey: ["products"] }); refetch(); setSelectedProduct(null); toast.success("تغییرات ذخیره شد"); }}
          mutation={updateMutation}
        />
      )}
    </div>
  );
}

function SelectCompact({ label, value, onChange, options, disabled, className }) {
  return (
    <label className={`form-control w-full ${className || "md:w-48"}`}>
      <div className="label pb-1 pt-0">
        <span className="label-text text-sm text-base-content/70 font-medium">{label}</span>
      </div>
      <select
        className="select select-bordered select-md rounded-xl shadow-sm focus:shadow-md transition-shadow disabled:opacity-60"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>{opt.label}</option>
        ))}
      </select>
    </label>
  );
}

function Field({ label, value, badge }) {
  return (
    <div className="flex items-center gap-3">
      <span className="text-base-content/60 text-sm font-medium">{label}</span>
      {badge ? (
        value === "موجود" ? (
          <span className="badge badge-info badge-md font-medium">{value}</span>
        ) : (
          <span className="badge badge-ghost badge-md font-medium">{value}</span>
        )
      ) : (
        <span className="text-sm font-medium truncate">{value}</span>
      )}
    </div>
  );
}