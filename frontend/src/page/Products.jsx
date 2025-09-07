// -*- coding: utf-8 -*-
// src/pages/Products.jsx
import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import axios from "../utils/axiosInstance";
import { useSearchParams, Link } from "react-router-dom";
import ProductEditModal from "../components/ProductEditModal";
import ProductRowExpandable from "../components/ProductRowExpandable";
import {
  Pencil,
  ChartSpline,
  ArrowUp,
  ArrowDown,
  Minus,
  X,
  Check,
  Search,
  ChevronDown,
} from "lucide-react";
import { formatPrice } from "../utils/formatPrice";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

import SearchableMultiSelect from "../components/products/SearchableMultiSelect";
import BulkActions from "../components/products/BulkActions";
import SitePicker from "../components/products/SitePicker";

import toast, { Toaster } from "react-hot-toast";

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
const SortIcon = ({ dir }) => (
  <span className={`transition-transform duration-200 ${dir !== "none" ? "scale-110" : ""}`}>
    {dir === "asc" ? <ArrowUp className="w-4 h-4" /> : dir === "desc" ? <ArrowDown className="w-4 h-4" /> : <Minus className="w-4 h-4 opacity-60" />}
  </span>
);

function SortHeader({ label, field, sorts, toggleSortField }) {
  const current = sorts.find((s) => s.field === field);
  const dir = current ? current.dir : "none";
  return (
    <button
      className={`inline-flex items-center gap-1 text-sm font-semibold ${
        dir !== "none" ? "text-blue-500" : "text-gray-700"
      } hover:text-blue-600 transition-colors duration-200`}
      onClick={() => toggleSortField(field)}
      title="مرتب‌سازی چندستونه (asc→desc→none)"
    >
      <span className="line-clamp-1">{label}</span> <SortIcon dir={dir} />
    </button>
  );
}

function StatusBadge({ status }) {
  return status === "instock" ? (
    <span className="inline-flex items-center rounded-lg bg-green-100 text-green-800 px-2 py-0.5 text-xs border border-green-200">موجود</span>
  ) : (
    <span className="inline-flex items-center rounded-lg bg-red-100 text-red-800 px-2 py-0.5 text-xs border border-red-200">ناموجود</span>
  );
}

function SkeletonRow() {
  return (
    <tr className="border-b border-gray-200 animate-pulse">
      <td className="text-center px-1 py-2"><div className="w-4 h-4 bg-gray-200 rounded mx-auto" /></td>
      <td className="text-center px-1 py-2 sm:hidden"><div className="w-6 h-6 bg-gradient-to-r from-gray-200 to-gray-300 rounded-md mx-auto" /></td>
      <td className="px-2 py-2"><div className="h-4 bg-gray-200 rounded w-3/4" /></td>
      <td className="text-right px-2 py-2"><div className="h-4 bg-gray-200 rounded w-1/2" /></td>
      <td className="text-right px-2 py-2 hidden sm:table-cell"><div className="h-4 bg-gray-200 rounded w-1/2" /></td>
      <td className="text-right px-2 py-2 hidden sm:table-cell"><div className="h-4 bg-gray-200 rounded w-1/2" /></td>
      <td className="text-right px-2 py-2"><div className="h-4 bg-gray-200 rounded w-1/2" /></td>
      <td className="text-right px-2 py-2 hidden sm:table-cell"><div className="h-4 bg-gray-200 rounded w-1/2" /></td>
      <td className="text-center px-2 py-2"><div className="h-4 bg-gray-200 rounded w-1/2 mx-auto" /></td>
      <td className="px-1 py-2 text-center"><div className="w-7 h-7 bg-gray-200 rounded-full mx-auto" /></td>
      <td className="px-1 py-2 text-center"><div className="w-7 h-7 bg-gray-200 rounded-full mx-auto" /></td>
    </tr>
  );
}

export default function Products() {
  const [searchParams, setSearchParams] = useSearchParams();
  const page = parseInt(searchParams.get("page") || "1", 10);
  const searchQuery = searchParams.get("search") || "";
  const isSearching = searchQuery.trim().length >= 2;

  // --- helper: reset page to 1 on any filter/sort/site change ---
  const resetPage = useCallback(() => {
    setSearchParams((prev) => {
      const n = new URLSearchParams(prev);
      n.set("page", "1");
      return n;
    });
  }, [setSearchParams]);

  const initialSort = useMemo(() => {
    const sort = searchParams.get("sort");
    if (sort)
      return sort.split(",").map((s) => {
        const [f, d] = s.split(":");
        return { field: f, dir: d || "asc" };
      });
    const sb = searchParams.get("sort_by") || "id";
    const od = searchParams.get("order") || "desc";
    return [{ field: sb, dir: od }];
  }, [searchParams]);

  const [sorts, setSorts] = useState(initialSort);
  const toggleSortField = (field) => {
    setSorts((prev) => {
      const idx = prev.findIndex((s) => s.field === field);
      let next;
      if (idx === -1) {
        next = [{ field, dir: "asc" }, ...prev];
      } else {
        next = [...prev];
        const nextDir = cycleDir(prev[idx].dir);
        if (nextDir === "none") next.splice(idx, 1);
        else next[idx] = { field, dir: nextDir };
        if (!next.length) next = [{ field: "id", dir: "desc" }];
      }
      return next;
    });
    resetPage(); // ← reset to page 1 on sort change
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

  const [selectionMode, setSelectionMode] = useState("page");
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const headerCheckboxRef = useRef(null);

  const [expandedRow, setExpandedRow] = useState(null);

  const queryClient = useQueryClient();

  const { data: userData } = useQuery({
    queryKey: ["user"],
    queryFn: async () => (await axios.get("/users/")).data,
    staleTime: Infinity,
  });
  const isAdmin = userData?.role === "admin";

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
    if (trimmed.length >= 2) {
      params.set("name", trimmed); // backend alias: name → search
      params.set("limit", String(SEARCH_LIMIT));
    } else {
      params.set("page", page.toString());
    }
    return params;
  }, [
    siteId,
    companyPrice,
    colleaguePrice,
    salePrice,
    siteStock,
    companyStock,
    brandIds,
    categoryIds,
    sorts,
    debouncedSearchText,
    page,
  ]);

  const buildUrl = useCallback(() => `filtered-products/?${buildParams().toString()}`, [buildParams]);

  const queryKey = useMemo(
    () => [
      "products",
      {
        mode: isSearching ? "search" : "list",
        q: debouncedSearchText,
        page,
        siteId,
        companyPrice,
        colleaguePrice,
        salePrice,
        siteStock,
        companyStock,
        brandIds: brandIds.join(","),
        categoryIds: categoryIds.join(","),
        sorts,
      },
    ],
    [isSearching, debouncedSearchText, page, siteId, companyPrice, colleaguePrice, salePrice, siteStock, companyStock, brandIds, categoryIds, sorts]
  );

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey,
    queryFn: async () => (await axios.get(buildUrl())).data,
    enabled: !!siteId || !!sites.length,
    keepPreviousData: !isSearching,
    staleTime: 5 * 60 * 1000,
    onError: () => toast.error("دریافت محصولات با خطا مواجه شد", { icon: <X className="w-5 h-5" /> }),
  });

  // sync URL with params
  useEffect(() => {
    setSearchParams(buildParams(), { replace: true });
  }, [buildParams, setSearchParams]);

  // اگر حالت سرچ فعال/غیرفعال شد، صفحه را 1 کن تا بازگشت از سرچ تجربه بهتری بدهد
  const prevIsSearchingRef = useRef(isSearching);
  useEffect(() => {
    if (prevIsSearchingRef.current !== isSearching) {
      prevIsSearchingRef.current = isSearching;
      resetPage();
    }
  }, [isSearching, resetPage]);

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
    onSuccess: () => {
      toast.success("محصول به‌روزرسانی شد", { icon: <Check className="w-5 h-5" /> });
      queryClient.invalidateQueries({ queryKey: ["products"] });
      refetch();
      setSelectedProduct(null);
    },
    onError: (err) => {
      const msg = err?.response?.data?.error || err?.response?.data?.errors || err?.response?.data?.detail || "خطا در به‌روزرسانی";
      toast.error(typeof msg === "string" ? msg : "خطا در به‌روزرسانی محصول", { icon: <X className="w-5 h-5" /> });
    },
  });

  const currentFiltersObject = useCallback(() => {
    const obj = Object.fromEntries(buildParams().entries());
    delete obj.page; delete obj.limit;
    return obj;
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
    onSuccess: () => {
      toast.success("عملیات گروهی ارسال شد", { icon: <Check className="w-5 h-5" /> });
      clearSelection();
      refetch();
    },
    onError: (err) => {
      const msg = err?.response?.data?.error || err?.message || "خطا در عملیات گروهی";
      toast.error(msg, { icon: <X className="w-5 h-5" /> });
    },
  });
  const doBulk = useCallback((operation, extra_data) => bulkMutation.mutate({ operation, extra_data }), [bulkMutation]);

  const openModal = (product) => setSelectedProduct(product);
  const closeModal = () => setSelectedProduct(null);

  const blockNonReference = !!siteId && !isReferenceSite;
  const showPager = !isSearching;

  const isFilterDefault =
    companyPrice === "all" &&
    colleaguePrice === "all" &&
    salePrice === "all" &&
    siteStock === "all" &&
    companyStock === "all" &&
    brandIds.length === 0 &&
    categoryIds.length === 0 &&
    searchText === "";

  // ------- shared onChange that also resets page & clears selection -------
  const applyFilter = useCallback((setter) => (val) => {
    setter(val);
    clearSelection();
    resetPage();
  }, [clearSelection, resetPage]);

  /* -------------------- ستون‌ها -------------------- */
  const columns = useMemo(
    () => [
      {
        header: (
          <input
            ref={headerCheckboxRef}
            type="checkbox"
            className="checkbox checkbox-blue checkbox-xs border-blue-500 mr-3"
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
        className: "text-center px-1 sticky left-0 bg-gray-50 z-10 w-12 mr-3",
        render: (p) => (
          <input
            type="checkbox"
            className="checkbox checkbox-blue checkbox-xs border-blue-500"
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
        className: "text-center px-1 w-16 sm:hidden sticky left-12 bg-gray-50 z-10 ",
        render: (p) =>
          p.image_url ? (
            <img
              src={p.image_url}
              alt={p.name}
              className="object-cover w-6 h-6 mx-auto rounded-md border border-gray-300 bg-white shadow-sm"
              loading="lazy"
              onError={(e) => {
                e.currentTarget.onerror = null;
                e.currentTarget.src =
                  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Crect width='100' height='100' fill='%23e5e7eb'/%3E%3Ctext x='50' y='50' font-size='20' text-anchor='middle' dy='.3em' fill='%239ca3af'%3Eتصویر%3C/text%3E%3C/svg%3E";
              }}
            />
          ) : (
            <div className="w-6 h-6 mx-auto bg-gradient-to-br from-gray-100 to-gray-200 rounded-md shadow-sm" />
          ),
      },
      {
        header: <SortHeader label="نام محصول" field="name" sorts={sorts} toggleSortField={toggleSortField} />,
        accessor: "name",
        className: "px-2 flex-1 min-w-[120px]",
        render: (p) => <span className="text-sm font-semibold text-blue-600 hover:underline line-clamp-2" title={p.name}>{p.name}</span>,
      },
      {
        header: <SortHeader label="سایت" field="site" sorts={sorts} toggleSortField={toggleSortField} />,
        accessor: "site_name",
        className: "text-right px-2 w-24 min-w-[80px]",
        render: (p) => <span className="text-xs text-gray-600 line-clamp-1">{p.site_name || "-"}</span>,
      },
      {
        header: <SortHeader label="قیمت شرکت" field="company_price" sorts={sorts} toggleSortField={toggleSortField} />,
        accessor: "latest_company_price",
        className: "text-right px-2 w-28 min-w-[100px] hidden sm:table-cell",
        render: (p) =>
          p.latest_company_price != null ? (
            <span className="text-sm font-medium whitespace-nowrap">{formatPrice(p.latest_company_price)} تومان</span>
          ) : (
            <span className="text-xs text-gray-500">-</span>
          ),
      },
      {
        header: <SortHeader label="قیمت عادی" field="regular_price" sorts={sorts} toggleSortField={toggleSortField} />,
        accessor: "regular_price",
        className: "text-right px-2 w-28 min-w-[100px] hidden sm:table-cell",
        render: (p) =>
          p.regular_price != null ? (
            <span className="text-sm font-medium whitespace-nowrap">{formatPrice(p.regular_price)} تومان</span>
          ) : (
            <span className="text-xs text-gray-500">-</span>
          ),
      },
      {
        header: <SortHeader label="قیمت فروش" field="sale_price" sorts={sorts} toggleSortField={toggleSortField} />,
        accessor: "sale_price",
        className: "text-right px-2 w-28 min-w-[100px]",
        render: (p) =>
          p.sale_price != null ? (
            <span className="text-sm font-medium whitespace-nowrap">{formatPrice(p.sale_price)} تومان</span>
          ) : (
            <span className="text-xs text-gray-500">-</span>
          ),
      },
      {
        header: <SortHeader label="تخفیف" field="discount_percent" sorts={sorts} toggleSortField={toggleSortField} />,
        accessor: "discount_percent",
        className: "text-right px-2 w-20 min-w-[60px] hidden sm:table-cell",
        render: (p) =>
          p.discount_percent != null && p.discount_percent !== "0" ? (
            <span className="text-xs font-semibold text-green-600 whitespace-nowrap">
              {Number(p.discount_percent).toFixed(2).replace(/\.00$/, "")}%
            </span>
          ) : (
            <span className="text-xs text-gray-500">-</span>
          ),
      },
      {
        header: <SortHeader label="وضعیت" field="stock_status" sorts={sorts} toggleSortField={toggleSortField} />,
        accessor: "stock_status",
        className: "text-center px-2 w-24 min-w-[80px]",
        render: (p) => <StatusBadge status={p.stock_status} />,
      },
      {
        header: "",
        accessor: "edit",
        className: "w-10 px-1 text-center",
        render: (p) => (
          <button
            className={`inline-flex items-center justify-center w-7 h-7 rounded-full border border-gray-300 text-gray-600 hover:bg-blue-100 transition-all duration-200 ${
              !isReferenceSite ? "cursor-not-allowed opacity-40" : ""
            }`}
            aria-label={`ویرایش ${p.name}`}
            onClick={(e) => {
              e.preventDefault(); e.stopPropagation();
              if (!isReferenceSite) return;
              openModal(p);
            }}
            disabled={!isReferenceSite}
            title={!isReferenceSite ? "در سایت غیرمرجع قابل ویرایش نیست" : "ویرایش"}
          >
            <Pencil size={14} />
          </button>
        ),
      },
      {
        header: "",
        accessor: "stats",
        className: "w-10 px-1 text-center",
        render: (p) => (
          <Link
            to={isReferenceSite ? `/products/${p.id}` : "#"}
            className={`inline-flex items-center justify-center w-7 h-7 rounded-full border border-gray-300 text-gray-600 hover:bg-blue-100 transition-all duration-200 ${
              !isReferenceSite ? "cursor-not-allowed opacity-40" : ""
            }`}
            aria-label={`آمار ${p.name}`}
            onClick={(e) => { if (!isReferenceSite) e.preventDefault(); }}
            title={!isReferenceSite ? "در سایت غیرمرجع باز نمی‌شود" : "آمار"}
          >
            <ChartSpline size={14} />
          </Link>
        ),
      },
    ],
    [results, selectedIds, selectionMode, pageAllChecked, isReferenceSite, sorts, toggleSortField]
  );

  /* -------------------- UI -------------------- */
  return (
    <div className="p-2 sm:p-4 md:p-6 max-w-9xl mx-auto" dir="rtl">
      <Toaster
        position="bottom-right"
        toastOptions={{
          className: "font-sans text-sm bg-white text-gray-800 border border-gray-200 shadow-lg",
          success: { icon: <Check className="w-5 h-5 text-green-600" /> },
          error: { icon: <X className="w-5 h-5 text-red-600" /> },
        }}
      />
      <div className="w-full px-2 sm:px-4">
        {/* نوار بالا: مسیر + انتخاب سایت */}
        <div className="flex justify-between items-center mb-4 md:mb-6">
          <h1 className="text-xl sm:text-2xl font-bold text-gray-800">محصولات</h1>
          {sites?.length ? (
            <div className="min-w-[180px] sm:min-w-[220px]">
              <SitePicker
                sites={sites}
                value={siteId || (sites.find((s) => s.is_reference)?.id ?? sites[0]?.id)}
                onChange={(v) => { setSiteId(v); clearSelection(); resetPage(); }}
              />
            </div>
          ) : null}
        </div>

        {/* کارت فیلترها */}
        <div id="filters-card" className="relative z-30 rounded-xl border border-gray-200 shadow-md bg-white p-3 md:p-4 mb-3 hidden md:grid">
          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 xl:grid-cols-12 gap-3 md:gap-4">
            <div className="lg:col-span-4">
              <label className="form-control">
                <div className="label pb-1 pt-0">
                  <span className="label-text text-xs md:text-sm text-gray-500">جستجو</span>
                </div>
                <div className="relative">
                  <input
                    type="text"
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    placeholder="نام محصول..."
                    className="input input-bordered input-sm md:input-md w-full rounded-lg pr-9 md:pr-10 border-gray-200 focus:border-blue-500 focus:ring focus:ring-blue-200 focus:ring-opacity-50 transition-all duration-200"
                    spellCheck={false}
                  />
                  <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-gray-400" />
                </div>
              </label>
            </div>

            <SelectCompact label="قیمت شرکت" value={companyPrice} onChange={applyFilter(setCompanyPrice)}
              options={[{ value: "all", label: "همه" }, { value: "with", label: "با قیمت" }, { value: "without", label: "بدون قیمت" }]}
              className="lg:col-span-2" />

            <SelectCompact label="قیمت همکار" value={colleaguePrice} onChange={applyFilter(setColleaguePrice)}
              options={[{ value: "all", label: "همه" }, { value: "with", label: "با قیمت" }, { value: "without", label: "بدون قیمت" }]}
              className="lg:col-span-2" />

            <SelectCompact label="قیمت فروش" value={salePrice} onChange={applyFilter(setSalePrice)}
              options={[{ value: "all", label: "همه" }, { value: "with", label: "با قیمت فروش" }, { value: "without", label: "بدون قیمت فروش" }]}
              className="lg:col-span-2" />

            <SelectCompact label="موجودی سایت" value={siteStock} onChange={applyFilter(setSiteStock)}
              options={[{ value: "all", label: "همه" }, { value: "in", label: "موجود" }, { value: "out", label: "ناموجود" }]}
              className="lg:col-span-2" />

            <SelectCompact label="موجودی شرکت" value={companyStock} onChange={applyFilter(setCompanyStock)}
              options={[{ value: "all", label: "همه" }, { value: "in", label: "موجود" }, { value: "out", label: "ناموجود" }]}
              className="lg:col-span-2" />

            <div className="lg:col-span-4">
              <SearchableMultiSelect
                label="برند"
                items={brands}
                value={brandIds}
                onChange={(v) => { setBrandIds(v); clearSelection(); resetPage(); }}
                onSearch={setBrandSearch}
                placeholder="جستجوی برند..."
              />
            </div>
            <div className="lg:col-span-4">
              <SearchableMultiSelect
                label="دسته‌بندی"
                items={categories}
                value={categoryIds}
                onChange={(v) => { setCategoryIds(v); clearSelection(); resetPage(); }}
                onSearch={setCatSearch}
                placeholder="جستجوی دسته..."
              />
            </div>

            <div className="lg:col-span-2 flex items-end">
              <button
                className="inline-flex items-center gap-2 text-gray-600 hover:text-red-600 border border-gray-200 hover:border-red-300 bg-white px-3 md:px-4 py-1.5 md:py-2 rounded-lg text-sm hover:bg-red-50 transition-all duration-200"
                onClick={() => {
                  setCompanyPrice("all"); setColleaguePrice("all"); setSalePrice("all"); setSiteStock("all"); setCompanyStock("all");
                  setBrandIds([]); setCategoryIds([]); setSearchText(""); setSorts([{ field: "id", dir: "desc" }]); clearSelection();
                  setSearchParams(new URLSearchParams({ ...(siteId ? { site_id: siteId } : {}), page: "1" }), { replace: true });
                  toast.success("فیلترها ریست شدند", { icon: <Check className="w-5 h-5 text-green-600" /> });
                }}
                disabled={isFilterDefault}
                title="ریست فیلترها"
              >
                <X size={14} className="md:w-4 md:h-4" /> ریست فیلترها
              </button>
            </div>
          </div>
        </div>

        {/* نوار عملیات گروهی */}
        <div className="bg-white rounded-xl border border-gray-200 shadow-md p-3 mb-3 flex flex-col sm:flex-row items-center gap-3">
          <div className="text-gray-600 text-sm">
            انتخاب‌شده: <b className="text-gray-800">{selectionMode === "all" ? totalCount : selectedIds.size}</b>
          </div>
          <BulkActions disabled={false} count={selectionMode === "all" ? totalCount : selectedIds.size} onRun={doBulk} sites={sites} currentSiteId={siteId} />
          <div className="flex-1" />
          {sites?.length ? (
            <div className="min-w-[180px] sm:min-w-[220px]">
              <SitePicker
                sites={sites}
                value={siteId || (sites.find((s) => s.is_reference)?.id ?? sites[0]?.id)}
                onChange={(v) => { setSiteId(v); clearSelection(); resetPage(); }}
              />
            </div>
          ) : null}
          {results.length > 0 && selectionMode !== "all" && selectedIds.size > 0 && totalCount > selectedIds.size && (
            <button
              className="btn btn-outline btn-sm rounded-lg border-blue-500 text-blue-500 hover:bg-blue-50 hover:border-blue-600 transition-all duration-200"
              onClick={() => { setSelectionMode("all"); toast.success(`تمام ${totalCount.toLocaleString("fa-IR")} مورد انتخاب شدند`, { icon: <Check className="w-5 h-5 text-green-600" /> }); }}
            >
              انتخاب همه نتایج
            </button>
          )}
          {selectionMode === "all" && <span className="text-sm text-blue-500 font-medium">حالت «انتخاب همه نتایج» فعال است</span>}
          <button className="btn btn-ghost btn-sm rounded-lg text-gray-600 hover:text-gray-800 hover:bg-gray-100 transition-all duration-200" onClick={clearSelection} disabled={selectionMode !== "all" && !selectedIds.size}>
            پاک کردن انتخاب
          </button>
        </div>

        {/* هشدار سایت غیرمرجع */}
        {blockNonReference && (
          <div className="alert alert-warning rounded-xl border border-yellow-200 bg-yellow-50 text-yellow-800 mb-3 text-sm font-medium shadow-md">
            <span>برای سایت غیرمرجع، نمایش و فیلتر محصولات غیرفعال است.</span>
          </div>
        )}

        {/* جدول */}
        {!blockNonReference && (
          <div className="bg-white rounded-xl border border-gray-200 shadow-md overflow-hidden min-h-[500px]">
            {isLoading ? (
              <div className="overflow-y-auto max-h-[calc(100vh-350px)]">
                <table className="table w-full text-sm min-w-[800px]">
                  <thead className="bg-gray-50 text-gray-700 sticky top-0 z-20 border-b-2 border-gray-200">
                    <tr>{columns.map((col, idx) => (<th key={idx} className={`py-3 px-2 text-right align-middle ${col.className || ""}`}>{col.header}</th>))}</tr>
                  </thead>
                  <tbody>{Array(5).fill().map((_, i) => <SkeletonRow key={i} />)}</tbody>
                </table>
              </div>
            ) : isError ? (
              <div className="alert alert-error rounded-none m-0 bg-red-50 text-red-600 border-red-200">دریافت محصولات با خطا مواجه شد</div>
            ) : results.length === 0 ? (
              <div className="text-center py-12 text-gray-500 text-sm">موردی یافت نشد</div>
            ) : (
              <div className="overflow-y-auto max-h-[calc(100vh-350px)]">
                <table className="table w-full text-sm min-w-[800px]">
                  <thead className="bg-gray-50 text-gray-700 sticky top-0 z-20 border-b-2 border-gray-200">
                    <tr>{columns.map((col, idx) => (<th key={idx} className={`py-3 px-2 text-right align-middle ${col.className || ""} border-r border-gray-200 last:border-r-0`}>{col.header}</th>))}</tr>
                  </thead>
                  <tbody>
                    {results.map((p, idx) => (
                      <ProductRowExpandable
                        key={p.id}
                        product={p}
                        columns={columns}
                        expandedRow={expandedRow}
                        setExpandedRow={setExpandedRow}
                        openModal={openModal}
                        className={idx % 2 === 0 ? "bg-gray-50" : "bg-white"}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* صفحه‌بندی */}
        {!blockNonReference && !isSearching && (
          <div className="flex justify-center gap-3 mt-3">
            <button
              className="btn btn-outline btn-sm rounded-lg border-blue-500 text-blue-500 hover:bg-blue-50 hover:border-blue-600 transition-all duration-200"
              disabled={!data?.previous || isLoading}
              onClick={() => setSearchParams((prev) => { const n = new URLSearchParams(prev); n.set("page", String(page - 1)); return n; })}
              aria-label="صفحه قبل"
            >«</button>
            <button className="btn btn-sm btn-disabled rounded-lg text-gray-600 bg-gray-100 border-gray-200">صفحه {page.toLocaleString("fa-IR")}</button>
            <button
              className="btn btn-outline btn-sm rounded-lg border-blue-500 text-blue-500 hover:bg-blue-50 hover:border-blue-600 transition-all duration-200"
              disabled={!data?.next || isLoading}
              onClick={() => setSearchParams((prev) => { const n = new URLSearchParams(prev); n.set("page", String(page + 1)); return n; })}
              aria-label="صفحه بعد"
            >»</button>
          </div>
        )}

        {/* مودال ویرایش */}
        {selectedProduct && (
          <ProductEditModal
            product={selectedProduct}
            onClose={() => setSelectedProduct(null)}
            onUpdateSuccess={() => {
              queryClient.invalidateQueries({ queryKey: ["products"] });
              refetch();
              setSelectedProduct(null);
              toast.success("تغییرات ذخیره شد", { icon: <Check className="w-5 h-5 text-green-600" /> });
            }}
            mutation={updateMutation}
          />
        )}
      </div>
    </div>
  );
}

/* ---------- UI helpers ---------- */
function SelectCompact({ label, value, onChange, options, disabled, className }) {
  return (
    <div className={`w-full ${className || ""}`}>
      <label className="form-control w-full">
        <div className="label pb-1 pt-0">
          <span className="label-text text-xs md:text-sm text-gray-500">{label}</span>
        </div>
        <div className="relative">
          <select
            className="select select-bordered select-sm rounded-lg bg-white border-gray-200 pr-8 md:pr-9 focus:border-blue-500 focus:ring focus:ring-blue-200 focus:ring-opacity-50 w-full transition-all duration-200"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            disabled={disabled}
          >
            {options.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
          <ChevronDown className="absolute right-2 md:right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
        </div>
      </label>
    </div>
  );
}
